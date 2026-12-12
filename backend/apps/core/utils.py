import secrets
import string

BOOKING_REF_ALPHABET = string.ascii_uppercase + string.digits


def generate_booking_reference(prefix: str = "AB", length: int = 6) -> str:
    """Generate a random uppercase alphanumeric booking reference like AB-XXXXXX."""
    suffix = "".join(secrets.choice(BOOKING_REF_ALPHABET) for _ in range(length))
    return f"{prefix}-{suffix}"
