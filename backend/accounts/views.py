from django.conf import settings
from django.contrib.auth import get_user_model
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from .serializers import PasswordChangeSerializer, SignupSerializer, UserSerializer

User = get_user_model()


def _cookie_opts(max_age: int | None):
    return {
        "httponly": True,
        "secure": settings.AUTH_COOKIE_SECURE,
        "samesite": settings.AUTH_COOKIE_SAMESITE,
        "path": "/",
        "domain": settings.AUTH_COOKIE_DOMAIN,
        "max_age": max_age,
    }


def set_auth_cookies(response, access: str, refresh: str):
    access_max = int(settings.SIMPLE_JWT["ACCESS_TOKEN_LIFETIME"].total_seconds())
    refresh_max = int(settings.SIMPLE_JWT["REFRESH_TOKEN_LIFETIME"].total_seconds())
    response.set_cookie(
        settings.AUTH_COOKIE_ACCESS_NAME,
        access,
        **_cookie_opts(access_max),
    )
    response.set_cookie(
        settings.AUTH_COOKIE_REFRESH_NAME,
        refresh,
        **_cookie_opts(refresh_max),
    )


def clear_auth_cookies(response):
    response.delete_cookie(settings.AUTH_COOKIE_ACCESS_NAME, path="/", domain=settings.AUTH_COOKIE_DOMAIN)
    response.delete_cookie(settings.AUTH_COOKIE_REFRESH_NAME, path="/", domain=settings.AUTH_COOKIE_DOMAIN)


class CookieTokenObtainPairView(TokenObtainPairView):
    def post(self, request, *args, **kwargs):
        response = super().post(request, *args, **kwargs)
        if response.status_code != status.HTTP_200_OK:
            return response
        body = dict(response.data)
        access, refresh = body.get("access"), body.get("refresh")
        if access and refresh:
            set_auth_cookies(response, access, refresh)
        user = self._user_from_access(access)
        response.data = UserSerializer(user).data if user else {}
        return response

    @staticmethod
    def _user_from_access(access: str | None):
        if not access:
            return None
        from rest_framework_simplejwt.tokens import AccessToken

        token = AccessToken(access)
        uid = token.get("user_id")
        if not uid:
            return None
        try:
            return User.objects.get(pk=uid)
        except User.DoesNotExist:
            return None


class CookieTokenRefreshView(TokenRefreshView):
    def post(self, request, *args, **kwargs):
        refresh = request.data.get("refresh") or request.COOKIES.get(
            settings.AUTH_COOKIE_REFRESH_NAME
        )
        if not refresh:
            return Response(
                {"detail": "Refresh token not found."},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        serializer = self.get_serializer(data={"refresh": refresh})
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        response = Response({"detail": "ok"}, status=status.HTTP_200_OK)
        access = data.get("access")
        refresh_new = data.get("refresh")
        access_max = int(settings.SIMPLE_JWT["ACCESS_TOKEN_LIFETIME"].total_seconds())
        if access:
            response.set_cookie(
                settings.AUTH_COOKIE_ACCESS_NAME,
                access,
                **_cookie_opts(access_max),
            )
        if refresh_new:
            refresh_max = int(settings.SIMPLE_JWT["REFRESH_TOKEN_LIFETIME"].total_seconds())
            response.set_cookie(
                settings.AUTH_COOKIE_REFRESH_NAME,
                refresh_new,
                **_cookie_opts(refresh_max),
            )
        return response


class SignupView(APIView):
    permission_classes = (permissions.AllowAny,)

    def post(self, request):
        ser = SignupSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        user = ser.save()
        refresh = RefreshToken.for_user(user)
        access = str(refresh.access_token)
        refresh_s = str(refresh)
        out = UserSerializer(user).data
        response = Response(out, status=status.HTTP_201_CREATED)
        set_auth_cookies(response, access, refresh_s)
        return response


class LogoutView(APIView):
    def post(self, request):
        response = Response(status=status.HTTP_204_NO_CONTENT)
        refresh = request.COOKIES.get(settings.AUTH_COOKIE_REFRESH_NAME)
        if refresh:
            try:
                token = RefreshToken(refresh)
                token.blacklist()
            except TokenError:
                pass
        clear_auth_cookies(response)
        return response


class MeView(APIView):
    def get(self, request):
        return Response(UserSerializer(request.user).data)

    def patch(self, request):
        ser = UserSerializer(request.user, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
        return Response(ser.data)


class PasswordChangeView(APIView):
    def post(self, request):
        if not request.user or not request.user.is_authenticated:
            return Response(status=status.HTTP_401_UNAUTHORIZED)
        ser = PasswordChangeSerializer(data=request.data, context={"request": request})
        ser.is_valid(raise_exception=True)
        request.user.set_password(ser.validated_data["new_password"])
        request.user.save()
        return Response(status=status.HTTP_204_NO_CONTENT)


class PasswordResetRequestView(APIView):
    permission_classes = (permissions.AllowAny,)

    def post(self, request):
        from django.contrib.auth.tokens import default_token_generator
        from django.utils.http import urlsafe_base64_encode
        from django.utils.encoding import force_bytes

        email = (request.data.get("email") or "").strip().lower()
        if not email:
            return Response(status=status.HTTP_204_NO_CONTENT)
        try:
            user = User.objects.get(email=email)
        except User.DoesNotExist:
            return Response(status=status.HTTP_204_NO_CONTENT)
        uid = urlsafe_base64_encode(force_bytes(user.pk))
        token = default_token_generator.make_token(user)
        link = f"{settings.FRONTEND_ORIGIN}/reset-password?uid={uid}&token={token}"
        if settings.DEBUG:
            print(f"[password reset] {link}")
        return Response({"detail": "If an account exists, instructions were sent."}, status=status.HTTP_200_OK)


class PasswordResetConfirmView(APIView):
    permission_classes = (permissions.AllowAny,)

    def post(self, request):
        from django.contrib.auth.tokens import default_token_generator
        from django.utils.http import urlsafe_base64_decode

        uid = request.data.get("uid")
        token = request.data.get("token")
        password = request.data.get("password")
        if not uid or not token or not password:
            return Response({"detail": "Invalid payload."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            pk = urlsafe_base64_decode(uid).decode()
            user = User.objects.get(pk=pk)
        except (User.DoesNotExist, ValueError, UnicodeDecodeError):
            return Response({"detail": "Invalid token."}, status=status.HTTP_400_BAD_REQUEST)
        if not default_token_generator.check_token(user, token):
            return Response({"detail": "Invalid or expired token."}, status=status.HTTP_400_BAD_REQUEST)
        from django.contrib.auth.password_validation import validate_password as vp

        vp(password)
        user.set_password(password)
        user.save()
        return Response(status=status.HTTP_204_NO_CONTENT)
