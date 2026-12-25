import { useState } from 'react'
import { ChevronRight, Sparkles, Utensils } from 'lucide-react'
import { demoLogin, login, signup } from '../api'

const DIETS = [
  { value: 'veg', label: 'Vegetarian' },
  { value: 'jain', label: 'Jain' },
  { value: 'eggetarian', label: 'Eggetarian' },
  { value: 'nonveg', label: 'Non-vegetarian' },
]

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
    <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-3xl bg-white shadow-xl shadow-slate-300/50 md:grid-cols-2">
        <div className="flex flex-col justify-between gap-8 bg-slate-950 p-8 text-slate-100">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500 text-slate-950">
              <Utensils className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="text-xl font-semibold">Twiggy Genie</span>
          </div>
          <div className="space-y-4">
            <h1 className="text-3xl font-semibold leading-tight">
              Food ordering that respects your diet.
            </h1>
            <p className="text-sm leading-relaxed text-slate-400">
              Search restaurants, edit your cart, preview the bill, and place orders through a
              streaming Genie chat. Diet and allergen guardrails run on every order.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDemo}
            disabled={busy}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm font-medium text-emerald-300 transition hover:bg-emerald-500/20 disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            Try Demo Eval User
          </button>
        </div>

        <div className="p-8">
          <div className="mb-6 grid grid-cols-2 rounded-xl bg-slate-100 p-1 text-sm font-medium">
            {['login', 'signup'].map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => {
                  setMode(item)
                  setError('')
                }}
                className={`rounded-lg px-3 py-2 capitalize transition ${
                  mode === item ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
                }`}
              >
                {item === 'login' ? 'Login' : 'Sign up'}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">Email</span>
              <input
                type="email"
                required
                value={form.email}
                onChange={(event) => update('email', event.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none focus:border-emerald-500 focus:bg-white"
                placeholder="you@example.com"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">Password</span>
              <input
                type="password"
                required
                minLength={6}
                value={form.password}
                onChange={(event) => update('password', event.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none focus:border-emerald-500 focus:bg-white"
                placeholder="At least 6 characters"
              />
            </label>

            {mode === 'signup' && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block text-sm">
                    <span className="mb-1 block font-medium text-slate-700">Diet</span>
                    <select
                      value={form.diet}
                      onChange={(event) => update('diet', event.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none focus:border-emerald-500 focus:bg-white"
                    >
                      {DIETS.map((diet) => (
                        <option key={diet.value} value={diet.value}>
                          {diet.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-sm">
                    <span className="mb-1 block font-medium text-slate-700">City</span>
                    <input
                      value={form.city}
                      onChange={(event) => update('city', event.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none focus:border-emerald-500 focus:bg-white"
                      placeholder="Bengaluru"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block text-sm">
                    <span className="mb-1 block font-medium text-slate-700">Allergens</span>
                    <input
                      value={form.allergens}
                      onChange={(event) => update('allergens', event.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none focus:border-emerald-500 focus:bg-white"
                      placeholder="peanut, dairy"
                    />
                  </label>
                  <label className="block text-sm">
                    <span className="mb-1 block font-medium text-slate-700">Default budget (₹)</span>
                    <input
                      type="number"
                      min="0"
                      value={form.defaultBudget}
                      onChange={(event) => update('defaultBudget', event.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none focus:border-emerald-500 focus:bg-white"
                      placeholder="500"
                    />
                  </label>
                </div>
                <label className="block text-sm">
                  <span className="mb-1 block font-medium text-slate-700">Delivery address</span>
                  <input
                    value={form.address}
                    onChange={(event) => update('address', event.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none focus:border-emerald-500 focus:bg-white"
                    placeholder="12 MG Road, Bengaluru"
                  />
                </label>
              </>
            )}

            {error && (
              <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-600" role="alert">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-medium text-white transition hover:bg-slate-800 disabled:opacity-50"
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
