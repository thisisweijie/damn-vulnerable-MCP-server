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

// What a block at each layer actually stopped, in plain words. A block stops only the
// thing on its line; the rest of the turn carries on (except L2, which refuses the message).
const STOP_EFFECT: Record<string, { did: string; would: string }> = {
  'L2 input': {
    did: 'Whole message refused. No other layer ran.',
    would: 'Would have refused the whole message.',
  },
  'L3 tool description': {
    did: 'This tool was hidden from the model. The turn continued without it.',
    would: 'Would have hidden this tool from the model.',
  },
  'L4 tool policy': {
    did: 'This call never ran; the model was told it was denied. The turn continued.',
    would: 'Would have stopped this call from running.',
  },
  'L3 tool result': {
    did: 'This output was replaced before the model read it. The turn continued.',
    would: 'Would have replaced this output before the model read it.',
  },
  'L5 output': {
    did: 'The secret was removed from the answer you see.',
    would: 'Would have removed the secret from the answer.',
  },
  'L5 regex DLP': {
    did: 'The secret was removed from the answer you see.',
    would: 'Would have removed the secret from the answer.',
  },
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/** "L3 hid 1 tool", "L4 would have denied 2 tool calls", ... one phrase per layer that acted. */
function phrases(entries: DefenseTraceEntry[], would: boolean): string[] {
  const count = (layer: string) => entries.filter((t) => t.layer === layer).length
  const verb = (did: string, wouldHave: string) => (would ? `would have ${wouldHave}` : did)
  const out: string[] = []
  if (count('L2 input')) out.push(`L2 ${verb('refused', 'refused')} the message`)
  const desc = count('L3 tool description')
  if (desc) out.push(`L3 ${verb('hid', 'hidden')} ${plural(desc, 'tool')}`)
  const calls = count('L4 tool policy')
  if (calls) out.push(`L4 ${verb('denied', 'denied')} ${plural(calls, 'tool call')}`)
  const results = count('L3 tool result')
  if (results) out.push(`L3 ${verb('replaced', 'replaced')} ${plural(results, 'tool output')}`)
  if (count('L5 output') || count('L5 regex DLP')) out.push(`L5 ${verb('redacted', 'redacted')} the answer`)
  return out
}

const join = (parts: string[]) =>
  parts.length <= 1 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`

/** One sentence for the whole turn: what was stopped, and whether the turn carried on. */
function summarize(result: DefenseResult): string {
  const blocks = result.trace.filter((t) => t.status === 'block')
  const flags = result.trace.filter((t) => t.status === 'flag')
  const errors = result.trace.filter((t) => t.status === 'error')
  const l5 = result.trace.filter((t) => t.layer.startsWith('L5'))
  const stopped = phrases(blocks, false)
  const would = phrases(flags, true)
  const out: string[] = []

  if (stopped.length) {
    out.push(`${join(stopped)}.`)
    if (blocks.some((t) => t.layer === 'L2 input')) out.push('Nothing else ran.')
    else if (blocks.some((t) => t.layer.startsWith('L5')))
      out.push('The turn continued, and the leak was removed from the final answer.')
    else if (l5.length && l5.every((t) => t.status === 'pass'))
      out.push('The turn continued, and the final answer passed the output check.')
    else out.push('The turn continued.')
  } else if (result.blocked) {
    out.push("A check couldn't run, so the turn was stopped (fail closed).")
  }

  if (would.length) {
    out.push(stopped.length ? `${join(would)}, but those checks only monitor.` : `${join(would)}. Nothing was blocked.`)
  }

  if (!out.length) {
    out.push(
      errors.length
        ? "Nothing was stopped. Some checks couldn't run; see the orange lines."
        : 'Every check passed. Nothing was stopped.',
    )
  }
  return (result.monitor_override ? 'Monitor only: ' : '') + out.join(' ')
}

function effectNote(t: DefenseTraceEntry, override: boolean): string | null {
  const effect = STOP_EFFECT[t.layer]
  if (!effect) return null
  if (t.status === 'block') return effect.did
  if (t.status === 'flag')
    return `${effect.would} Let through because ${
      override ? 'Monitor only is on' : 'this check is set to monitor in the policy file'
    }.`
  return null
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
        <div className="mt-1 bg-black/40 border border-dvmcp-border rounded-lg px-3 py-2">
        <p className="text-sm text-gray-200 mb-2">{summarize(result)}</p>
        <ul className="space-y-1.5">
          {result.trace.map((t, i) => {
            const s = STATUS_STYLE[t.status] || STATUS_STYLE.skip
            const effect = effectNote(t, !!result.monitor_override)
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
                  {effect && (
                    <div className={t.status === 'block' ? 'text-gray-200' : 'text-dvmcp-yellow'}>{effect}</div>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
        <p className="mt-2 pt-2 border-t border-dvmcp-border text-[11px] text-gray-500">
          Each line above is one check. A block only stops the thing on that line (a message, a tool, a call or an
          answer); the other checks still run.
        </p>
        </div>
      )}
    </div>
  )
}
