import { useCallback, useEffect, useState } from 'react'
import { LogOut, Utensils } from 'lucide-react'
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
      <div className="flex min-h-screen items-center justify-center bg-slate-100 text-sm text-slate-500">
        Loading Twiggy Genie...
      </div>
    )
  }

  if (!token || !user) {
    return <AuthScreen onAuth={handleAuth} />
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-100 lg:h-screen lg:flex-row">
      <main className="flex min-h-screen min-w-0 flex-1 flex-col lg:h-screen lg:min-h-0">
        <header className="flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:px-8">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <Utensils className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-base font-semibold leading-tight text-slate-900">Twiggy Genie</h1>
              <p className="text-xs text-slate-500">
                {user.email}
                {user.diet ? ` · ${user.diet}` : ''}
                {user.city ? ` · ${user.city}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            Log out
          </button>
        </header>
        <ChatPanel
          token={token}
          order={order}
          onCartUpdated={setCart}
          onOrderPlaced={setOrder}
          onOrderUpdated={setOrder}
        />
      </main>

      <aside className="w-full shrink-0 bg-slate-950 text-slate-100 lg:h-screen lg:w-[380px] lg:overflow-y-auto">
        <CartPanel cart={cart} user={user} />
        <OrderTracker order={order} token={token} onOrderChange={handleOrderChange} />
      </aside>
    </div>
  )
}
