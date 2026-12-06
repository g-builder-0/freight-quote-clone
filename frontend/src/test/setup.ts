import { beforeEach } from "vitest";

// Local storage is shared by every test in a file, so a draft saved by one test must not reach
// the next. (Tests that run without a browser have no local storage; nothing to clear there.)
beforeEach(() => {
  try {
    localStorage.clear();
  } catch {
    // no local storage in this environment
  }
});
