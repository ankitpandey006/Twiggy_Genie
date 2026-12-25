import { useEffect, useState } from 'react'
import { CheckCircle2, Clock, Package, XCircle } from 'lucide-react'
import { cancelOrder, streamOrder } from '../api'

const STEPS = ['PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED']
const CANCELLABLE = new Set(['PLACED', 'ACCEPTED'])

function formatStatus(status) {
  return status ? status.replaceAll('_', ' ').toLowerCase() : ''
}

export default function OrderTracker({ order, token, onOrderChange }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!order?.id) return undefined
    const controller = new AbortController()
    streamOrder({
      token,
      orderId: order.id,
      signal: controller.signal,
      onOrder(data) {
        onOrderChange((current) =>
          current && current.id === data.order_id ? { ...current, ...data } : current,
        )
      },
    }).catch(() => {
      // Stream closes when the order finishes or the tab navigates away.
    })
    return () => controller.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order?.id, token])

  async function handleCancel() {
    setBusy(true)
    setError('')
    try {
      const data = await cancelOrder(token, order.id)
      onOrderChange(data.order)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  if (!order) {
    return (
      <section className="p-5">
        <div className="mb-4 flex items-center gap-2">
          <Package className="h-4 w-4 text-emerald-400" aria-hidden="true" />
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-300">
            Order tracker
          </h2>
        </div>
        <p className="rounded-xl border border-dashed border-slate-800 p-4 text-center text-sm text-slate-500">
          No active order yet. Confirm a preview in the chat to place one.
        </p>
      </section>
    )
  }

  const cancelled = order.status === 'CANCELLED'
  const currentIndex = STEPS.indexOf(order.status)

  return (
    <section className="p-5">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Package className="h-4 w-4 text-emerald-400" aria-hidden="true" />
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-300">
            Order tracker
          </h2>
        </div>
        <span className="text-xs text-slate-400">#{order.id}</span>
      </div>

      <div className="rounded-2xl bg-slate-900 p-4">
        <div className="mb-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-slate-100">
              {order.restaurant_name || 'Restaurant'}
            </p>
            <p className="text-xs text-slate-400">
              {order.items_snapshot?.length || 0} dishes · ₹{order.total_amount}
            </p>
          </div>
          <span
            className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${
              cancelled
                ? 'bg-red-500/15 text-red-300'
                : order.status === 'DELIVERED'
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'bg-sky-500/15 text-sky-300'
            }`}
          >
            {formatStatus(order.status)}
          </span>
        </div>

        {order.eta_minutes !== null && order.eta_minutes !== undefined && !cancelled && (
          <p className="mb-4 flex items-center gap-1.5 text-xs text-slate-400">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            ETA {order.eta_minutes} minutes
          </p>
        )}

        {cancelled ? (
          <p className="flex items-center gap-2 rounded-xl bg-red-500/10 p-3 text-xs text-red-300">
            <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            This order was cancelled.
          </p>
        ) : (
          <ol className="space-y-2.5">
            {STEPS.map((step, index) => {
              const reached = currentIndex >= index
              return (
                <li key={step} className="flex items-center gap-2.5 text-xs">
                  {reached ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                  ) : (
                    <span className="h-4 w-4 shrink-0 rounded-full border border-slate-700" />
                  )}
                  <span
                    className={
                      index === currentIndex ? 'font-medium text-slate-100' : 'text-slate-500'
                    }
                  >
                    {formatStatus(step)}
                  </span>
                </li>
              )
            })}
          </ol>
        )}

        {CANCELLABLE.has(order.status) && (
          <button
            type="button"
            onClick={handleCancel}
            disabled={busy}
            className="mt-4 w-full rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-300 transition hover:bg-red-500/20 disabled:opacity-50"
          >
            {busy ? 'Cancelling...' : 'Cancel order'}
          </button>
        )}

        {error && <p className="mt-2 text-xs text-red-300">{error}</p>}
      </div>
    </section>
  )
}
