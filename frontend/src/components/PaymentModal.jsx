import { useState } from 'react';
import { formatCurrency } from '../utils/formatters';
import { FormField } from './FormField';
import { Modal } from './Modal';
import { Spinner } from './Spinner';

export function PaymentModal({ isOpen, onClose, onSubmit, flight, seatsBooked, submitting, apiError, fieldErrors }) {
  const [form, setForm] = useState({
    card_holder: '',
    card_number: '',
    expiry: '',
    cvv: '',
  });
  const [localErrors, setLocalErrors] = useState({});

  const totalAmount = Number(flight?.price || 0) * seatsBooked;
  const mergedErrors = { ...localErrors, ...fieldErrors };

  function handleChange(e) {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setLocalErrors((prev) => ({ ...prev, [name]: '' }));
  }

  function validateClient() {
    const errs = {};
    if (!form.card_holder.trim()) errs.card_holder = 'Card holder name is required.';
    const digits = form.card_number.replace(/[\s-]+/g, '');
    if (!/^\d{13,19}$/.test(digits)) errs.card_number = 'Enter 13 to 19 card digits.';
    if (!/^(0[1-9]|1[0-2])\/(\d{2}|\d{4})$/.test(form.expiry.trim())) {
      errs.expiry = 'Use MM/YY format (e.g. 12/28).';
    }
    if (!/^\d{3,4}$/.test(form.cvv.trim())) errs.cvv = 'Enter a 3 or 4 digit CVV.';
    setLocalErrors(errs);
    return Object.keys(errs).length === 0;
  }

  function handleSubmit(e) {
    e.preventDefault();
    if (!validateClient()) return;
    onSubmit({
      card_holder: form.card_holder.trim(),
      card_number: form.card_number.replace(/[\s-]+/g, ''),
      expiry: form.expiry.trim(),
      cvv: form.cvv.trim(),
    });
  }

  return (
    <Modal isOpen={isOpen} onClose={submitting ? () => {} : onClose} title="Payment Checkout">
      <div className="mb-4 flex items-center justify-between rounded-lg bg-slate-100 px-4 py-3 text-sm">
        <span className="font-medium text-slate-700">
          {flight?.flight_number} ({flight?.origin_airport} → {flight?.destination_airport}) · {seatsBooked} seat
          {seatsBooked > 1 ? 's' : ''}
        </span>
        <span className="text-base font-bold text-slate-900">{formatCurrency(totalAmount)}</span>
      </div>

      {apiError && (
        <div role="alert" aria-live="polite" className="mb-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
          {apiError}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <FormField id="card_holder" label="Cardholder Name" error={mergedErrors.card_holder} required>
          <input
            id="card_holder"
            name="card_holder"
            type="text"
            autoComplete="cc-name"
            placeholder="Jane Doe"
            value={form.card_holder}
            onChange={handleChange}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
          />
        </FormField>

        <FormField id="card_number" label="Card Number" error={mergedErrors.card_number} required>
          <input
            id="card_number"
            name="card_number"
            type="text"
            inputMode="numeric"
            autoComplete="cc-number"
            placeholder="4111 1111 1111 4242"
            value={form.card_number}
            onChange={handleChange}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
          />
        </FormField>

        <div className="grid grid-cols-2 gap-3">
          <FormField id="expiry" label="Expiry (MM/YY)" error={mergedErrors.expiry} required>
            <input
              id="expiry"
              name="expiry"
              type="text"
              placeholder="12/28"
              autoComplete="cc-exp"
              value={form.expiry}
              onChange={handleChange}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
          </FormField>
          <FormField id="cvv" label="CVV" error={mergedErrors.cvv} required>
            <input
              id="cvv"
              name="cvv"
              type="password"
              inputMode="numeric"
              autoComplete="cc-csc"
              placeholder="123"
              maxLength={4}
              value={form.cvv}
              onChange={handleChange}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
          </FormField>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting && <Spinner size="sm" className="border-white border-t-transparent" />}
            <span>{submitting ? 'Processing...' : `Pay ${formatCurrency(totalAmount)}`}</span>
          </button>
        </div>
      </form>
    </Modal>
  );
}
