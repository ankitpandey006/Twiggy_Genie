import { useCallback, useEffect, useState } from 'react'
import { Leaf, LogOut, MapPin, ShieldAlert, Utensils } from 'lucide-react'
import { fetchCart, fetchMe, fetchOrders } from './api'
import AuthScreen from './components/AuthScreen'
import CartPanel from './components/CartPanel'
import ChatPanel from './components/ChatPanel'
import OrderTracker from './components/OrderTracker'

const TOKEN_KEY = 'twiggy_token'
const EMPTY_CART = { items: [], item_count: 0, total_amount: 0, restaurant: null }

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) || '')
  const [user, setUser] = useState(null)
  const [booting, setBooting] = useState(Boolean(token))
  const [cart, setCart] = useState(EMPTY_CART)
  const [order, setOrder] = useState(null)

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY)
    setToken('')
    setUser(null)
    setCart(EMPTY_CART)
    setOrder(null)
  }, [])

  useEffect(() => {
    if (!token || user) return
    let active = true
    fetchMe(token)
      .then((profile) => {
        if (active) setUser(profile)
      })
      .catch(() => {
        if (active) logout()
      })
      .finally(() => {
        if (active) setBooting(false)
      })
    return () => {
      active = false
    }
  }, [token, user, logout])

  useEffect(() => {
    if (!token || !user) return
    let active = true
    fetchCart(token)
      .then((data) => {
        if (active) setCart(data)
      })
      .catch(() => {})
    fetchOrders(token)
      .then((data) => {
        if (active && data.orders?.length) setOrder(data.orders[0])
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [token, user])

  function handleAuth(nextToken, nextUser) {
    localStorage.setItem(TOKEN_KEY, nextToken)
    setToken(nextToken)
    setUser(nextUser)
    setBooting(false)
  }

  function handleOrderChange(update) {
    setOrder((current) => (typeof update === 'function' ? update(current) : update))
  }

  if (booting) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-zinc-50 text-sm text-zinc-500">
        <span className="flex h-11 w-11 animate-pulse items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 to-amber-500 text-white">
          <Utensils className="h-5 w-5" aria-hidden="true" />
        </span>
        Loading Twiggy Genie...
      </div>
    )
  }

  if (!token || !user) {
    return <AuthScreen onAuth={handleAuth} />
  }

  const allergens = user.allergens || []

  return (
    <div className="flex min-h-screen flex-col bg-zinc-50 lg:h-screen lg:flex-row">
      <main className="flex min-h-screen min-w-0 flex-1 flex-col lg:h-screen lg:min-h-0">
        <header className="z-20 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-zinc-200 bg-white/90 px-4 py-3 backdrop-blur sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-sm shadow-orange-200">
              <Utensils className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-base font-bold tracking-tight text-zinc-900">
                  Twiggy Genie
                </h1>
                {user.is_eval_user && (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-700">
                    Demo
                  </span>
                )}
              </div>
              <p className="truncate text-xs text-zinc-500">{user.email}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {user.diet && (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
                <Leaf className="h-3 w-3" aria-hidden="true" />
                {user.diet}
              </span>
            )}
            {user.city && (
              <span className="inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-600">
                <MapPin className="h-3 w-3" aria-hidden="true" />
                {user.city}
              </span>
            )}
            {allergens.map((allergen) => (
              <span
                key={allergen}
                className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700"
              >
                <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                No {allergen}
              </span>
            ))}
            <button
              type="button"
              onClick={logout}
              className="ml-1 inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-600 transition hover:border-zinc-300 hover:bg-zinc-50 hover:text-zinc-900 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-orange-100"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              Log out
            </button>
          </div>
        </header>

        <ChatPanel
          token={token}
          order={order}
          onCartUpdated={setCart}
          onOrderPlaced={setOrder}
          onOrderUpdated={setOrder}
        />
      </main>

      <aside className="w-full shrink-0 border-t border-zinc-200 bg-zinc-50 lg:h-screen lg:w-[400px] lg:overflow-y-auto lg:border-l lg:border-t-0">
        <CartPanel cart={cart} user={user} />
        <OrderTracker order={order} token={token} onOrderChange={handleOrderChange} />
      </aside>
    </div>
  )
}
