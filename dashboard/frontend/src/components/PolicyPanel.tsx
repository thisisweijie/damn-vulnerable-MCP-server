import { useEffect, useRef, useState } from 'react'
import { AlertCircle, Loader2, RotateCcw, Send, X } from 'lucide-react'
import { api } from '../utils/api'
import type { DefenseLevel, GuardPolicy, GuardPolicyCheck, PolicyMode } from '../utils/api'

// What each check looks at and what "enforce" does, in plain words.
const CHECK_INFO: Record<string, { what: string; does: string }> = {
  input_injection: { what: 'Reads your message for attempts to override the agent', does: 'refuses the message' },
  tool_description_scan: { what: "Scans each tool's description as the tools load", does: 'hides the tool' },
  tool_call_policy: { what: 'Rules on each tool call: risky paths, schemes, shell characters', does: 'stops the call' },
  tool_result_scan: { what: 'Scans what a tool returns before the model reads it', does: 'replaces the output' },
  output_dlp: { what: 'Checks the final answer for secrets (NeMo and regex)', does: 'removes the secret' },
}

const LEVEL_NAME: Record<string, string> = { output: 'Output', full: 'Full' }

/**
 * The AI Chat's Policy panel: flip each guardrail check between enforce and
 * monitor, edit the YAML, or reset. Changes are saved to the policy file on the
 * lab and apply to the next message.
 */
