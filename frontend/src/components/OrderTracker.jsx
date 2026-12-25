import { useEffect, useState } from 'react'
import { Clock, Package, XCircle } from 'lucide-react'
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
      <section className="border-t border-zinc-200 p-5">
        <div className="mb-4 flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-orange-100 text-orange-600">
            <Package className="h-4 w-4" aria-hidden="true" />
          </span>
          <h2 className="text-sm font-bold uppercase tracking-wide text-zinc-700">Order tracker</h2>
        </div>
        <p className="rounded-2xl border border-dashed border-zinc-300 bg-white p-5 text-center text-sm text-zinc-400">
          No active order yet. Confirm a preview in the chat to place one.
        </p>
      </section>
    )
  }

  const cancelled = order.status === 'CANCELLED'
  const currentIndex = STEPS.indexOf(order.status)

  return (
    <section className="border-t border-zinc-200 p-5">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-orange-100 text-orange-600">
            <Package className="h-4 w-4" aria-hidden="true" />
          </span>
          <h2 className="text-sm font-bold uppercase tracking-wide text-zinc-700">Order tracker</h2>
        </div>
        <span className="text-xs font-medium tabular-nums text-zinc-400">#{order.id}</span>
      </div>

      <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-zinc-900">
              {order.restaurant_name || 'Restaurant'}
            </p>
            <p className="mt-0.5 text-xs text-zinc-500">
              {order.items_snapshot?.length || 0} dishes · ₹{order.total_amount}
            </p>
          </div>
          <span
            className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
              cancelled
                ? 'border-red-200 bg-red-50 text-red-700'
                : order.status === 'DELIVERED'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-orange-200 bg-orange-50 text-orange-700'
            }`}
          >
            {formatStatus(order.status)}
          </span>
        </div>

        {order.eta_minutes !== null && order.eta_minutes !== undefined && !cancelled && (
          <p className="mb-4 flex items-center gap-1.5 text-xs text-zinc-500">
            <Clock className="h-3.5 w-3.5 text-orange-500" aria-hidden="true" />
            ETA {order.eta_minutes} minutes
          </p>
        )}

        {cancelled ? (
          <p className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
            <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            This order was cancelled.
          </p>
        ) : (
          <ol className="relative">
            {STEPS.map((step, index) => {
              const reached = currentIndex >= index
              const active = currentIndex === index
              const last = index === STEPS.length - 1
              return (
                <li key={step} className="relative flex gap-3 pb-4 last:pb-0">
                  {!last && (
                    <span
                      aria-hidden="true"
                      className={`absolute left-[9px] top-6 h-[calc(100%-1.25rem)] w-0.5 rounded ${
                        currentIndex > index ? 'bg-orange-400' : 'bg-zinc-200'
                      }`}
                    />
                  )}
                  <span
                    className={`relative z-10 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                      reached
                        ? 'border-orange-500 bg-orange-500'
                        : 'border-zinc-300 bg-white'
                    } ${active ? 'ring-4 ring-orange-100' : ''}`}
                  >
                    {reached && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                  </span>
                  <span
                    className={`flex flex-wrap items-center gap-2 text-xs leading-5 ${
                      active
                        ? 'font-semibold text-zinc-900'
                        : reached
                          ? 'text-zinc-600'
                          : 'text-zinc-400'
                    }`}
                  >
                    {formatStatus(step)}
                    {active && (
                      <span className="rounded-full bg-orange-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-orange-600">
                        {step === 'DELIVERED' ? 'Done' : 'In progress'}
                      </span>
                    )}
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
            className="mt-4 w-full rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 transition hover:border-red-300 hover:bg-red-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-red-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? 'Cancelling...' : 'Cancel order'}
          </button>
        )}

        {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
      </div>
    </section>
  )
}
