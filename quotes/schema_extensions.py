"""How the generated API description (OpenAPI) talks about sign-in (Slice 8).

Two small pieces, loaded when the app starts: the cookie sign-in is described as a security
scheme, and every operation that needs a sign-in lists the 401 answer, so the front end's
types and the committed `docs/openapi.yaml` show it without each view repeating it.
"""

from drf_spectacular.extensions import OpenApiAuthenticationExtension


class SessionCookieScheme(OpenApiAuthenticationExtension):
    target_class = "quotes.signin.SessionAuthentication401"
    match_subclasses = True
    name = "cookieAuth"

    def get_security_definition(self, auto_schema):
        return {"type": "apiKey", "in": "cookie", "name": "sessionid"}


def add_not_signed_in_response(result, generator, request, public):
    """Post-processing hook: add a 401 to every operation that requires a sign-in.

    Operations open to everyone carry an empty security option (`{}`), which marks them.
    """
    not_signed_in = {
        "description": "Not signed in.",
        "content": {"application/json": {"schema": {"$ref": "#/components/schemas/ErrorDetail"}}},
    }
    for path_item in result.get("paths", {}).values():
        for operation in path_item.values():
            if not isinstance(operation, dict) or "responses" not in operation:
                continue
            security = operation.get("security")
            if security and {} not in security:
                operation["responses"].setdefault("401", not_signed_in)
    return result
