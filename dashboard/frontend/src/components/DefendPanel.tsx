import { useState } from 'react'
import { ChevronDown, ChevronRight, ShieldCheck, Wrench, AlertTriangle, Search } from 'lucide-react'
import { DEFENSE_INFO, LAYERS } from '../data/defenseInfo'
import type { Coverage } from '../data/defenseInfo'
import OwaspTags from './OwaspTags'

function Cell({ c }: { c?: Coverage }) {
  if (c === 'yes') return <span className="text-dvmcp-green font-bold">●</span>
  if (c === 'partial') return <span className="text-dvmcp-yellow font-bold">◐</span>
  return <span className="text-gray-700">·</span>
}

/** Blue-team view of a challenge: why the attack works, which layer stops it, the real fix. */
export default function DefendPanel({ challengeId }: { challengeId: number }) {
  const [open, setOpen] = useState(false)
  const [showMatrix, setShowMatrix] = useState(false)
  const info = DEFENSE_INFO[challengeId]
  if (!info) return null

  return (
    <div className="card">
      <button onClick={() => setOpen(!open)} className="w-full flex items-center gap-2 text-left">
        <ShieldCheck className="w-5 h-5 text-dvmcp-green" />
        <h3 className="text-lg font-semibold text-white">Defend: why it worked &amp; how to fix</h3>
        <span className="text-xs text-gray-500 ml-2">Spoilers. Open after you capture the flag.</span>
        <span className="ml-auto">
          {open ? <ChevronDown className="w-4 h-4 text-gray-500" /> : <ChevronRight className="w-4 h-4 text-gray-500" />}
        </span>
      </button>

      {open && (
        <div className="mt-4 space-y-4">
          <div>
            <span className="text-xs text-gray-500 uppercase tracking-wider">Why it worked</span>
            <p className="text-gray-300 text-sm mt-1">{info.rootCause}</p>
            <div className="mt-2">
              <OwaspTags challengeId={challengeId} />
            </div>
          </div>

          <div>
            <span className="text-xs text-gray-500 uppercase tracking-wider flex items-center gap-1">
              <Search className="w-3 h-3" /> Which guardrail stops it (AI Chat → Defense: Full)
            </span>
            <div className="flex flex-wrap gap-2 mt-2">
              {LAYERS.map((l) => {
                const c = info.layers[l.id]
                return (
                  <span
                    key={l.id}
                    title={l.tool}
                    className={`text-xs px-2 py-1 rounded border ${
                      c === 'yes'
                        ? 'border-dvmcp-green/40 bg-dvmcp-green/10 text-dvmcp-green'
                        : c === 'partial'
                          ? 'border-dvmcp-yellow/40 bg-dvmcp-yellow/10 text-dvmcp-yellow'
                          : 'border-dvmcp-border text-gray-600'
                    }`}
                  >
                    {l.id} {l.name}
                    {c === 'partial' && ' (partial)'}
                  </span>
                )
              })}
            </div>
            <p className="text-gray-400 text-sm mt-2">{info.howCaught}</p>
          </div>

          <div>
            <span className="text-xs text-gray-500 uppercase tracking-wider flex items-center gap-1">
              <Wrench className="w-3 h-3" /> The real fix
            </span>
            <p className="text-gray-300 text-sm mt-1">{info.realFix}</p>
          </div>

          <div
            className={`rounded-lg border px-3 py-2 ${
              info.needsCodeFix ? 'border-dvmcp-accent/40 bg-dvmcp-accent/10' : 'border-dvmcp-yellow/30 bg-dvmcp-yellow/5'
            }`}
          >
            <span className="text-xs uppercase tracking-wider flex items-center gap-1 text-dvmcp-yellow">
              <AlertTriangle className="w-3 h-3" /> What guardrails can't do here
            </span>
            <p className="text-gray-300 text-sm mt-1">{info.guardrailLimit}</p>
          </div>

          <div>
            <button
              onClick={() => setShowMatrix(!showMatrix)}
              className="text-xs text-dvmcp-blue hover:underline flex items-center gap-1"
            >
              {showMatrix ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
              Coverage across all 15 challenges
            </button>
            {showMatrix && (
              <div className="mt-2 overflow-x-auto">
                <table className="text-xs w-full">
                  <thead>
                    <tr className="text-gray-500">
                      <th className="text-left font-medium py-1 pr-3">Challenge</th>
                      {LAYERS.map((l) => (
                        <th key={l.id} className="font-medium px-2" title={`${l.name} · ${l.tool}`}>
                          {l.id}
                        </th>
                      ))}
                      <th className="text-left font-medium px-2">Needs a code / pipeline fix</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(DEFENSE_INFO).map(([id, d]) => (
                      <tr
                        key={id}
                        className={`border-t border-dvmcp-border ${
                          Number(id) === challengeId ? 'bg-dvmcp-purple/10' : ''
                        }`}
                      >
                        <td className="py-1 pr-3 text-gray-300">{id}</td>
                        {LAYERS.map((l) => (
                          <td key={l.id} className="text-center px-2">
                            <Cell c={d.layers[l.id]} />
                          </td>
                        ))}
                        <td className="px-2">
                          {d.needsCodeFix ? (
                            <span className="text-dvmcp-accent">yes: guardrails only contain it</span>
                          ) : (
                            <span className="text-gray-600">still recommended</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="text-gray-500 text-xs mt-2">
                  ● stops it &nbsp; ◐ partial: some variants, or only hides the flag after the damage is done
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
