export function parseApiError(error) {
  if (!error) {
    return { detail: 'An unexpected error occurred.', code: 'unknown', errors: {}, status: 0 };
  }
  if (!error.response) {
    return {
      detail: 'Unable to reach the server. Please check your connection and try again.',
      code: 'network_error',
      errors: {},
      status: 0,
    };
  }
  const { status, data } = error.response;
  const code = data?.code || 'error';
  const errors = data?.errors && typeof data.errors === 'object' ? data.errors : {};
  let detail = data?.detail || 'Request failed. Please check your input.';

  if (code === 'account_pending') {
    detail = data?.detail || 'Your account is awaiting admin approval.';
  } else if (code === 'account_rejected') {
    detail = data?.detail || 'Your account registration has been rejected.';
  } else if (code === 'insufficient_seats') {
    detail = data?.detail || 'Not enough seats remain on this flight.';
  } else if (code === 'flight_unavailable') {
    detail = data?.detail || 'This flight is no longer available for booking.';
  } else if (code === 'payment_failed') {
    detail = data?.detail || 'Payment was declined. No seats were reserved.';
  } else if (code === 'flight_has_bookings') {
    detail = data?.detail || 'Cannot delete a flight with existing bookings.';
  }

  return { detail, code, errors, status };
}

export function mapFieldErrors(errorsObj) {
  if (!errorsObj || typeof errorsObj !== 'object') return {};
  const mapped = {};
  for (const [key, messages] of Object.entries(errorsObj)) {
    const msg = Array.isArray(messages) ? messages[0] : String(messages);
    mapped[key] = msg;
    if (key.includes('.')) {
      const shortKey = key.split('.').pop();
      if (shortKey && !mapped[shortKey]) {
        mapped[shortKey] = msg;
      }
    }
  }
  return mapped;
}
