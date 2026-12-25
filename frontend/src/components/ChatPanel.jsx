import { useEffect, useRef, useState } from 'react'
import { Bot, Send, Square, User } from 'lucide-react'
import { streamChat } from '../api'
import ToolTrace from './ToolTrace'

const SUGGESTIONS = [
  {
    label: 'Veg dinner under ₹400',
    prompt: 'Show me veg restaurants in Bengaluru under ₹400',
  },
  {
    label: 'Spicy chicken biryani',
    prompt: 'Find a spicy chicken biryani and add one to my cart',
  },
  {
    label: 'What is in my cart?',
    prompt: 'What is in my cart?',
  },
  {
    label: 'Track my latest order',
    prompt: 'Track my latest order',
  },
]

const ORDER_STATUS_MESSAGES = {
  ACCEPTED: 'accepted your order',
  PREPARING: 'started preparing your order',
  OUT_FOR_DELIVERY: 'is out for delivery',
  DELIVERED: 'delivered your order',
  CANCELLED: 'cancelled your order',
}

const STATUS_STYLES = {
  ACCEPTED: 'border-sky-200 bg-sky-50 text-sky-700',
  PREPARING: 'border-amber-200 bg-amber-50 text-amber-700',
  OUT_FOR_DELIVERY: 'border-orange-200 bg-orange-50 text-orange-700',
  DELIVERED: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  CANCELLED: 'border-red-200 bg-red-50 text-red-700',
}

