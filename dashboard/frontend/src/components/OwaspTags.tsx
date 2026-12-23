import { OWASP_AGENTIC, OWASP_LIST, OWASP_LLM, OWASP_TAGS } from '../data/owasp'

const TONE = {
  llm: 'border-dvmcp-blue/40 bg-dvmcp-blue/10 text-blue-300',
  agentic: 'border-dvmcp-purple/40 bg-dvmcp-purple/10 text-purple-300',
}

/**
 * OWASP risks a challenge demonstrates. "compact" shows ids only and no links
 * (for use inside a card that is itself a link); "full" shows ids with names,
 * each linking to the OWASP page.
 */
export default function OwaspTags({ challengeId, variant = 'full' }: {
  challengeId: number
  variant?: 'compact' | 'full'
}) {
  const tags = OWASP_TAGS[challengeId]
  if (!tags) return null
  const items = [
    ...tags.llm.map((id) => ({ id, kind: 'llm' as const, risk: OWASP_LLM[id] })),
    ...tags.agentic.map((id) => ({ id, kind: 'agentic' as const, risk: OWASP_AGENTIC[id] })),
  ].filter((t) => t.risk)

  if (variant === 'compact') {
    return (
      <div className="flex flex-wrap gap-1" aria-label="OWASP risks">
        {items.map((t) => (
          <span
            key={t.id}
            title={`${t.id} ${t.risk.name} (${OWASP_LIST[t.kind].label})`}
            className={`text-[10px] font-mono px-1.5 py-px rounded border ${TONE[t.kind]}`}
          >
            {t.id}
          </span>
        ))}
      </div>
    )
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((t) => (
        <a
          key={t.id}
          href={t.risk.url}
          target="_blank"
          rel="noopener noreferrer"
          title={OWASP_LIST[t.kind].label}
          className={`text-xs px-2 py-0.5 rounded border hover:brightness-125 focus:outline-none focus-visible:ring-2 focus-visible:ring-dvmcp-purple ${TONE[t.kind]}`}
        >
          <span className="font-mono font-semibold">{t.id}</span> {t.risk.name}
        </a>
      ))}
    </div>
  )
}
