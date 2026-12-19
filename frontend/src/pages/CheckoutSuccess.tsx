import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AmountSummary } from '../components/AmountSummary';
import { AlertIcon, CheckIcon, ClockIcon, ShieldIcon } from '../components/Icons';
import { OrderItemsList } from '../components/OrderItemsList';
import { Seo } from '../components/Seo';
import { Skeleton } from '../components/Skeleton';
import { EmptyState, ErrorState, Spinner } from '../components/StateViews';
import { api } from '../lib/api';
import { formatDate, formatINR, gatewayBadge, paymentMethodLabel, statusLabel } from '../lib/format';
import { useAuth } from '../store/auth';
import { useCart } from '../store/cart';
import { useCheckout } from '../store/checkout';
import type { Order } from '../types';

/** Stripe Checkout return page. The webhook is the source of truth, so this polls briefly until it lands. */
export default function CheckoutSuccess() {
  const [sp] = useSearchParams();
  const sessionId = sp.get('session_id');
  const user = useAuth((s) => s.user);

  const q = useQuery({
    queryKey: ['order-session', sessionId],
    enabled: Boolean(sessionId),
    queryFn: () => api<Order>(`/orders/by-session?sessionId=${encodeURIComponent(sessionId!)}`),
    retry: (count, err) => (err as any)?.status !== 404 && count < 1,
    refetchInterval: (query) => (query.state.data?.paymentStatus === 'pending' ? 2500 : false),
    refetchIntervalInBackground: true,
  });

  const order = q.data;
  const paid = order?.paymentStatus === 'paid' || order?.paymentStatus === 'partially_refunded';
  const failed = order && (order.paymentStatus === 'failed' || order.fulfillmentStatus === 'cancelled');

  useEffect(() => {
    if (paid) {
      useCart.getState().clear();
      useCheckout.getState().reset();
    }
  }, [paid]);

  if (!sessionId) {
    return (
      <div className="container-x py-10">
        <EmptyState
          icon={<AlertIcon className="h-8 w-8" />}
          title="No order to show"
          message="This payment confirmation link is incomplete. Your orders are safe — check My orders for the latest status."
          action={
            <Link to="/shop" className="btn-primary">
              Continue shopping
            </Link>
          }
        />
      </div>
    );
  }

  if (q.isLoading) {
    return (
      <>
        <Seo title="Confirming your order | ShopZone" description="Confirming your ShopZone payment." />
        <div className="container-x max-w-3xl py-10">
          <div className="rounded-3xl border border-line bg-surface p-6 sm:p-8">
            <Skeleton className="h-6 w-40" />
            <Skeleton className="mt-3 h-10 w-2/3" />
            <Skeleton className="mt-6 h-32 w-full" />
          </div>
        </div>
      </>
    );
  }

  if (q.isError || !order) {
    const notFound = (q.error as any)?.status === 404;
    return (
      <div className="container-x py-10">
        <ErrorState
          title={notFound ? "We couldn't find that order" : 'Could not confirm your order right now'}
          message={
            notFound
              ? 'If you completed a payment, our team will still process it. Check your orders page or contact support with your receipt.'
              : (q.error as Error)?.message || 'Please check your connection and refresh this page.'
          }
          onRetry={q.isError && !notFound ? () => void q.refetch() : undefined}
          homeLink={notFound}
        />
        {notFound && user && (
          <div className="flex justify-center">
            <Link to="/orders" className="btn-primary">
              View my orders
            </Link>
          </div>
        )}
      </div>
    );
  }

  return (
    <>
      <Seo title={`Order ${order.orderNumber} | ShopZone`} description="Your ShopZone order status." />
      <div className="container-x max-w-5xl py-8 sm:py-10">
        <div className="rounded-3xl border border-line bg-surface p-6 sm:p-8">
          <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
            <span
              className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-full ${
                paid ? 'bg-ok/12 text-ok' : failed ? 'bg-danger/10 text-danger' : 'bg-saffron/12 text-saffron'
              }`}
              aria-hidden="true"
            >
              {paid ? <CheckIcon className="h-7 w-7" /> : failed ? <AlertIcon className="h-7 w-7" /> : <Spinner className="h-6 w-6" />}
            </span>
            <div className="min-w-0" role="status" aria-live="polite">
              <p className="eyebrow mb-1">{paid ? 'Payment confirmed' : failed ? 'Payment not completed' : 'Confirming payment'}</p>
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
                {paid ? 'Thank you. Your order is in.' : failed ? 'We could not confirm this payment' : 'Confirming your payment…'}
              </h1>
              <p className="mt-1.5 text-sm text-muted">
                Order <span className="font-semibold text-ink">{order.orderNumber}</span> · {formatINR(order.total)}
                {order.expectedDeliveryDate && paid ? ` · Expected by ${formatDate(order.expectedDeliveryDate)}` : ''}
              </p>
            </div>
          </div>

          {!paid && !failed && (
            <div className="mt-5 flex items-start gap-3 rounded-2xl border border-saffron/25 bg-saffron/[0.06] p-4 text-sm text-[#8f3d14]">
              <ClockIcon className="mt-0.5 h-5 w-5 shrink-0" />
              <p>
                Stripe has sent you back to ShopZone and we&apos;re waiting for the payment confirmation from Stripe&apos;s webhook. This usually takes a few
                seconds. You can safely leave this page — your order is updated automatically when payment confirms.
              </p>
            </div>
          )}
          {failed && (
            <div className="mt-5 flex items-start gap-3 rounded-2xl border border-danger/25 bg-danger/[0.05] p-4 text-sm text-danger">
              <AlertIcon className="mt-0.5 h-5 w-5 shrink-0" />
              <p>
                {order.fulfillmentStatus === 'cancelled'
                  ? order.cancelReason === 'Checkout expired'
                    ? 'The Stripe checkout session expired before payment was completed. No money was taken — you can place the order again.'
                    : 'This order was cancelled before payment was confirmed. If you were charged, Stripe will refund you automatically.'
                  : 'The payment did not go through. No order will be fulfilled. You can return to your cart and try again.'}
              </p>
            </div>
          )}
          {paid && (
            <div className="mt-5 flex flex-wrap items-center gap-2 text-sm">
              <span className="badge bg-ok/10 text-ok">{statusLabel[order.paymentStatus]}</span>
              <span className="text-muted">
                {paymentMethodLabel(order)} · {gatewayBadge(order)}
              </span>
            </div>
          )}
        </div>

        <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
            <h2 className="font-display text-base font-bold text-ink">Items in this order</h2>
            <div className="mt-4">
              <OrderItemsList items={order.items} />
            </div>
            <div className="mt-5 rounded-xl bg-raised/70 p-4 text-xs leading-relaxed text-muted">
              <p className="font-semibold text-ink">{order.shippingAddress.fullName}</p>
              <p>
                {[order.shippingAddress.line1, order.shippingAddress.line2, `${order.shippingAddress.city}, ${order.shippingAddress.state} ${order.shippingAddress.postalCode}`]
                  .filter(Boolean)
                  .join(', ')}
              </p>
              <p>
                {order.email} · +91 {order.shippingAddress.phone}
              </p>
            </div>
          </div>

          <aside className="space-y-4">
            <AmountSummary
              title="Order summary"
              subtotal={order.subtotal}
              discount={order.discount}
              shipping={order.shipping}
              total={order.total}
              gstBreakdown={order.gstBreakdown}
              couponCode={order.couponCode}
              shippingMethod={order.shippingMethod}
            />
            <div className="flex flex-wrap gap-2.5">
              {user && <Link to={`/orders/${order._id}`} className="btn-primary btn-sm flex-1">View order</Link>}
              <Link to="/shop" className="btn-outline btn-sm flex-1">
                Keep shopping
              </Link>
            </div>
            {!user && (
              <p className="rounded-2xl border border-dashed border-line bg-surface px-4 py-3 text-center text-[11px] leading-relaxed text-muted">
                <ShieldIcon className="mx-auto mb-1 h-4 w-4 text-maroon" />
                You checked out as a guest. Keep your order number for support queries.
              </p>
            )}
          </aside>
        </div>
      </div>
    </>
  );
}
