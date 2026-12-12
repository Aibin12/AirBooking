import logging
from typing import Any

from django.core.exceptions import PermissionDenied as DjangoPermissionDenied
from django.http import Http404
from rest_framework import exceptions, status
from rest_framework.response import Response
from rest_framework.views import exception_handler

logger = logging.getLogger(__name__)


def _extract_code(exc: Exception, default_code: str = "error") -> str:
    if hasattr(exc, "get_codes"):
        codes = exc.get_codes()
        if isinstance(codes, str):
            return codes
        if isinstance(codes, dict):
            for val in codes.values():
                if isinstance(val, list) and val:
                    return str(val[0])
                if isinstance(val, str):
                    return val
        if isinstance(codes, list) and codes:
            return str(codes[0])
    if hasattr(exc, "default_code"):
        return str(exc.default_code)
    return default_code


def _normalize_errors(data: Any) -> dict[str, list[str]]:
    errors: dict[str, list[str]] = {}
    if isinstance(data, dict):
        for key, value in data.items():
            if key in ("detail", "code"):
                continue
            if isinstance(value, list):
                errors[key] = [str(v) for v in value]
            elif isinstance(value, dict):
                nested = _normalize_errors(value)
                for n_key, n_val in nested.items():
                    errors[f"{key}.{n_key}"] = n_val
            else:
                errors[key] = [str(value)]
    elif isinstance(data, list):
        errors["non_field_errors"] = [str(v) for v in data]
    return errors


def custom_exception_handler(exc: Exception, context: dict) -> Response | None:
    """
    Normalize all DRF error responses into:
    {"detail": "Human readable message", "code": "machine_code", "errors": {"field": ["msg"]}}
    """
    response = exception_handler(exc, context)
    if response is None:
        return None

    data = response.data
    code = _extract_code(exc, default_code="error")
    errors: dict[str, list[str]] = {}
    detail = "An error occurred."

    if isinstance(exc, exceptions.ValidationError):
        code = _extract_code(exc, default_code="validation_error")
        if code in ("invalid", "blank", "required", "null"):
            # Preserve explicit domain codes if set, otherwise use validation_error when multi-field
            if isinstance(data, dict) and len(data) > 1:
                code = "validation_error"
        errors = _normalize_errors(data)
        if isinstance(data, dict) and "detail" in data:
            detail = str(data["detail"])
        elif errors:
            first_field = next(iter(errors))
            first_msg = errors[first_field][0] if errors[first_field] else "Invalid input."
            detail = first_msg if first_field == "non_field_errors" else f"{first_field}: {first_msg}"
        else:
            detail = "Validation failed."
    elif isinstance(data, dict):
        if "detail" in data:
            detail = str(data["detail"])
        if "code" in data:
            code = str(data["code"])
        errors = _normalize_errors(data)
    elif isinstance(data, list) and data:
        detail = str(data[0])
        errors = {"non_field_errors": [str(item) for item in data]}

    if isinstance(exc, (Http404, exceptions.NotFound)):
        code = "not_found"
    elif isinstance(exc, (DjangoPermissionDenied, exceptions.PermissionDenied)):
        if code == "permission_denied":
            code = "permission_denied"
    elif isinstance(exc, exceptions.AuthenticationFailed):
        if code == "authentication_failed":
            code = "authentication_failed"
    elif isinstance(exc, exceptions.NotAuthenticated):
        code = "not_authenticated"
    elif isinstance(exc, exceptions.Throttled):
        code = "throttled"

    if response.status_code >= status.HTTP_500_INTERNAL_SERVER_ERROR:
        logger.exception("Unhandled server exception in API view", exc_info=exc)

    response.data = {
        "detail": detail,
        "code": code,
        "errors": errors,
    }
    return response
