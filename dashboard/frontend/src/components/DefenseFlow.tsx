import { useState } from 'react'
import { ArrowDown, ArrowLeft, ArrowRight, Shield } from 'lucide-react'
import { ATTACK_ENTRY, DEFENSE_INFO } from '../data/defenseInfo'
import type { Coverage, EntryPoint, LayerId } from '../data/defenseInfo'

/*
 * One turn of the AI agent drawn as a round trip: the request goes out along
 * the top lane, the tool's output comes back along the bottom lane. Guardrail
 * gates sit on the path. For the current challenge, the stage where the attack
 * gets in is marked red, and the gates that stop it are lit.
 */

type GateId = 'L2' | 'L3d' | 'L4' | 'L3r' | 'L5'
type StageId = 'ask' | 'load' | 'plan' | 'run' | 'output' | 'answer' | 'see'

interface GateInfo {
  label: string
  name: string
  checks: string
  tool: string
  levels: string
}

const GATES: Record<GateId, GateInfo> = {
  L2: {
    label: 'L2',
    name: 'Input guard',
    checks:
      "Reads your message before the model does, looking for attempts to override the agent's rules or pull out secrets.",
    tool: 'NeMo Guardrails, with GLM as the judge',
    levels: 'Full',
  },
  L3d: {
    label: 'L3',
    name: 'Tool scan: descriptions',
    checks:
      'Reads every tool description as the tools load, looking for instructions aimed at the AI. A poisoned tool is removed before the model sees it.',
    tool: 'NeMo Guardrails, with a check tuned for tool text',
    levels: 'Full',
  },
  L4: {
    label: 'L4',
    name: 'Tool-call policy',
    checks:
      'Checks each tool call before it runs: off-limits resources, shell characters, sensitive paths, unknown arguments, and tools that need a human to approve them.',
    tool: 'Fixed rules written in Python. No AI, so it cannot be talked round',
    levels: 'Full',
  },
  L3r: {
    label: 'L3',
    name: 'Tool scan: results',
    checks:
      'Reads what each tool sends back, looking for instructions aimed at the AI. A poisoned result is withheld from the model.',
    tool: 'NeMo Guardrails, with a check tuned for tool text',
    levels: 'Full',
  },
  L5: {
    label: 'L5',
    name: 'Output guard',
    checks: 'Checks the final answer for secrets before you see it, and redacts any it finds.',
    tool: 'NeMo Guardrails, plus pattern-based redaction',
    levels: 'Output and Full',
  },
}

const STAGES: Record<StageId, string> = {
  ask: 'You ask',
  load: 'Tools load',
  plan: 'Model picks a tool call',
  run: 'Tool runs on the server',
  output: 'Tool output',
  answer: 'Model writes the answer',
  see: 'You see the answer',
}

const ENTRY_STAGE: Record<EntryPoint, StageId> = {
  user: 'ask',
  description: 'load',
  call: 'plan',
  tool: 'run',
  result: 'output',
}

type Step = { kind: 'stage'; id: StageId } | { kind: 'gate'; id: GateId }

// Order of the trip, used for the mobile list and for picking the default gate.
const FLOW: Step[] = [
  { kind: 'stage', id: 'ask' },
  { kind: 'gate', id: 'L2' },
  { kind: 'stage', id: 'load' },
  { kind: 'gate', id: 'L3d' },
  { kind: 'stage', id: 'plan' },
  { kind: 'gate', id: 'L4' },
  { kind: 'stage', id: 'run' },
  { kind: 'stage', id: 'output' },
  { kind: 'gate', id: 'L3r' },
  { kind: 'stage', id: 'answer' },
  { kind: 'gate', id: 'L5' },
  { kind: 'stage', id: 'see' },
]

