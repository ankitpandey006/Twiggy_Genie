import { AlertTriangle, ShoppingCart } from 'lucide-react'

export default function CartPanel({ cart, user }) {
  const items = cart?.items || []
  const total = cart?.total_amount || 0
  const budget = user?.default_budget
  const highValue = total > 2000
  const overBudget = budget !== null && budget !== undefined && total > budget

  return (
    <section className="border-b border-slate-800 p-5">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ShoppingCart className="h-4 w-4 text-emerald-400" aria-hidden="true" />
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-300">Live cart</h2>
        </div>
        <span className="rounded-full bg-slate-800 px-2 py-0.5 text-xs text-slate-400">
          {cart?.item_count || 0} items
        </span>
      </div>

      {cart?.restaurant && (
        <p className="mb-3 truncate text-xs text-slate-400">
          From <span className="font-medium text-slate-200">{cart.restaurant.name}</span>
        </p>
      )}

      {items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-800 p-4 text-center text-sm text-slate-500">
          Your cart is empty. Ask the Genie to add a dish.
        </p>
      ) : (
        <div className="space-y-3">
          <ul className="space-y-2">
            {items.map((item) => (
              <li
                key={item.dish_id}
                className="flex items-start justify-between gap-3 rounded-xl bg-slate-900 px-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-100">{item.name}</p>
                  <p className="text-xs text-slate-400">
                    {item.quantity} × ₹{item.unit_price}
                    {item.notes ? ` · ${item.notes}` : ''}
                  </p>
                </div>
                <span className="shrink-0 text-sm font-medium tabular-nums text-slate-200">
                  ₹{item.line_total}
                </span>
              </li>
            ))}
          </ul>

          <div className="flex items-center justify-between rounded-xl bg-slate-900 px-3 py-2.5">
            <span className="text-sm text-slate-400">Total</span>
            <span className="text-lg font-semibold tabular-nums text-emerald-400">₹{total}</span>
          </div>

          {highValue && (
            <div className="flex gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p>
                High-value order above ₹2,000. The Genie will ask for a second confirmation before
                placing it.
              </p>
            </div>
          )}

          {overBudget && (
            <div className="flex gap-2 rounded-xl border border-orange-500/30 bg-orange-500/10 p-3 text-xs text-orange-200">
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
