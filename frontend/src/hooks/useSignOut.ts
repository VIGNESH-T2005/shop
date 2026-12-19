import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../store/auth';
import { useCart } from '../store/cart';
import { useCheckout } from '../store/checkout';
import { useWishlist } from '../store/wishlist';
import { toast } from '../store/ui';

/** Sign out everywhere and wipe signed-in local copies so the next person on this device sees a clean slate. */
export function useSignOut() {
  const nav = useNavigate();
  const qc = useQueryClient();
  return useCallback(async () => {
    await useAuth.getState().logout();
    useCart.getState().clear();
    useWishlist.getState().clear();
    useCheckout.getState().reset();
    qc.clear();
    toast.success('You have been signed out.');
    nav('/');
  }, [nav, qc]);
}