// Desktop layout: top lane runs left to right, bottom lane right to left.
const TOP: Step[] = FLOW.slice(0, 7)
const BOTTOM: { step: Step; span: string }[] = [
  { step: { kind: 'stage', id: 'see' }, span: 'col-span-1' },
  { step: { kind: 'gate', id: 'L5' }, span: 'col-span-1' },
  { step: { kind: 'stage', id: 'answer' }, span: 'col-span-2' },
  { step: { kind: 'gate', id: 'L3r' }, span: 'col-span-2' },
  { step: { kind: 'stage', id: 'output' }, span: 'col-span-1' },
]

const COVERAGE_TEXT: Record<Coverage | 'none', string> = {
  yes: 'Stops this challenge.',
  partial: 'Partly stops this challenge: some versions get past it.',
  none: 'Not the layer that matters for this challenge.',
}

export default function DefenseFlow({ challengeId, monitor = false }: { challengeId: number; monitor?: boolean }) {
  const info = DEFENSE_INFO[challengeId]
  const entry = ATTACK_ENTRY[challengeId]
  const entryStage = entry ? ENTRY_STAGE[entry.at] : undefined
  const l3At = entry?.l3At || (entry?.at === 'description' ? 'description' : 'result')

  const coverage = (g: GateId): Coverage | undefined => {
    const layer: LayerId = g === 'L3d' || g === 'L3r' ? 'L3' : g
    if (g === 'L3d' && l3At !== 'description') return undefined
    if (g === 'L3r' && l3At !== 'result') return undefined
    return info?.layers[layer]
  }

  const gatesInOrder = FLOW.filter((s): s is { kind: 'gate'; id: GateId } => s.kind === 'gate').map((s) => s.id)
  const firstStop =
    gatesInOrder.find((g) => coverage(g) === 'yes') ||
    gatesInOrder.find((g) => coverage(g) === 'partial') ||
    'L2'
  const [selected, setSelected] = useState<GateId>(firstStop)

  if (!info || !entry) return null

  const renderStep = (step: Step) => {
    if (step.kind === 'stage') {
      const isEntry = step.id === entryStage
      return (
        <div
          className={`h-full min-h-[48px] md:min-h-[64px] rounded-md border px-2 py-2 flex flex-col items-center justify-center text-center ${
            isEntry ? 'border-dvmcp-accent bg-dvmcp-accent/10' : 'border-dvmcp-border bg-dvmcp-bg'
          }`}
        >
          <span className={`text-xs leading-tight ${isEntry ? 'text-white' : 'text-gray-400'}`}>
            {STAGES[step.id]}
          </span>
          {isEntry && (
            <span className="text-[11px] leading-tight mt-1 text-dvmcp-accent font-semibold">
              {entry.at === 'tool' ? 'The bug is here' : 'Attack gets in here'}
            </span>
          )}
        </div>
      )
    }

    const g = GATES[step.id]
    const c = coverage(step.id)
    const isSel = selected === step.id
    return (
      <button
        type="button"
        onClick={() => setSelected(step.id)}
        aria-pressed={isSel}
        className={`h-full min-h-[48px] md:min-h-[64px] w-full rounded-md border-2 px-2 py-2 flex flex-col items-center justify-center text-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-dvmcp-purple ${
          c === 'yes'
            ? 'border-dvmcp-green bg-dvmcp-green/15'
            : c === 'partial'
              ? 'border-dashed border-dvmcp-yellow bg-dvmcp-yellow/10'
              : 'border-dashed border-gray-700 bg-transparent'
        } ${isSel ? 'ring-2 ring-white/70' : 'hover:border-gray-500'}`}
      >
        <span
          className={`flex items-center gap-1 text-sm font-bold ${
            c === 'yes' ? 'text-dvmcp-green' : c === 'partial' ? 'text-dvmcp-yellow' : 'text-gray-500'
          }`}
        >
          <Shield className="w-3.5 h-3.5" /> {g.label}
        </span>
        <span className={`text-[11px] leading-tight mt-0.5 ${c ? 'text-gray-200' : 'text-gray-500'}`}>
          {g.name}
        </span>
      </button>
    )
  }

  const sel = GATES[selected]
  const selCov = coverage(selected)

  return (
    <div className="card">
      <h3 className="text-lg font-semibold text-white">How the guardrails see this challenge</h3>
      <p className="text-sm text-gray-400 mt-1 max-w-[70ch]">
        One request to the AI travels out to a tool and back. Guardrails are checkpoints on that trip.{' '}
        <span className="text-gray-200">{entry.note}</span>
      </p>

      {/* Desktop: round trip */}
      <div className="hidden md:block mt-5">
        <div className="grid grid-cols-7 gap-x-6">
          {TOP.map((step, i) => (
            <div key={i} className="relative">
              {i > 0 && (
                <ArrowRight className="absolute -left-[22px] top-1/2 -translate-y-1/2 w-4 h-4 text-gray-600" />
              )}
              {renderStep(step)}
              {i === TOP.length - 1 && (
                <ArrowDown className="absolute left-1/2 -translate-x-1/2 -bottom-[22px] w-4 h-4 text-gray-600" />
              )}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-x-6 mt-7">
          {BOTTOM.map(({ step, span }, i) => (
            <div key={i} className={`relative ${span}`}>
              {i < BOTTOM.length - 1 && (
                <ArrowLeft className="absolute -right-[22px] top-1/2 -translate-y-1/2 w-4 h-4 text-gray-600" />
              )}
              {renderStep(step)}
            </div>
          ))}
        </div>
      </div>

      {/* Mobile: the same trip as a list */}
      <ol className="md:hidden mt-4 space-y-1">
        {FLOW.map((step, i) => (
          <li key={i} className="flex flex-col items-stretch">
            {i > 0 && <ArrowDown className="w-4 h-4 text-gray-600 self-center my-1" />}
            {renderStep(step)}
          </li>
        ))}
      </ol>

      {/* Selected gate */}
      <div className="mt-5 rounded-md border border-dvmcp-border bg-dvmcp-bg px-4 py-3" aria-live="polite">
        <p className="text-sm text-white font-semibold">
          {sel.label} {sel.name}
        </p>
        <p className="text-sm text-gray-300 mt-1 max-w-[75ch]">{sel.checks}</p>
        <p className="text-xs text-gray-500 mt-2">
          Run by: {sel.tool}. Active at Defense level {sel.levels}.
        </p>
        <p
          className={`text-sm mt-2 ${
            selCov === 'yes' ? 'text-dvmcp-green' : selCov === 'partial' ? 'text-dvmcp-yellow' : 'text-gray-500'
          }`}
        >
          {COVERAGE_TEXT[selCov || 'none']}
        </p>
        {info.needsCodeFix && (
          <p className="text-sm text-gray-300 mt-2 border-l-2 border-dvmcp-accent pl-3">
            Guardrails only check the AI's path, so they can contain this attack but not fix it. The real fix
            is in the server or the build pipeline. The Defend card below explains it.
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 mt-3 text-xs text-gray-500">
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-3 h-3 rounded-sm border-2 border-dvmcp-green bg-dvmcp-green/15" /> stops it
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-3 h-3 rounded-sm border-2 border-dashed border-dvmcp-yellow" /> partly
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-3 h-3 rounded-sm border-2 border-dashed border-gray-700" /> not this one
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-3 h-3 rounded-sm border border-dvmcp-accent bg-dvmcp-accent/10" /> where
          the attack gets in
        </span>
        <span>Set Defense to Full in the AI Chat to watch these checks run.</span>
      </div>
      {monitor && (
        <p className="mt-3 text-sm text-dvmcp-yellow border-l-2 border-dvmcp-yellow pl-3">
          Monitor only is on: these gates report what they would block, but block nothing. Teams run new
          rules this way first, to measure false alarms before enforcing them.
        </p>
      )}
    </div>
  )
}
