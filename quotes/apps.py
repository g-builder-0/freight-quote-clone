from django.apps import AppConfig


class QuotesConfig(AppConfig):
    name = "quotes"

    def ready(self):
        # Registers the sign-in description for the OpenAPI schema (Slice 8).
        from . import schema_extensions  # noqa: F401
