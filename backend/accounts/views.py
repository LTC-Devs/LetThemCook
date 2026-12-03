from django.contrib.auth import authenticate
from django.shortcuts import render
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.authtoken.models import Token
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response

from accounts.models import User
from accounts.serializers import RegistrationSerializer, LoginSerializer


@extend_schema(request=RegistrationSerializer)
@api_view(["POST"])
def register(request: Request) -> Response:
    serializer = RegistrationSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    user = serializer.save()

    token = Token.objects.create(user=user)
    return Response({"id": user.id, "email": user.email, "token": token.key}, status=status.HTTP_201_CREATED)

@extend_schema(request=LoginSerializer)
@api_view(["POST"])
def login(request: Request) -> Response:
    serializer = LoginSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)

    user = authenticate(request, email=serializer.validated_data["email"], password=serializer.validated_data["password"])
    if user is None:
        return Response({"error": "invalid_credentials"}, status=status.HTTP_400_BAD_REQUEST)

    token, _ = Token.objects.get_or_create(user=user)
    return Response({"token": token.key})

@api_view(["POST"])
@permission_classes([IsAuthenticated])
def logout(request: Request) -> Response:
    request.auth.delete()
    return Response(status=status.HTTP_204_NO_CONTENT)
