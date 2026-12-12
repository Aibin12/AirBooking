from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers, status
from rest_framework.exceptions import APIException, AuthenticationFailed
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer, TokenRefreshSerializer

User = get_user_model()


class AccountPendingException(APIException):
    status_code = status.HTTP_403_FORBIDDEN
    default_detail = "Your account is awaiting admin approval."
    default_code = "account_pending"


class AccountRejectedException(APIException):
    status_code = status.HTTP_403_FORBIDDEN
    default_detail = "Your account registration has been rejected."
    default_code = "account_rejected"


class UserSerializer(serializers.ModelSerializer):
    is_admin_role = serializers.BooleanField(read_only=True)

    class Meta:
        model = User
        fields = (
            "id",
            "email",
            "first_name",
            "last_name",
            "phone",
            "approval_status",
            "rejection_reason",
            "is_staff",
            "is_admin_role",
            "date_joined",
        )
        read_only_fields = fields


class RegisterSerializer(serializers.Serializer):
    email = serializers.EmailField()
    first_name = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    last_name = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    phone = serializers.CharField(max_length=20, required=False, allow_blank=True, default="")
    password = serializers.CharField(write_only=True, style={"input_type": "password"})
    password_confirm = serializers.CharField(write_only=True, style={"input_type": "password"})

    def validate_email(self, value: str) -> str:
        normalized = value.strip().lower()
        if User.objects.filter(email__iexact=normalized).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return normalized

    def validate(self, attrs: dict) -> dict:
        password = attrs.get("password", "")
        password_confirm = attrs.get("password_confirm", "")
        if password != password_confirm:
            raise serializers.ValidationError({"password_confirm": ["Passwords do not match."]})

        candidate_user = User(
            email=attrs.get("email", ""),
            first_name=attrs.get("first_name", ""),
            last_name=attrs.get("last_name", ""),
        )
        try:
            validate_password(password, user=candidate_user)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"password": list(exc.messages)})

        return attrs

    def create(self, validated_data: dict) -> User:
        validated_data.pop("password_confirm", None)
        password = validated_data.pop("password")
        return User.objects.create_user(password=password, **validated_data)


class CustomTokenObtainPairSerializer(TokenObtainPairSerializer):
    username_field = "email"

    def validate(self, attrs: dict) -> dict:
        email = (attrs.get("email") or "").strip().lower()
        password = attrs.get("password") or ""

        user = User.objects.filter(email__iexact=email).first()
        if not user or not user.check_password(password):
            raise AuthenticationFailed("Invalid email or password.", code="invalid_credentials")

        if not user.is_active:
            raise AuthenticationFailed("This account is disabled.", code="account_inactive")

        if user.approval_status == User.ApprovalStatus.PENDING:
            raise AccountPendingException()
        if user.approval_status == User.ApprovalStatus.REJECTED:
            detail = "Your account registration has been rejected."
            if user.rejection_reason:
                detail = f"{detail} Reason: {user.rejection_reason}"
            raise AccountRejectedException(detail=detail)

        refresh = self.get_token(user)
        return {
            "refresh": str(refresh),
            "access": str(refresh.access_token),
            "user": UserSerializer(user).data,
        }


class ApprovedTokenRefreshSerializer(TokenRefreshSerializer):
    def validate(self, attrs: dict) -> dict:
        refresh = self.token_class(attrs["refresh"])
        user_id = refresh.payload.get("user_id")
        user = User.objects.filter(pk=user_id).first()

        if not user or not user.is_active:
            raise AuthenticationFailed("User account not found or inactive.", code="invalid_token")
        if user.approval_status == User.ApprovalStatus.PENDING:
            raise AccountPendingException()
        if user.approval_status == User.ApprovalStatus.REJECTED:
            raise AccountRejectedException()

        return super().validate(attrs)


class RejectUserSerializer(serializers.Serializer):
    reason = serializers.CharField(required=False, allow_blank=True, default="", max_length=500)
