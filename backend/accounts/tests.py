from rest_framework import status
from rest_framework.authtoken.models import Token
from rest_framework.test import APITestCase
from .models import User

REGISTER_URL = "/api/auth/register/"
LOGIN_URL = "/api/auth/login/"
LOGOUT_URL = "/api/auth/logout/"

TEST_EMAIL = "test@email.com"
TEST_STRONG_PASSWORD = "testtest1234"

import logging

class QuietRequestLogMixin:
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls._request_logger = logging.getLogger("django.request")
        cls._previous_level = cls._request_logger.level
        cls._request_logger.setLevel(logging.ERROR)

    @classmethod
    def tearDownClass(cls):
        cls._request_logger.setLevel(cls._previous_level)
        super().tearDownClass()


class RegistrationTests(QuietRequestLogMixin, APITestCase):
    def test_register_creates_user_and_returns_token(self):
        response = self.client.post(REGISTER_URL, {"email": TEST_EMAIL, "password": TEST_STRONG_PASSWORD}, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["email"], TEST_EMAIL)
        self.assertIn("id", response.data)
        self.assertIn("token", response.data)
        self.assertNotIn("password", response.data)

        user = User.objects.get(email=TEST_EMAIL)
        self.assertEqual(response.data["id"], user.id)
        self.assertEqual(Token.objects.get(user=user).key, response.data["token"])

    def test_register_duplicate_email_fails(self):
        User.objects.create_user(email=TEST_EMAIL, password=TEST_STRONG_PASSWORD)

        response = self.client.post(REGISTER_URL, {"email": TEST_EMAIL, "password": TEST_STRONG_PASSWORD}, format="json")

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("email", response.data)
        self.assertEqual(User.objects.filter(email=TEST_EMAIL).count(), 1)

    def test_register_invalid_email_fails(self):
        response = self.client.post(REGISTER_URL, {"email": "invalid email", "password": TEST_STRONG_PASSWORD}, format="json")

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("email", response.data)
        self.assertFalse(User.objects.exists())

    def test_register_weak_password_fails(self):
        response = self.client.post(REGISTER_URL, {"email": TEST_EMAIL, "password": "1234"}, format="json")

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("password", response.data)
        self.assertFalse(User.objects.exists())


class LoginTests(QuietRequestLogMixin, APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(email=TEST_EMAIL, password=TEST_STRONG_PASSWORD)

    def test_login_returns_token(self):
        response = self.client.post(LOGIN_URL, {"email": TEST_EMAIL, "password": TEST_STRONG_PASSWORD}, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["token"], Token.objects.get(user=self.user).key)

    def test_login_reuses_existing_token(self):
        existing = Token.objects.create(user=self.user)

        response = self.client.post(LOGIN_URL, {"email": TEST_EMAIL, "password": TEST_STRONG_PASSWORD}, format="json")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["token"], existing.key)
        self.assertEqual(Token.objects.filter(user=self.user).count(), 1)

    def test_login_wrong_password_fails(self):
        response = self.client.post(LOGIN_URL, {"email": TEST_EMAIL, "password": "wrong password"}, format="json")

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.data, {"error": "invalid_credentials"})
        self.assertFalse(Token.objects.exists())

    def test_login_invalid_email_fails(self):
        response = self.client.post(LOGIN_URL, {"email": "invalid@email.com", "password": TEST_STRONG_PASSWORD}, format="json")

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.data, {"error": "invalid_credentials"})


class LogoutTests(QuietRequestLogMixin, APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(email=TEST_EMAIL, password=TEST_STRONG_PASSWORD)
        self.token = Token.objects.create(user=self.user)

    def authenticate(self, key):
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {key}")

    def test_logout_deletes_token(self):
        self.authenticate(self.token.key)

        response = self.client.post(LOGOUT_URL)

        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Token.objects.filter(key=self.token.key).exists())

    def test_token_is_unusable_after_logout(self):
        self.authenticate(self.token.key)
        self.client.post(LOGOUT_URL)

        response = self.client.post(LOGOUT_URL)

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_logout_without_token_fails(self):
        response = self.client.post(LOGOUT_URL)

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertTrue(Token.objects.filter(key=self.token.key).exists())

    def test_logout_with_invalid_token_fails(self):
        self.authenticate("invalid-token-key")

        response = self.client.post(LOGOUT_URL)

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertTrue(Token.objects.filter(key=self.token.key).exists())

    def test_logout_only_deletes_own_token(self):
        other = User.objects.create_user(email="other@example.com", password=TEST_STRONG_PASSWORD)
        other_token = Token.objects.create(user=other)
        self.authenticate(self.token.key)

        self.client.post(LOGOUT_URL)

        self.assertTrue(Token.objects.filter(key=other_token.key).exists())


class AuthFlowTests(APITestCase):
    def test_register_login_logout_login(self):
        credentials = {"email": TEST_EMAIL, "password": TEST_STRONG_PASSWORD}

        register = self.client.post(REGISTER_URL, credentials, format="json")
        self.assertEqual(register.status_code, status.HTTP_201_CREATED)

        login = self.client.post(LOGIN_URL, credentials, format="json")
        self.assertEqual(login.status_code, status.HTTP_200_OK)
        self.assertEqual(login.data["token"], register.data["token"])

        self.client.credentials(HTTP_AUTHORIZATION=f"Token {login.data['token']}")
        logout = self.client.post(LOGOUT_URL)
        self.assertEqual(logout.status_code, status.HTTP_204_NO_CONTENT)

        self.client.credentials()
        relogin = self.client.post(LOGIN_URL, credentials, format="json")
        self.assertEqual(relogin.status_code, status.HTTP_200_OK)
        self.assertNotEqual(relogin.data["token"], login.data["token"])
