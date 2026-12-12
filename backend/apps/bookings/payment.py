import re
from dataclasses import dataclass
from datetime import datetime, timezone
from decimal import Decimal

EXPIRY_PATTERN = re.compile(r"^(0[1-9]|1[0-2])\/(\d{2}|\d{4})$")


@dataclass(frozen=True)
class PaymentResult:
    success: bool
    last4: str
    reason: str = ""


def normalize_card_number(card_number: str) -> str:
    digits = re.sub(r"[\s-]+", "", str(card_number or ""))
    if not digits.isdigit() or not (13 <= len(digits) <= 19):
        raise ValueError("Card number must contain between 13 and 19 digits.")
    return digits


def validate_expiry(expiry: str) -> tuple[int, int]:
    cleaned = str(expiry or "").strip()
    match = EXPIRY_PATTERN.match(cleaned)
    if not match:
        raise ValueError("Expiry must be in MM/YY or MM/YYYY format.")
    month = int(match.group(1))
    year_str = match.group(2)
    year = 2000 + int(year_str) if len(year_str) == 2 else int(year_str)

    now = datetime.now(timezone.utc)
    if (year, month) < (now.year, now.month):
        raise ValueError("Card expiry date cannot be in the past.")
    return month, year


def validate_cvv(cvv: str) -> str:
    cleaned = str(cvv or "").strip()
    if not cleaned.isdigit() or len(cleaned) not in (3, 4):
        raise ValueError("CVV must be 3 or 4 digits.")
    return cleaned


def process_simulated_payment(
    *,
    card_holder: str,
    card_number: str,
    expiry: str,
    cvv: str,
    amount: Decimal,
) -> PaymentResult:
    """
    Pure simulated payment processor.
    Never logs or persists full card numbers or CVV.
    Rule: card numbers ending in '0000' simulate a declined payment; all other valid cards succeed.
    """
    if not str(card_holder or "").strip():
        raise ValueError("Card holder name is required.")
    digits = normalize_card_number(card_number)
    validate_expiry(expiry)
    validate_cvv(cvv)

    if amount <= Decimal("0.00"):
        raise ValueError("Payment amount must be positive.")

    last4 = digits[-4:]
    if digits.endswith("0000"):
        return PaymentResult(
            success=False,
            last4=last4,
            reason="Card declined by simulated payment processor.",
        )

    return PaymentResult(success=True, last4=last4)
