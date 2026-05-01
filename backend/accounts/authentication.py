from django.conf import settings
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError


class CookieJWTAuthentication(JWTAuthentication):
    """
    Prefer HTTP-only access cookie; fall back to Authorization: Bearer for API clients.
    """

    def authenticate(self, request):
        cookie_name = settings.AUTH_COOKIE_ACCESS_NAME
        raw = request.COOKIES.get(cookie_name)
        if raw:
            try:
                validated = self.get_validated_token(raw)
            except (InvalidToken, TokenError):
                return None
            return self.get_user(validated), validated
        return super().authenticate(request)
