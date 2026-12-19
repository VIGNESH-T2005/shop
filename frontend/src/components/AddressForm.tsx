import { useEffect, useId, useState, type FormEvent } from 'react';
import { INDIAN_STATES, isValidMobile, isValidPincode, normaliseMobile } from '../lib/india';
import type { Address } from '../types';
import { Field } from './Field';
import { Spinner } from './StateViews';

type Errors = Partial<Record<keyof Address, string>>;

const emptyAddress = (): Address => ({
  label: '',
  fullName: '',
  line1: '',
  line2: '',
  city: '',
  state: '',
  postalCode: '',
  country: 'IN',
  phone: '',
  isDefault: false,
});

export function validateAddress(a: Address): Errors {
  const e: Errors = {};
  if (!a.fullName || a.fullName.trim().length < 2) e.fullName = 'Enter the full name of the recipient.';
  if (!a.line1 || a.line1.trim().length < 3) e.line1 = 'Enter house / flat number and street.';
  if (!a.city || a.city.trim().length < 2) e.city = 'Enter the city or town.';
  if (!a.state || !(INDIAN_STATES as readonly string[]).includes(a.state)) e.state = 'Choose a valid Indian state or union territory.';
  if (!isValidPincode(a.postalCode || '')) e.postalCode = 'Enter a valid 6-digit PIN code (first digit 1–9).';
  if (!isValidMobile(a.phone || '')) e.phone = 'Enter a valid 10-digit Indian mobile number starting with 6–9.';
  return e;
}

/** Converts a filled form into the payload the API expects (trimmed, normalised mobile, country IN). */
export function toAddressPayload(a: Address): Address {
  return {
    ...(a._id ? { _id: a._id } : {}),
    ...(a.label?.trim() ? { label: a.label.trim() } : {}),
    fullName: a.fullName.trim(),
    line1: a.line1.trim(),
    ...(a.line2?.trim() ? { line2: a.line2.trim() } : {}),
    city: a.city.trim(),
    state: a.state,
    postalCode: a.postalCode.trim(),
    country: 'IN',
    phone: normaliseMobile(a.phone.trim()),
    isDefault: Boolean(a.isDefault),
  };
}