export default function ChatPanel({ token, order, onCartUpdated, onOrderPlaced, onOrderUpdated }) {
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const scrollRef = useRef(null)
  const abortRef = useRef(null)
  const seenOrderStatuses = useRef(new Set())

  useEffect(() => {
    const node = scrollRef.current
    if (node) node.scrollTo({ top: node.scrollHeight, behavior: 'smooth' })
  }, [messages, sending])

  useEffect(() => {
    const orderId = order?.id
    const status = order?.status
    const label = ORDER_STATUS_MESSAGES[status]
    if (!orderId || !label) return
    const key = `${orderId}:${status}`
    if (seenOrderStatuses.current.has(key)) return
    seenOrderStatuses.current.add(key)
    setMessages((current) => [
      ...current,
      {
        id: `status-${key}`,
        role: 'assistant',
        kind: 'status',
        status,
        content: `Order #${orderId} ${label}.`,
        traces: [],
      },
    ])
  }, [order?.id, order?.status])

  function updateAssistant(id, updater) {
    setMessages((current) =>
      current.map((message) => (message.id === id ? updater(message) : message)),
    )
  }

  async function send(text) {
    const trimmed = text.trim()
    if (!trimmed || sending) return
    setError('')
    const history = messages
      .filter((message) => message.kind !== 'status' && message.content.trim())
      .slice(-20)
      .map((message) => ({ role: message.role, content: message.content.trim() }))
    const assistantId = `${Date.now()}-assistant`
    setMessages((current) => [
      ...current,
      { id: `${Date.now()}-user`, role: 'user', content: trimmed, traces: [] },
      { id: assistantId, role: 'assistant', content: '', traces: [] },
    ])
    setInput('')
    setSending(true)
    const controller = new AbortController()
    abortRef.current = controller

    try {
      await streamChat({
        token,
        message: trimmed,
        history,
        signal: controller.signal,
        onEvent(event) {
          if (event.type === 'text_delta') {
            updateAssistant(assistantId, (message) => ({
              ...message,
              content: message.content + event.delta,
            }))
          } else if (event.type === 'tool_call') {
            updateAssistant(assistantId, (message) => ({
              ...message,
              traces: [
                ...message.traces,
                { id: event.id, name: event.name, args: event.args, status: 'running' },
              ],
            }))
          } else if (event.type === 'tool_result') {
            updateAssistant(assistantId, (message) => {
              const exists = message.traces.some((trace) => trace.id === event.id)
              const traces = exists
                ? message.traces.map((trace) =>
                    trace.id === event.id
                      ? {
                          ...trace,
                          status: 'done',
                          ok: event.ok,
                          summary: event.summary,
                          latency_ms: event.latency_ms,
                        }
                      : trace,
                  )
                : [
                    ...message.traces,
                    {
                      id: event.id,
                      name: event.name,
                      args: {},
                      status: 'done',
                      ok: event.ok,
                      summary: event.summary,
                      latency_ms: event.latency_ms,
                    },
                  ]
              return { ...message, traces }
            })
          } else if (event.type === 'cart_updated') {
            onCartUpdated(event.cart)
          } else if (event.type === 'order_placed') {
            onOrderPlaced(event.order)
          } else if (event.type === 'order_updated') {
            onOrderUpdated(event.order)
          } else if (event.type === 'error') {
            setError(event.message)
          }
        },
      })
      updateAssistant(assistantId, (message) =>
        message.content || message.traces.length > 0
          ? message
          : { ...message, content: 'Done.' },
      )
    } catch (err) {
      if (err.name !== 'AbortError') {
        setError(err.message || 'Could not reach the Genie.')
      }
    } finally {
      abortRef.current = null
      setSending(false)
    }
  }

  function handleSubmit(event) {
    event.preventDefault()
    send(input)
  }

  function handleKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      send(input)
    }
  }

  const lastMessageId = messages[messages.length - 1]?.id

  return (
    <section className="flex min-h-0 flex-1 flex-col bg-zinc-50">
      <div ref={scrollRef} className="flex-1 space-y-5 overflow-y-auto px-4 py-6 sm:px-6">
        {messages.length === 0 && (
          <div className="mx-auto flex max-w-xl flex-col items-center gap-5 py-10 text-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-lg shadow-orange-200">
              <Bot className="h-8 w-8" aria-hidden="true" />
            </span>
            <div className="space-y-1.5">
              <h2 className="text-2xl font-bold tracking-tight text-zinc-900">
                What are you craving?
              </h2>
              <p className="mx-auto max-w-md text-sm leading-relaxed text-zinc-500">
                Ask the Genie to find dishes, edit your cart, preview the bill, or place an order.
                Diet and allergen checks run automatically.
              </p>
            </div>
            <div className="grid w-full max-w-lg grid-cols-1 gap-2 sm:grid-cols-2">
              {SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion.prompt}
                  type="button"
                  onClick={() => send(suggestion.prompt)}
                  className="group rounded-2xl border border-zinc-200 bg-white px-4 py-3 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-orange-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-orange-100"
                >
                  <span className="block text-sm font-semibold text-zinc-800 group-hover:text-orange-700">
                    {suggestion.label}
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-zinc-400">
                    {suggestion.prompt}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((message) => {
          if (message.kind === 'status') {
            return (
              <div key={message.id} className="flex justify-center">
                <span
                  className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium ${
                    STATUS_STYLES[message.status] || 'border-zinc-200 bg-zinc-100 text-zinc-600'
                  }`}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
                  {message.content}
                </span>
              </div>
            )
          }

          const isStreaming = sending && message.id === lastMessageId
          const isUser = message.role === 'user'

          return (
            <div key={message.id} className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}>
              {!isUser && (
                <span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-sm shadow-orange-200">
                  <Bot className="h-4 w-4" aria-hidden="true" />
                </span>
              )}
              <div className={`min-w-0 max-w-2xl space-y-2 ${isUser ? 'items-end' : ''}`}>
                {message.traces.length > 0 && (
                  <div className="space-y-1.5">
                    {message.traces.map((trace) => (
                      <ToolTrace key={trace.id} trace={trace} />
                    ))}
                  </div>
                )}
                {message.content && (
                  <div
                    className={`whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                      isUser
                        ? 'rounded-br-md bg-zinc-900 text-white'
                        : 'rounded-bl-md border border-zinc-200 bg-white text-zinc-800 shadow-sm'
                    }`}
                  >
                    {message.content}
                    {isStreaming && !isUser && (
                      <span className="ml-0.5 inline-block h-4 w-0.5 animate-pulse rounded-sm bg-orange-500 align-middle" />
                    )}
                  </div>
                )}
                {!isUser && !message.content && isStreaming && (
                  <div className="inline-flex items-center gap-1.5 rounded-2xl rounded-bl-md border border-zinc-200 bg-white px-4 py-3 shadow-sm">
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-orange-400" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-orange-400 [animation-delay:120ms]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-orange-400 [animation-delay:240ms]" />
                  </div>
                )}
              </div>
              {isUser && (
                <span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-zinc-200 text-zinc-600">
                  <User className="h-4 w-4" aria-hidden="true" />
                </span>
              )}
            </div>
          )
        })}
      </div>

      <div className="border-t border-zinc-200 bg-white/90 px-4 py-4 backdrop-blur sm:px-6">
        {error && (
          <p
            className="mx-auto mb-2 max-w-3xl rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
            role="alert"
          >
            {error}
          </p>
        )}
        <form onSubmit={handleSubmit} className="mx-auto flex w-full max-w-3xl items-end gap-2">
          <textarea
            rows={1}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={handleKeyDown}
            disabled={sending}
            placeholder="Ask for a dish, a restaurant, or a cart change..."
            className="max-h-36 min-h-[48px] flex-1 resize-none rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-sm text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-orange-400 focus:bg-white focus:ring-4 focus:ring-orange-100 disabled:cursor-not-allowed disabled:opacity-60"
          />
          {sending ? (
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              className="inline-flex h-12 items-center gap-2 rounded-2xl border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-600 transition hover:border-zinc-300 hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-orange-100"
            >
              <Square className="h-4 w-4" aria-hidden="true" />
              Stop
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              className="inline-flex h-12 items-center gap-2 rounded-2xl bg-orange-600 px-5 text-sm font-semibold text-white shadow-sm shadow-orange-200 transition hover:bg-orange-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-orange-200 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              Send
            </button>
          )}
        </form>
        <p className="mx-auto mt-2 max-w-3xl text-center text-[11px] text-zinc-400">
          Enter to send · Shift + Enter for a new line
        </p>
      </div>
    </section>
  )
}
