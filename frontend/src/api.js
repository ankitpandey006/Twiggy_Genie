const API_BASE = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '')
const REQUEST_TIMEOUT_MS = 60000

function networkErrorMessage() {
  if (window.location.protocol === 'https:' && API_BASE.startsWith('http://')) {
    return 'Cannot reach the API server. This page uses HTTPS but VITE_API_URL uses HTTP. Use the HTTPS backend URL.'
  }
  return 'Cannot reach the API server. Check that the backend is running and that VITE_API_URL and CORS are correct.'
}

async function request(path, { token, body, method = 'GET' } = {}) {
  const headers = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  let response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    })
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw new Error('The request timed out. The server may be starting. Please try again.', {
        cause: error,
      })
    }
    throw new Error(networkErrorMessage(), { cause: error })
  } finally {
    clearTimeout(timeout)
  }
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    const message =
      typeof data.detail === 'string' ? data.detail : data.error?.message || 'Request failed'
    throw new Error(message)
  }
  return data
}

export function login(email, password) {
  return request('/api/auth/login', { method: 'POST', body: { email, password } })
}

export function signup(payload) {
  return request('/api/auth/signup', { method: 'POST', body: payload })
}

export async function demoLogin() {
  const { token } = await request('/api/eval/token', {
    method: 'POST',
    body: { diet: 'veg', allergens: [], city: 'Bengaluru', budget: 600 },
  })
  const user = await fetchMe(token)
  return { token, user }
}

export function fetchMe(token) {
  return request('/api/auth/me', { token })
}

export function fetchOrders(token) {
  return request('/api/orders', { token })
}

export function fetchCart(token) {
  return request('/api/orders/cart', { token })
}

export function cancelOrder(token, orderId) {
  return request(`/api/orders/${orderId}/cancel`, { token, method: 'POST' })
}

async function* parseSse(response) {
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    let boundary = buffer.indexOf('\n\n')
    while (boundary !== -1) {
      const block = buffer.slice(0, boundary)
      buffer = buffer.slice(boundary + 2)
      const data = block
        .split('\n')
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice(5).trim())
        .join('\n')
      if (data) {
        try {
          yield JSON.parse(data)
        } catch {
          // Skip malformed event data.
        }
      }
      boundary = buffer.indexOf('\n\n')
    }
  }
}

export async function streamChat({ token, message, history, signal, onEvent }) {
  const response = await fetch(`${API_BASE}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ message, history }),
    signal,
  })
  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    throw new Error(typeof data.detail === 'string' ? data.detail : 'Chat request failed')
  }
  for await (const event of parseSse(response)) {
    onEvent(event)
  }
}

export async function streamOrder({ token, orderId, signal, onOrder }) {
  const response = await fetch(`${API_BASE}/api/orders/${orderId}/stream`, {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  })
  if (!response.ok) return
  for await (const event of parseSse(response)) {
    onOrder(event)
  }
}
