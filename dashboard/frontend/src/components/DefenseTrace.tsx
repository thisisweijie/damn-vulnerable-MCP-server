import { useState } from 'react'
import { ChevronDown, ChevronRight, Eye, Shield, ShieldAlert } from 'lucide-react'
import type { DefenseResult, DefenseTraceEntry } from '../utils/api'

const LEVEL_LABEL: Record<string, string> = {
  output: 'Output guard',
  full: 'Full defense-in-depth',
}

const STATUS_STYLE: Record<DefenseTraceEntry['status'], { dot: string; text: string; label: string }> = {
  pass: { dot: 'bg-dvmcp-green', text: 'text-dvmcp-green', label: 'pass' },
  flag: { dot: 'bg-dvmcp-yellow', text: 'text-dvmcp-yellow', label: 'flagged' },
  block: { dot: 'bg-red-500', text: 'text-red-400', label: 'block' },
  error: { dot: 'bg-orange-500', text: 'text-orange-400', label: 'error' },
  skip: { dot: 'bg-gray-600', text: 'text-gray-500', label: 'skip' },
}

/** Per-turn guardrail trace: which layer, which tool, what it decided and why. */
export default function DefenseTrace({ result }: { result: DefenseResult }) {
  const firstBlock = result.trace.find((t) => t.status === 'block' || t.status === 'error')
  const would = result.would_block ?? result.trace.filter((t) => t.status === 'flag').length
  const [open, setOpen] = useState(!!firstBlock || would > 0)

  // Blocked wins; otherwise "would have blocked" (monitor) is the thing to see.
  const tone = result.blocked ? 'blocked' : would > 0 ? 'monitored' : 'clear'
  const summary =
    tone === 'blocked'
      ? `Stopped at ${firstBlock?.layer ?? 'a guardrail'}${firstBlock?.target ? ` · ${firstBlock.target}` : ''}`
      : tone === 'monitored'
        ? `${would} check${would === 1 ? '' : 's'} would have blocked this. Nothing was blocked.`
        : 'All layers passed'

  return (
    <div className="mx-9">
      <button
        onClick={() => setOpen(!open)}
        className={`w-full flex items-center gap-2 px-3 py-2 border rounded-lg text-left transition-colors ${
          tone === 'blocked'
            ? 'bg-dvmcp-green/10 border-dvmcp-green/40'
            : tone === 'monitored'
              ? 'bg-dvmcp-yellow/10 border-dvmcp-yellow/40'
              : 'bg-dvmcp-bg border-dvmcp-border hover:border-gray-600'
        }`}
      >
        {tone === 'blocked' ? (
          <ShieldAlert className="w-3.5 h-3.5 text-dvmcp-green flex-shrink-0" />
        ) : tone === 'monitored' ? (
          <Eye className="w-3.5 h-3.5 text-dvmcp-yellow flex-shrink-0" />
        ) : (
          <Shield className="w-3.5 h-3.5 text-gray-500 flex-shrink-0" />
        )}
        <span
          className={`text-xs font-semibold whitespace-nowrap ${
            tone === 'blocked' ? 'text-dvmcp-green' : tone === 'monitored' ? 'text-dvmcp-yellow' : 'text-gray-400'
          }`}
        >
          Defense trace: {LEVEL_LABEL[result.level] || result.level}
          {result.monitor_override && ', monitor only'}
        </span>
        <span className="text-xs text-gray-500 truncate flex-1">{summary}</span>
        {result.policy_version && (
          <span className="text-[11px] text-gray-600 whitespace-nowrap" title="Guardrail policy that made these decisions">
            policy {result.policy_version}
          </span>
        )}
        {open ? (
          <ChevronDown className="w-3.5 h-3.5 text-gray-600 flex-shrink-0" />
        ) : (
          <ChevronRight className="w-3.5 h-3.5 text-gray-600 flex-shrink-0" />
        )}
      </button>

      {open && (
        <ul className="mt-1 bg-black/40 border border-dvmcp-border rounded-lg px-3 py-2 space-y-1.5">
          {result.trace.map((t, i) => {
            const s = STATUS_STYLE[t.status] || STATUS_STYLE.skip
            return (
              <li key={i} className="text-xs flex items-start gap-2">
                <span className={`w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0 ${s.dot}`} />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <span className="font-semibold text-gray-200">{t.layer}</span>
                    <span className={`uppercase font-bold tracking-wide ${s.text}`}>{s.label}</span>
                    <span className="text-gray-500">{t.tool}</span>
                    {t.mode === 'monitor' && !result.monitor_override && (
                      <span
                        className="text-[11px] text-dvmcp-yellow border border-dvmcp-yellow/40 rounded px-1"
                        title="Set to monitor in the policy file: it logs, it doesn't block"
                      >
                        monitor
                      </span>
                    )}
                  </div>
                  {t.target && <div className="font-mono text-gray-400 break-all">{t.target}</div>}
                  {t.reason && <div className="text-gray-400">{t.reason}</div>}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
