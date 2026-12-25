import { CheckCircle2, ChevronDown, Loader2, Wrench, XCircle } from 'lucide-react'

export default function ToolTrace({ trace }) {
  const running = trace.status === 'running'
  const ok = trace.ok !== false
  return (
    <details className="group rounded-xl border border-slate-200 bg-white/80 text-xs shadow-sm">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2">
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400 transition group-open:rotate-180" />
        <Wrench className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
        <span className="font-mono font-medium text-slate-700">{trace.name}</span>
        <span className="min-w-0 flex-1 truncate font-mono text-slate-400">
          {Object.keys(trace.args || {}).length > 0 ? JSON.stringify(trace.args) : 'no args'}
        </span>
        {running ? (
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-emerald-600" aria-hidden="true" />
        ) : ok ? (
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
        ) : (
          <XCircle className="h-3.5 w-3.5 shrink-0 text-red-500" aria-hidden="true" />
        )}
        <span className="shrink-0 tabular-nums text-slate-400">
          {running ? 'running' : `${trace.latency_ms} ms`}
        </span>
      </summary>
      <div className="space-y-2 border-t border-slate-100 px-3 py-2">
        <div>
          <p className="mb-1 font-semibold uppercase tracking-wide text-slate-400">Args</p>
          <pre className="overflow-x-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-2 font-mono text-[11px] text-slate-600">
            {JSON.stringify(trace.args || {}, null, 2)}
          </pre>
        </div>
        {!running && (
          <div>
            <p className="mb-1 font-semibold uppercase tracking-wide text-slate-400">Result</p>
            <p className={`rounded-lg p-2 text-[11px] ${ok ? 'bg-slate-50 text-slate-600' : 'bg-red-50 text-red-600'}`}>
              {trace.summary}
            </p>
          </div>
        )}
      </div>
    </details>
  )
}
