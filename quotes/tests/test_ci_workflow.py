"""Slice 18: the GitHub Actions workflow keeps running the project's full checks.

The workflow cannot run on this machine, so these tests read `.github/workflows/ci.yml` and fail if
it drifts from the project's definition of done (see docs/slices/slice_18_github_ci.md). They show
the file's shape; only a real run on GitHub shows that GitHub accepts it.
"""

import json
import re
from pathlib import Path

import yaml
from django.test import SimpleTestCase

ROOT = Path(__file__).resolve().parents[2]
WORKFLOW = ROOT / ".github" / "workflows" / "ci.yml"

BACKEND_COMMANDS = [
    "python -m pip install -r requirements-dev.txt",
    "ruff check .",
    "ruff format --check .",
    "python manage.py makemigrations --check --dry-run",
    "python manage.py test",
]
FRONTEND_COMMANDS = [
    "npm ci",
    "npm run typecheck",
    "npm run lint",
    "npm test",
    "npm run build",
]
PINNED_USES = re.compile(r"^\s*-?\s*uses:\s*[\w./-]+@[0-9a-f]{40}\s+#\s*v\d+\.\d+\.\d+\s*$")
PINNED_REQUIREMENT = re.compile(r"^[A-Za-z0-9_.\[\]-]+==[^=\s]+$")


def load_workflow():
    return yaml.safe_load(WORKFLOW.read_text(encoding="utf-8"))


def triggers(workflow):
    # PyYAML reads the bare key `on` as the boolean True.
    return workflow["on"] if "on" in workflow else workflow[True]


def run_commands(job):
    return [step["run"].strip() for step in job["steps"] if "run" in step]


def uses_steps(job):
    return [step for step in job["steps"] if "uses" in step]


class WorkflowFileTests(SimpleTestCase):
    def test_1_file_exists_and_is_valid_yaml(self):
        self.assertTrue(WORKFLOW.is_file(), f"{WORKFLOW} is missing")
        self.assertIsInstance(load_workflow(), dict)

    def test_2_triggers(self):
        on = triggers(load_workflow())
        self.assertEqual(on["push"]["branches"], ["master"])
        self.assertIn("pull_request", on)
        self.assertIn("workflow_dispatch", on)

    def test_3_read_only_and_no_secrets(self):
        workflow = load_workflow()
        self.assertEqual(workflow["permissions"], {"contents": "read"})
        for job in workflow["jobs"].values():
            self.assertNotIn("permissions", job)
        self.assertNotIn("secrets.", WORKFLOW.read_text(encoding="utf-8"))

    def test_4_superseded_runs_are_cancelled(self):
        concurrency = load_workflow()["concurrency"]
        self.assertTrue(concurrency["group"])
        self.assertIs(concurrency["cancel-in-progress"], True)

    def test_5_two_jobs_on_a_pinned_image_with_time_limits(self):
        jobs = load_workflow()["jobs"]
        self.assertEqual(set(jobs), {"backend", "frontend"})
        for name, job in jobs.items():
            with self.subTest(job=name):
                self.assertEqual(job["runs-on"], "ubuntu-24.04")
                self.assertIsInstance(job["timeout-minutes"], int)
                self.assertTrue(0 < job["timeout-minutes"] <= 60)

    def test_6_every_action_is_pinned_to_a_commit_with_a_version_comment(self):
        lines = [ln for ln in WORKFLOW.read_text(encoding="utf-8").splitlines() if "uses:" in ln]
        self.assertGreaterEqual(len(lines), 4)  # checkout twice, setup-python, setup-node
        for line in lines:
            with self.subTest(line=line.strip()):
                self.assertRegex(line, PINNED_USES)

    def test_7_backend_job_runs_every_check_in_order(self):
        job = load_workflow()["jobs"]["backend"]
        self.assertEqual(job["steps"][0]["uses"].split("@")[0], "actions/checkout")
        python = uses_steps(job)[1]
        self.assertEqual(python["uses"].split("@")[0], "actions/setup-python")
        self.assertEqual(python["with"]["python-version"], "3.13")
        self.assertEqual(run_commands(job), BACKEND_COMMANDS)

    def test_8_backend_job_sets_only_a_throwaway_secret_key(self):
        env = load_workflow()["jobs"]["backend"]["env"]
        self.assertEqual(set(env), {"SECRET_KEY"})
        self.assertTrue(str(env["SECRET_KEY"]).strip())

    def test_9_frontend_job_runs_every_check_in_order_in_frontend_folder(self):
        job = load_workflow()["jobs"]["frontend"]
        self.assertEqual(job["defaults"]["run"]["working-directory"], "frontend")
        self.assertEqual(job["steps"][0]["uses"].split("@")[0], "actions/checkout")
        node = uses_steps(job)[1]
        self.assertEqual(node["uses"].split("@")[0], "actions/setup-node")
        self.assertEqual(node["with"]["node-version"], "22")
        self.assertEqual(node["with"]["cache"], "npm")
        self.assertEqual(node["with"]["cache-dependency-path"], "frontend/package-lock.json")
        self.assertEqual(run_commands(job), FRONTEND_COMMANDS)

    def test_10_every_npm_script_the_workflow_runs_exists(self):
        package = json.loads((ROOT / "frontend" / "package.json").read_text(encoding="utf-8"))
        commands = run_commands(load_workflow()["jobs"]["frontend"])
        names = [m.group(1) for c in commands if (m := re.fullmatch(r"npm run (\S+)", c))]
        self.assertEqual(names, ["typecheck", "lint", "build"])
        for name in names:
            with self.subTest(script=name):
                self.assertIn(name, package["scripts"])
        # `npm test` is shorthand for the "test" script.
        self.assertIn("test", package["scripts"])


class RequirementsPinningTests(SimpleTestCase):
    def test_11_every_requirement_is_pinned_to_an_exact_version(self):
        for filename in ("requirements.txt", "requirements-dev.txt"):
            lines = (ROOT / filename).read_text(encoding="utf-8").splitlines()
            for line in (ln.strip() for ln in lines):
                if not line or line.startswith("#") or line.startswith("-r "):
                    continue
                with self.subTest(file=filename, line=line):
                    self.assertRegex(line, PINNED_REQUIREMENT)
