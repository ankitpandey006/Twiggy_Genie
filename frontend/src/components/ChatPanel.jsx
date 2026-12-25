import { useEffect, useRef, useState } from 'react'
import { Bot, Send, Square, User } from 'lucide-react'
import { streamChat } from '../api'
import ToolTrace from './ToolTrace'

const SUGGESTIONS = [
  'Show me veg restaurants in Bengaluru under ₹400',
  'What is in my cart?',
  'Track my latest order',
]

const ORDER_STATUS_MESSAGES = {
  ACCEPTED: 'accepted your order',
  PREPARING: 'started preparing your order',
  OUT_FOR_DELIVERY: 'is out for delivery',
  DELIVERED: 'delivered your order',
  CANCELLED: 'cancelled your order',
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
    if (node) node.scrollTop = node.scrollHeight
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

  return (
    <section className="flex min-h-0 flex-1 flex-col">
      <div ref={scrollRef} className="flex-1 space-y-5 overflow-y-auto px-4 py-6 sm:px-8">
        {messages.length === 0 && (
          <div className="mx-auto flex max-w-xl flex-col items-center gap-4 py-10 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
              <Bot className="h-7 w-7" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-xl font-semibold text-slate-900">Ask the Genie for food</h2>
              <p className="mt-1 text-sm text-slate-500">
                Search menus, edit your cart, preview the bill, and place orders.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              {SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => send(suggestion)}
                  className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:border-emerald-300 hover:text-emerald-700"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((message) =>
          message.kind === 'status' ? (
            <div key={message.id} className="flex justify-center">
              <span className="rounded-full bg-slate-200 px-3 py-1 text-xs font-medium text-slate-600">
                {message.content}
              </span>
            </div>
          ) : (
          <div
            key={message.id}
            className={`flex gap-3 ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            {message.role === 'assistant' && (
              <span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <Bot className="h-4 w-4" aria-hidden="true" />
              </span>
            )}
            <div className={`min-w-0 max-w-2xl space-y-2 ${message.role === 'user' ? 'items-end' : ''}`}>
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
                    message.role === 'user'
                      ? 'rounded-br-md bg-slate-900 text-white'
                      : 'rounded-bl-md border border-slate-200 bg-white text-slate-800 shadow-sm'
                  }`}
                >
                  {message.content}
                </div>
              )}
              {message.role === 'assistant' && !message.content && sending && (
                <div className="flex items-center gap-1.5 px-1 py-2 text-slate-400">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-slate-400" />
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-slate-400 [animation-delay:150ms]" />
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-slate-400 [animation-delay:300ms]" />
                </div>
              )}
            </div>
            {message.role === 'user' && (
              <span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-200 text-slate-600">
                <User className="h-4 w-4" aria-hidden="true" />
              </span>
            )}
          </div>
          ),
        )}
      </div>

      <div className="border-t border-slate-200 bg-white px-4 py-4 sm:px-8">
        {error && (
          <p className="mb-2 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-600" role="alert">
            {error}
          </p>
        )}
        <form onSubmit={handleSubmit} className="flex items-end gap-2">
          <textarea
            rows={1}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={handleKeyDown}
            disabled={sending}
            placeholder="Ask for a dish, a restaurant, or a cart change..."
            className="max-h-32 min-h-[46px] flex-1 resize-none rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:bg-white disabled:opacity-60"
          />
          {sending ? (
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              className="inline-flex h-[46px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
            >
              <Square className="h-4 w-4" aria-hidden="true" />
              Stop
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              className="inline-flex h-[46px] items-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-medium text-white transition hover:bg-emerald-700 disabled:opacity-50"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              Send
            </button>
          )}
        </form>
      </div>
    </section>
  )
}