/** Indian address form used in checkout and account settings. */
export function AddressForm({
  initial,
  onSubmit,
  onCancel,
  submitLabel = 'Save address',
  busy = false,
  serverError,
  showDefault = true,
  resetOnSuccess = false,
}: {
  initial?: Partial<Address>;
  onSubmit: (address: Address) => void | Promise<void>;
  onCancel?: () => void;
  submitLabel?: string;
  busy?: boolean;
  serverError?: string;
  showDefault?: boolean;
  resetOnSuccess?: boolean;
}) {
  const formId = useId();
  const [values, setValues] = useState<Address>({ ...emptyAddress(), ...initial });
  const [errors, setErrors] = useState<Errors>({});
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    setValues({ ...emptyAddress(), ...initial });
    setErrors({});
    setTouched(false);
    // Re-initialise only when the caller swaps the record being edited.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial?._id]);

  const set = <K extends keyof Address>(key: K, value: Address[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    if (touched && errors[key]) {
      setErrors((e) => {
        const next = { ...e };
        delete next[key];
        return next;
      });
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    const found = validateAddress(values);
    setErrors(found);
    if (Object.keys(found).length) {
      const first = Object.keys(found)[0];
      document.getElementById(`${formId}-${first}`)?.focus();
      return;
    }
    await onSubmit(toAddressPayload(values));
    if (resetOnSuccess) {
      setValues({ ...emptyAddress(), fullName: initial?.fullName ?? '', phone: initial?.phone ?? '' });
      setTouched(false);
    }
  };

  const fid = (k: string) => `${formId}-${k}`;

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {serverError && (
        <p className="rounded-xl border border-danger/25 bg-danger/[0.05] px-4 py-3 text-sm text-danger" role="alert">
          {serverError}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field htmlFor={fid('fullName')} label="Full name" error={errors.fullName} containerClass="sm:col-span-2">
          <input
            id={fid('fullName')}
            className="input"
            autoComplete="name"
            value={values.fullName}
            onChange={(e) => set('fullName', e.target.value)}
            aria-invalid={errors.fullName ? true : undefined}
            placeholder="e.g. Ananya Iyer"
          />
        </Field>

        <Field htmlFor={fid('phone')} label="Mobile number" error={errors.phone} hint="10-digit Indian mobile number">
          <div className="flex">
            <span className="flex items-center rounded-l-xl border border-r-0 border-line bg-raised px-3 text-sm font-medium text-muted">+91</span>
            <input
              id={fid('phone')}
              className="input rounded-l-none"
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              value={values.phone}
              onChange={(e) => set('phone', e.target.value)}
              aria-invalid={errors.phone ? true : undefined}
              placeholder="98400 12345"
            />
          </div>
        </Field>

        <Field htmlFor={fid('label')} label="Address label" optional error={errors.label}>
          <input
            id={fid('label')}
            className="input"
            value={values.label ?? ''}
            onChange={(e) => set('label', e.target.value)}
            placeholder="Home, Work…"
            maxLength={40}
          />
        </Field>

        <Field htmlFor={fid('line1')} label="House / flat, building, street" error={errors.line1} containerClass="sm:col-span-2">
          <input
            id={fid('line1')}
            className="input"
            autoComplete="address-line1"
            value={values.line1}
            onChange={(e) => set('line1', e.target.value)}
            aria-invalid={errors.line1 ? true : undefined}
            placeholder="12, Kasturi Estate, 3rd Cross Street, Alwarpet"
          />
        </Field>

        <Field htmlFor={fid('line2')} label="Area, landmark" optional error={errors.line2} containerClass="sm:col-span-2">
          <input
            id={fid('line2')}
            className="input"
            autoComplete="address-line2"
            value={values.line2 ?? ''}
            onChange={(e) => set('line2', e.target.value)}
            placeholder="Near Luz Corner"
          />
        </Field>

        <Field htmlFor={fid('city')} label="City" error={errors.city}>
          <input
            id={fid('city')}
            className="input"
            autoComplete="address-level2"
            value={values.city}
            onChange={(e) => set('city', e.target.value)}
            aria-invalid={errors.city ? true : undefined}
            placeholder="Chennai"
          />
        </Field>

        <Field htmlFor={fid('postalCode')} label="PIN code" error={errors.postalCode}>
          <input
            id={fid('postalCode')}
            className="input"
            inputMode="numeric"
            autoComplete="postal-code"
            maxLength={6}
            value={values.postalCode}
            onChange={(e) => set('postalCode', e.target.value.replace(/\D/g, '').slice(0, 6))}
            aria-invalid={errors.postalCode ? true : undefined}
            placeholder="600018"
          />
        </Field>

        <Field htmlFor={fid('state')} label="State / union territory" error={errors.state}>
          <select
            id={fid('state')}
            className="input"
            autoComplete="address-level1"
            value={values.state}
            onChange={(e) => set('state', e.target.value)}
            aria-invalid={errors.state ? true : undefined}
          >
            <option value="">Select state</option>
            {INDIAN_STATES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </Field>

        <Field htmlFor={fid('country')} label="Country">
          <input id={fid('country')} className="input bg-raised/60" value="India" readOnly aria-readonly="true" />
        </Field>
      </div>

      {showDefault && (
        <label className="flex cursor-pointer items-center gap-2.5 text-sm text-ink">
          <input
            type="checkbox"
            checked={Boolean(values.isDefault)}
            onChange={(e) => set('isDefault', e.target.checked)}
            className="h-4 w-4 rounded border-line accent-[#253268]"
          />
          Set as my default address
        </label>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
        {onCancel && (
          <button type="button" onClick={onCancel} className="btn-ghost" disabled={busy}>
            Cancel
          </button>
        )}
        <button type="submit" className="btn-primary" disabled={busy}>
          {busy && <Spinner className="h-4 w-4" />}
          {submitLabel}
        </button>
      </div>
    </form>
  );
}