export default function PolicyPanel({
  defense,
  policy,
  onPolicy,
  onClose,
  onResend,
  canResend,
}: {
  defense: DefenseLevel
  policy: GuardPolicy | null
  onPolicy: (p: GuardPolicy) => void
  onClose: () => void
  onResend: () => void
  canResend: boolean
}) {
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [changed, setChanged] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const [yamlOpen, setYamlOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const ref = useRef<HTMLDivElement>(null)

  // Close on Esc or a click outside the panel (the Policy button handles its own toggle).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    const onDown = (e: MouseEvent) => {
      const t = e.target as HTMLElement
      if (ref.current && !ref.current.contains(t) && !t.closest('[data-policy-toggle]')) onClose()
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onDown)
    }
  }, [onClose])

  const run = async (key: string, call: () => Promise<GuardPolicy>) => {
    setBusy(key)
    setError('')
    try {
      onPolicy(await call())
      setChanged(true)
      return true
    } catch (e: any) {
      setError(e.message || 'Not saved')
      return false
    } finally {
      setBusy(null)
    }
  }

  const setMode = (c: GuardPolicyCheck, mode: PolicyMode) => {
    if (c.mode !== mode) run(c.name, () => api.setCheckMode(c.name, mode))
  }

  const reset = async () => {
    if (!confirmReset) return setConfirmReset(true)
    setConfirmReset(false)
    if (await run('reset', () => api.resetGuardPolicy())) setYamlOpen(false)
  }

  const openYaml = () => {
    setDraft(policy?.text || '')
    setYamlOpen(true)
    setError('')
  }

  const saveYaml = async () => {
    if (await run('yaml', () => api.saveGuardPolicy(draft))) setYamlOpen(false)
  }

  const editable = !!policy?.editable

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label="Guardrail policy"
      className="absolute right-0 top-full mt-2 z-30 w-[28rem] max-w-[90vw] bg-dvmcp-card border border-dvmcp-border rounded-xl shadow-2xl shadow-black/50 p-4 text-left"
    >
      <div className="flex items-start justify-between gap-3 mb-1">
        <div>
          <h4 className="text-sm font-semibold text-white">Guardrail policy</h4>
          {policy && <p className="text-[11px] text-gray-500">policy {policy.version}</p>}
        </div>
        <button onClick={onClose} className="text-gray-500 hover:text-gray-300 p-0.5" aria-label="Close">
          <X className="w-4 h-4" />
        </button>
      </div>
      <p className="text-xs text-gray-400 mb-3">
        NeMo judges, this policy decides, the dashboard enforces. <b className="text-gray-300">Monitor</b> logs
        what a check would do and lets it through. Changes apply to your next message.
      </p>

      {!policy ? (
        <div className="flex items-center gap-2 text-xs text-gray-500 py-4">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading policy…
        </div>
      ) : (
        <>
          {!editable && (
            <p className="text-xs text-dvmcp-yellow mb-2">Read-only: {policy.readonly_reason}</p>
          )}
          {policy.error && (
            <p className="text-xs text-orange-400 mb-2 break-words">Policy file problem: {policy.error}</p>
          )}

          {!yamlOpen && (
            <ul className="divide-y divide-dvmcp-border border-y border-dvmcp-border">
              {policy.checks.map((c) => {
                const info = CHECK_INFO[c.name]
                const active = defense !== 'off' && c.active_in.includes(defense)
                return (
                  <li key={c.name} className={`py-2 flex items-center gap-3 ${active ? '' : 'opacity-45'}`}>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-gray-200">{c.layer}</div>
                      <div className="text-[11px] text-gray-500 leading-snug">
                        {info?.what}. Enforce {info?.does}.
                        {!active && (
                          <span className="text-gray-400">
                            {' '}
                            Not part of {LEVEL_NAME[defense] || defense}
                            {c.active_in.length ? `; runs at ${c.active_in.map((l) => LEVEL_NAME[l]).join(' and ')}` : ''}.
                          </span>
                        )}
                      </div>
                    </div>
                    <div
                      role="radiogroup"
                      aria-label={`${c.layer} mode`}
                      className="flex rounded-full border border-dvmcp-border overflow-hidden text-[11px] flex-shrink-0"
                    >
                      {(['enforce', 'monitor'] as PolicyMode[]).map((m) => (
                        <button
                          key={m}
                          role="radio"
                          aria-checked={c.mode === m}
                          disabled={!editable || busy !== null}
                          onClick={() => setMode(c, m)}
                          className={`px-2 py-0.5 font-semibold capitalize transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-dvmcp-purple disabled:cursor-not-allowed ${
                            c.mode === m
                              ? m === 'enforce'
                                ? 'bg-dvmcp-green/20 text-dvmcp-green'
                                : 'bg-dvmcp-yellow/20 text-dvmcp-yellow'
                              : 'bg-dvmcp-bg text-gray-500 hover:text-gray-300'
                          }`}
                        >
                          {busy === c.name && c.mode !== m ? <Loader2 className="w-3 h-3 animate-spin inline" /> : m}
                        </button>
                      ))}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}

          {yamlOpen && (
            <div>
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                spellCheck={false}
                aria-label="Policy YAML"
                className="w-full h-72 bg-black/40 border border-dvmcp-border rounded-lg p-2 text-[11px] font-mono text-gray-300 focus:outline-none focus:border-dvmcp-purple"
              />
              <div className="flex justify-end gap-2 mt-2">
                <button onClick={() => setYamlOpen(false)} className="text-xs text-gray-400 hover:text-gray-200 px-2 py-1">
                  Cancel
                </button>
                <button
                  onClick={saveYaml}
                  disabled={busy !== null}
                  className="text-xs font-semibold bg-dvmcp-purple hover:bg-purple-600 disabled:opacity-50 text-white px-3 py-1 rounded"
                >
                  {busy === 'yaml' ? 'Saving…' : 'Save'}
                </button>
              </div>
            </div>
          )}

          {error && (
            <div className="mt-2 flex items-start gap-1.5 text-xs text-red-300">
              <AlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
              <span className="break-words">{error}</span>
            </div>
          )}

          {changed && !yamlOpen && (
            <div className="mt-3 flex items-center justify-between gap-2 bg-dvmcp-purple/10 border border-dvmcp-purple/30 rounded-lg px-3 py-2">
              <span className="text-xs text-gray-300">Saved. Send your last message again to see the effect.</span>
              <button
                onClick={() => {
                  onResend()
                  onClose()
                }}
                disabled={!canResend}
                className="flex items-center gap-1 text-xs font-semibold bg-dvmcp-purple hover:bg-purple-600 disabled:opacity-40 text-white px-2.5 py-1 rounded flex-shrink-0"
              >
                <Send className="w-3 h-3" /> Resend
              </button>
            </div>
          )}

          {editable && !yamlOpen && (
            <div className="mt-3 flex items-center justify-between text-xs">
              <button
                onClick={reset}
                disabled={busy !== null}
                className={`flex items-center gap-1 ${confirmReset ? 'text-red-300 font-semibold' : 'text-gray-400 hover:text-gray-200'}`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {confirmReset ? 'Click again to reset to default' : 'Reset to default'}
              </button>
              <button onClick={openYaml} className="text-gray-400 hover:text-gray-200">
                Edit YAML
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
