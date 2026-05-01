from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.validators import URLValidator
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

User = get_user_model()


class UserSerializer(serializers.ModelSerializer):
    """Use CharField so we can normalize bare domains before URL validation (Model URLField rejects them first)."""

    company_website_url = serializers.CharField(max_length=2048, allow_blank=True, required=False)

    class Meta:
        model = User
        fields = ("id", "email", "display_name", "company_website_url")
        read_only_fields = ("id", "email")

    def validate_company_website_url(self, value):
        v = (value or "").strip()
        if not v:
            return ""
        if "://" not in v:
            v = "https://" + v.lstrip("/")
        try:
            URLValidator()(v)
        except DjangoValidationError:
            raise serializers.ValidationError("Enter a valid URL.")
        return v


class SignupSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=8)

    class Meta:
        model = User
        fields = ("email", "password", "display_name")

    def validate_password(self, value):
        validate_password(value)
        return value

    def create(self, validated_data):
        password = validated_data.pop("password")
        user = User(**validated_data)
        user.set_password(password)
        user.save()
        return user


class PasswordChangeSerializer(serializers.Serializer):
    old_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True, min_length=8)

    def validate_new_password(self, value):
        validate_password(value)
        return value

    def validate(self, attrs):
        user = self.context["request"].user
        if not user.check_password(attrs["old_password"]):
            raise serializers.ValidationError({"old_password": "Invalid password."})
        return attrs
