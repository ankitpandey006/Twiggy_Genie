import { AlertTriangle, ShoppingCart } from 'lucide-react'

export default function CartPanel({ cart, user }) {
  const items = cart?.items || []
  const total = cart?.total_amount || 0
  const budget = user?.default_budget
  const highValue = total > 2000
  const overBudget = budget !== null && budget !== undefined && total > budget

  return (
    <section className="p-5">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-orange-100 text-orange-600">
            <ShoppingCart className="h-4 w-4" aria-hidden="true" />
          </span>
          <h2 className="text-sm font-bold uppercase tracking-wide text-zinc-700">Live cart</h2>
        </div>
        <span className="rounded-full border border-zinc-200 bg-white px-2.5 py-0.5 text-xs font-medium text-zinc-500">
          {cart?.item_count || 0} items
        </span>
      </div>

      {cart?.restaurant && (
        <p className="mb-3 truncate text-xs text-zinc-500">
          From <span className="font-semibold text-zinc-800">{cart.restaurant.name}</span>
        </p>
      )}

      {items.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-zinc-300 bg-white p-5 text-center text-sm text-zinc-400">
          Your cart is empty. Ask the Genie to add a dish.
        </p>
      ) : (
        <div className="space-y-3">
          <ul className="space-y-2">
            {items.map((item) => (
              <li
                key={item.dish_id}
                className="flex items-start justify-between gap-3 rounded-2xl border border-zinc-200 bg-white px-3 py-2.5 shadow-sm"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-zinc-900">{item.name}</p>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    <span className="mr-1 inline-flex items-center rounded-md bg-zinc-100 px-1.5 py-0.5 font-semibold tabular-nums text-zinc-700">
                      {item.quantity}×
                    </span>
                    ₹{item.unit_price}
                    {item.notes ? ` · ${item.notes}` : ''}
                  </p>
                </div>
                <span className="shrink-0 text-sm font-semibold tabular-nums text-zinc-900">
                  ₹{item.line_total}
                </span>
              </li>
            ))}
          </ul>

          <div className="flex items-center justify-between rounded-2xl bg-zinc-900 px-4 py-3 text-white">
            <span className="text-xs font-medium uppercase tracking-wide text-zinc-400">Total</span>
            <span className="text-lg font-bold tabular-nums text-orange-400">₹{total}</span>
          </div>

          {highValue && (
            <div className="flex gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p>
                High-value order above ₹2,000. The Genie will ask for a second confirmation before
                placing it.
              </p>
            </div>
          )}

          {overBudget && (
            <div className="flex gap-2 rounded-2xl border border-orange-200 bg-orange-50 p-3 text-xs leading-relaxed text-orange-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p>
                This is above your default budget of ₹{budget}. Ask the Genie to adjust the cart if
                needed.
              </p>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
