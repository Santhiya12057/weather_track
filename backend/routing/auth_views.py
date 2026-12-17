"""Authentication endpoints for RouteWise dispatchers."""

from __future__ import annotations

from django.contrib.auth import authenticate, get_user_model
from django.db import IntegrityError
from rest_framework import serializers, status
from rest_framework.authtoken.models import Token
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

User = get_user_model()

DEMO_USER_EMAIL = "dispatch@routewise.io"
DEMO_USER_PASS = "RouteWise2026!"


def _ensure_demo_user() -> User:
    user, created = User.objects.get_or_create(
        username=DEMO_USER_EMAIL,
        defaults={
            "email": DEMO_USER_EMAIL,
            "first_name": "Alex",
            "last_name": "Morgan",
        },
    )
    if created or not user.check_password(DEMO_USER_PASS):
        user.set_password(DEMO_USER_PASS)
        user.save()
    return user


def _serialize_user(user: User) -> dict:
    full_name = f"{user.first_name} {user.last_name}".strip() or user.username
    return {
        "id": user.id,
        "email": user.email or user.username,
        "name": full_name,
        "role": "Operations Lead" if user.username == DEMO_USER_EMAIL else "Fleet Dispatcher",
    }


class LoginSerializer(serializers.Serializer):
    email = serializers.CharField(required=True, allow_blank=False)
    password = serializers.CharField(required=True, allow_blank=False)


class RegisterSerializer(serializers.Serializer):
    name = serializers.CharField(required=True, allow_blank=False, max_length=120)
    email = serializers.EmailField(required=True)
    password = serializers.CharField(required=True, min_length=6, max_length=128)


@api_view(["POST"])
def login_view(request):
    _ensure_demo_user()

    serializer = LoginSerializer(data=request.data)
    if not serializer.is_valid():
        return Response(
            {
                "success": False,
                "error": {
                    "code": "validation_error",
                    "message": "Email and password are required.",
                    "details": serializer.errors,
                },
            },
            status=status.HTTP_400_BAD_REQUEST,
        )

    identifier = serializer.validated_data["email"].strip().lower()
    password = serializer.validated_data["password"]

    user = authenticate(request, username=identifier, password=password)
    if user is None:
        # Allow login by email field if username differs
        match = User.objects.filter(email__iexact=identifier).first()
        if match:
            user = authenticate(request, username=match.username, password=password)

    if user is None:
        return Response(
            {
                "success": False,
                "error": {
                    "code": "invalid_credentials",
                    "message": "Invalid email or password.",
                },
            },
            status=status.HTTP_401_UNAUTHORIZED,
        )

    token, _ = Token.objects.get_or_create(user=user)
    return Response(
        {
            "success": True,
            "token": token.key,
            "user": _serialize_user(user),
        }
    )


@api_view(["POST"])
def register_view(request):
    serializer = RegisterSerializer(data=request.data)
    if not serializer.is_valid():
        return Response(
            {
                "success": False,
                "error": {
                    "code": "validation_error",
                    "message": "Please check your registration details.",
                    "details": serializer.errors,
                },
            },
            status=status.HTTP_400_BAD_REQUEST,
        )

    name = serializer.validated_data["name"].strip()
    email = serializer.validated_data["email"].strip().lower()
    password = serializer.validated_data["password"]

    if User.objects.filter(username__iexact=email).exists() or User.objects.filter(email__iexact=email).exists():
        return Response(
            {
                "success": False,
                "error": {
                    "code": "email_exists",
                    "message": "An account with this email already exists.",
                },
            },
            status=status.HTTP_409_CONFLICT,
        )

    parts = name.split(" ", 1)
    first_name = parts[0]
    last_name = parts[1] if len(parts) > 1 else ""

    try:
        user = User.objects.create_user(
            username=email,
            email=email,
            password=password,
            first_name=first_name,
            last_name=last_name,
        )
    except IntegrityError:
        return Response(
            {
                "success": False,
                "error": {
                    "code": "email_exists",
                    "message": "An account with this email already exists.",
                },
            },
            status=status.HTTP_409_CONFLICT,
        )

    token, _ = Token.objects.get_or_create(user=user)
    return Response(
        {
            "success": True,
            "token": token.key,
            "user": _serialize_user(user),
        },
        status=status.HTTP_201_CREATED,
    )


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def me_view(request):
    return Response({"success": True, "user": _serialize_user(request.user)})


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def logout_view(request):
    Token.objects.filter(user=request.user).delete()
    return Response({"success": True})
