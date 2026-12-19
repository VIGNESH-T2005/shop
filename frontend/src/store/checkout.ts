import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { Address } from '../types';

interface CheckoutState {
  email: string;
  address: Address | null;
  method: 'standard' | 'express';
  coupon: string;
  /** Generated once per checkout attempt so retries never create a duplicate order. */
  idempotencyKey: string;
  set: (p: Partial<Omit<CheckoutState, 'set' | 'reset' | 'newAttempt'>>) => void;
  newAttempt: () => string;
  reset: () => void;
}
const initial = { email: '', address: null, method: 'standard' as const, coupon: '', idempotencyKey: '' };

const makeKey = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `sz-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;

/** Kept in sessionStorage only: it is cleared when the tab closes, and never holds payment details. */
export const useCheckout = create<CheckoutState>()(
  persist(
    (set, get) => ({
      ...initial,
      set: (p) => set(p),
      newAttempt: () => {
        const key = get().idempotencyKey || makeKey();
        if (!get().idempotencyKey) set({ idempotencyKey: key });
        return key;
      },
      reset: () => set(initial),
    }),
    { name: 'sz-checkout', storage: createJSONStorage(() => sessionStorage) },
  ),
);
