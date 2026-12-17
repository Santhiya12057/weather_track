from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import exception_handler


class RouteWiseError(Exception):
    """Base application exception returning structured JSON errors."""

    status_code = status.HTTP_400_BAD_REQUEST
    code = "routewise_error"

    def __init__(self, message: str, *, code: str | None = None, status_code: int | None = None, details=None):
        super().__init__(message)
        self.message = message
        if code is not None:
            self.code = code
        if status_code is not None:
            self.status_code = status_code
        self.details = details


class MissingCredentialError(RouteWiseError):
    status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    code = "missing_credentials"


class GeocodingError(RouteWiseError):
    status_code = status.HTTP_400_BAD_REQUEST
    code = "geocoding_error"


class RoutingProviderError(RouteWiseError):
    status_code = status.HTTP_502_BAD_GATEWAY
    code = "routing_provider_error"


class WeatherProviderError(RouteWiseError):
    status_code = status.HTTP_502_BAD_GATEWAY
    code = "weather_provider_error"


def custom_exception_handler(exc, context):
    if isinstance(exc, RouteWiseError):
        payload = {
            "success": False,
            "error": {
                "code": exc.code,
                "message": exc.message,
            },
        }
        if exc.details is not None:
            payload["error"]["details"] = exc.details
        return Response(payload, status=exc.status_code)

    response = exception_handler(exc, context)
    if response is not None:
        return Response(
            {
                "success": False,
                "error": {
                    "code": "validation_error" if response.status_code == 400 else "api_error",
                    "message": "Invalid request parameters." if response.status_code == 400 else str(exc),
                    "details": response.data,
                },
            },
            status=response.status_code,
        )
    return response
