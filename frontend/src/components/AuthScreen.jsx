import { useState } from 'react'
import { ChevronRight, Sparkles, Utensils } from 'lucide-react'
import { demoLogin, login, signup } from '../api'

const DIETS = [
  { value: 'veg', label: 'Vegetarian' },
  { value: 'jain', label: 'Jain' },
  { value: 'eggetarian', label: 'Eggetarian' },
  { value: 'nonveg', label: 'Non-vegetarian' },
]

const INPUT_CLASS =
  'w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-orange-400 focus:bg-white focus:ring-4 focus:ring-orange-100'

export default function AuthScreen({ onAuth }) {
  const [mode, setMode] = useState('login')
  const [form, setForm] = useState({
    email: '',
    password: '',
    city: '',
    diet: 'veg',
    allergens: '',
    defaultBudget: '',
    address: '',
  })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }))
  }

  async function run(action) {
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  function handleSubmit(event) {
    event.preventDefault()
    run(async () => {
      if (mode === 'login') {
        const data = await login(form.email, form.password)
        onAuth(data.token, data.user)
        return
      }
      const allergens = form.allergens
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean)
      const data = await signup({
        email: form.email,
        password: form.password,
        city: form.city || null,
        address: form.address || null,
        diet: form.diet || null,
        allergens,
        default_budget: form.defaultBudget ? Number(form.defaultBudget) : null,
      })
      onAuth(data.token, data.user)
    })
  }

  function handleDemo() {
    run(async () => {
      const data = await demoLogin()
      onAuth(data.token, data.user)
    })
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-orange-50 via-zinc-50 to-amber-100 p-4 sm:p-6">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-3xl border border-white/70 bg-white shadow-2xl shadow-orange-200/50 md:grid-cols-[1fr_1.1fr]">
        <div className="relative flex flex-col justify-between gap-8 overflow-hidden bg-zinc-950 p-8 text-zinc-100">
          <div
            className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-orange-500/25 blur-3xl"
            aria-hidden="true"
          />
          <div className="relative flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-lg shadow-orange-900/40">
              <Utensils className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="text-xl font-bold tracking-tight">Twiggy Genie</span>
          </div>
          <div className="relative space-y-4">
            <h1 className="text-3xl font-bold leading-tight tracking-tight">
              Food ordering that respects your diet.
            </h1>
            <p className="text-sm leading-relaxed text-zinc-400">
              Search restaurants, edit your cart, preview the bill, and place orders through a
              streaming Genie chat. Diet and allergen guardrails run on every order.
            </p>
            <ul className="space-y-2 pt-2 text-xs text-zinc-400">
              <li className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-orange-400" aria-hidden="true" />
                Diet and allergen checks on every order
              </li>
              <li className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-orange-400" aria-hidden="true" />
                Live cart and order tracking
              </li>
              <li className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-orange-400" aria-hidden="true" />
                Inspect every tool call the Genie makes
              </li>
            </ul>
          </div>
          <button
            type="button"
            onClick={handleDemo}
            disabled={busy}
            className="relative inline-flex items-center justify-center gap-2 rounded-xl border border-orange-400/40 bg-orange-500/10 px-4 py-3 text-sm font-semibold text-orange-300 transition hover:border-orange-400/60 hover:bg-orange-500/20 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-orange-500/30 disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            Try Demo Eval User
          </button>
        </div>

        <div className="p-6 sm:p-8">
          <div className="mb-5">
            <h2 className="text-xl font-bold tracking-tight text-zinc-900">
              {mode === 'login' ? 'Welcome back' : 'Create your account'}
            </h2>
            <p className="mt-1 text-sm text-zinc-500">
              {mode === 'login'
                ? 'Log in to continue chatting with the Genie.'
                : 'Set your city, diet, allergens, and budget once.'}
            </p>
          </div>

          <div className="mb-6 grid grid-cols-2 gap-1 rounded-xl bg-zinc-100 p-1 text-sm font-semibold">
            {['login', 'signup'].map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => {
                  setMode(item)
                  setError('')
                }}
                className={`rounded-lg px-3 py-2 capitalize transition ${
                  mode === item
                    ? 'bg-white text-zinc-900 shadow-sm'
                    : 'text-zinc-500 hover:text-zinc-700'
                }`}
              >
                {item === 'login' ? 'Login' : 'Sign up'}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <label className="block text-sm">
              <span className="mb-1 block text-xs font-semibold text-zinc-700">Email</span>
              <input
                type="email"
                required
                value={form.email}
                onChange={(event) => update('email', event.target.value)}
                className={INPUT_CLASS}
                placeholder="you@example.com"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-xs font-semibold text-zinc-700">Password</span>
              <input
                type="password"
                required
                minLength={6}
                value={form.password}
                onChange={(event) => update('password', event.target.value)}
                className={INPUT_CLASS}
                placeholder="At least 6 characters"
              />
            </label>

            {mode === 'signup' && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block text-sm">
                    <span className="mb-1 block text-xs font-semibold text-zinc-700">Diet</span>
                    <select
                      value={form.diet}
                      onChange={(event) => update('diet', event.target.value)}
                      className={INPUT_CLASS}
                    >
                      {DIETS.map((diet) => (
                        <option key={diet.value} value={diet.value}>
                          {diet.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-sm">
                    <span className="mb-1 block text-xs font-semibold text-zinc-700">City</span>
                    <input
                      value={form.city}
                      onChange={(event) => update('city', event.target.value)}
                      className={INPUT_CLASS}
                      placeholder="Bengaluru"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block text-sm">
                    <span className="mb-1 block text-xs font-semibold text-zinc-700">
                      Allergens
                    </span>
                    <input
                      value={form.allergens}
                      onChange={(event) => update('allergens', event.target.value)}
                      className={INPUT_CLASS}
                      placeholder="peanut, dairy"
                    />
                  </label>
                  <label className="block text-sm">
                    <span className="mb-1 block text-xs font-semibold text-zinc-700">
                      Default budget (₹)
                    </span>
                    <input
                      type="number"
                      min="0"
                      value={form.defaultBudget}
                      onChange={(event) => update('defaultBudget', event.target.value)}
                      className={INPUT_CLASS}
                      placeholder="500"
                    />
                  </label>
                </div>
                <label className="block text-sm">
                  <span className="mb-1 block text-xs font-semibold text-zinc-700">
                    Delivery address
                  </span>
                  <input
                    value={form.address}
                    onChange={(event) => update('address', event.target.value)}
                    className={INPUT_CLASS}
                    placeholder="12 MG Road, Bengaluru"
                  />
                </label>
              </>
            )}

            {error && (
              <p
                className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
                role="alert"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-orange-600 px-4 py-3 text-sm font-semibold text-white shadow-sm shadow-orange-200 transition hover:bg-orange-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-orange-200 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy ? 'Please wait...' : mode === 'login' ? 'Login' : 'Create account'}
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
