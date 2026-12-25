import { CheckCircle2, ChevronDown, Loader2, Wrench, XCircle } from 'lucide-react'

export default function ToolTrace({ trace }) {
  const running = trace.status === 'running'
  const ok = trace.ok !== false
  return (
    <details className="group overflow-hidden rounded-xl border border-zinc-200 bg-white text-xs shadow-sm transition hover:border-orange-200">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2">
        <ChevronDown
          className="h-3.5 w-3.5 shrink-0 text-zinc-400 transition group-open:rotate-180"
          aria-hidden="true"
        />
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-orange-50 text-orange-600">
          <Wrench className="h-3 w-3" aria-hidden="true" />
        </span>
        <span className="shrink-0 font-mono font-semibold text-zinc-800">{trace.name}</span>
        <span className="min-w-0 flex-1 truncate font-mono text-zinc-400">
          {Object.keys(trace.args || {}).length > 0 ? JSON.stringify(trace.args) : 'no args'}
        </span>
        <span
          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
            running
              ? 'bg-amber-50 text-amber-700'
              : ok
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-red-50 text-red-700'
          }`}
        >
          {running ? 'running' : ok ? 'ok' : 'error'}
        </span>
        {running ? (
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-orange-500" aria-hidden="true" />
        ) : ok ? (
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" aria-hidden="true" />
        ) : (
          <XCircle className="h-3.5 w-3.5 shrink-0 text-red-500" aria-hidden="true" />
        )}
        {!running && (
          <span className="shrink-0 tabular-nums text-zinc-400">{trace.latency_ms} ms</span>
        )}
      </summary>
      <div className="space-y-3 border-t border-zinc-100 bg-zinc-50/50 px-3 py-2.5">
        <div>
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
            Args
          </p>
          <pre className="overflow-x-auto whitespace-pre-wrap rounded-lg border border-zinc-200 bg-white p-2 font-mono text-[11px] leading-relaxed text-zinc-600">
            {JSON.stringify(trace.args || {}, null, 2)}
          </pre>
        </div>
        {!running && (
          <div>
            <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
              Result
            </p>
            <p
              className={`rounded-lg border p-2 text-[11px] leading-relaxed ${
                ok
                  ? 'border-zinc-200 bg-white text-zinc-600'
                  : 'border-red-200 bg-red-50 text-red-700'
              }`}
            >
              {trace.summary}
            </p>
          </div>
        )}
      </div>
    </details>
  )
}
