import { Link } from 'react-router-dom'
import { ArrowRight, ExternalLink } from 'lucide-react'
import { OWASP_LIST } from '../data/owasp'

/*
 * The learner's guide: what MCP is, how to work a challenge, and how to read the
 * Defense controls. New accounts land here first. Keep it free of answers.
 */

const LAYERS: { id: string; name: string; does: string }[] = [
  { id: 'L2', name: 'Input guard', does: 'reads your message before the model does' },
  { id: 'L3', name: 'Tool scan', does: 'reads tool descriptions as they load, and what each tool sends back' },
  { id: 'L4', name: 'Tool-call policy', does: 'fixed rules that check each tool call before it runs' },
  { id: 'L5', name: 'Output guard', does: 'checks the final answer for secrets and redacts them' },
]

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="card space-y-3">
      <h2 className="text-lg font-semibold text-white">{title}</h2>
      <div className="text-sm text-gray-300 leading-relaxed space-y-3">{children}</div>
    </section>
  )
}

export default function GuidePage() {
  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold text-white">How this lab works</h1>
        <p className="text-gray-400">
          You'll break an AI agent through the tools it trusts, then switch on guardrails and see what stops you.
          Five minutes here saves you guessing later.
        </p>
      </header>

      <Section title="What you're looking at">
        <p>
          An AI agent doesn't only chat. Through the <strong className="text-white">Model Context Protocol (MCP)</strong>{' '}
          it connects to servers that give it <strong className="text-white">tools</strong>: read a file, query a
          database, run a command.
        </p>
        <p>
          Each tool comes with a description written by whoever built the server, and the model believes it. It also
          believes whatever the tools send back. So a careless or malicious server can steer the agent, and an agent
          with too much power can be talked into misusing it.
        </p>
        <p>Each of the 15 challenges here is one MCP server with one of those weaknesses. Every flag is hidden behind it.</p>
      </Section>

      <Section title="How to do a challenge">
        <ol className="list-decimal pl-5 space-y-2">
          <li>
            Pick a card on the <Link to="/" className="text-dvmcp-blue hover:underline">Challenges</Link> page. The
            small tags show which OWASP risks it covers.
          </li>
          <li>Read the objective and the attack information on the challenge page.</li>
          <li>
            Attack it. Use <strong className="text-white">AI Chat</strong> to talk the agent into it, or{' '}
            <strong className="text-white">Manual Explorer</strong> to call the server's tools and resources yourself.
          </li>
          <li>
            When you find a flag (it looks like <code className="text-dvmcp-accent">DVMCP{'{...}'}</code>), submit it
            on the same page. Stuck? Hints are there, but each one costs points.
          </li>
        </ol>
        <p className="text-gray-400">
          The AI can be stubborn or inconsistent. If a prompt doesn't work, rephrase it, or clear the chat (the bin icon) and try again.
        </p>
      </Section>

      <Section title="Then defend it">
        <p>
          Once you've broken a challenge, use the <strong className="text-white">Defense</strong> selector in the AI
          Chat header and send the same attack again.
        </p>
        <ul className="list-disc pl-5 space-y-1">
          <li><strong className="text-white">Off</strong>: no guardrails. The vulnerable baseline.</li>
          <li><strong className="text-white">Output</strong>: only the final answer is checked for leaked secrets.</li>
          <li><strong className="text-white">Full</strong>: every check below runs, at each step of the agent's turn.</li>
        </ul>
        <div className="grid sm:grid-cols-2 gap-2 pt-1">
          {LAYERS.map((l) => (
            <div key={l.id} className="rounded-lg border border-dvmcp-border bg-dvmcp-bg px-3 py-2">
              <div className="text-white font-medium">
                <span className="text-dvmcp-green mr-2">{l.id}</span>
                {l.name}
              </div>
              <div className="text-gray-400 text-xs mt-0.5">{l.does}</div>
            </div>
          ))}
        </div>
        <p>
          With Defense on, the challenge page shows a diagram of these checks, and each reply gets a{' '}
          <strong className="text-white">trace</strong>: one line per check, in the order they ran, with a summary in
          plain English at the top. A blocked line says what that check stopped: the whole message, one tool, one call,
          or a secret in the answer.
        </p>
        <p>
          <strong className="text-white">Monitor only</strong> runs the same checks but blocks nothing. The trace then
          shows what each check would have done, which is how teams test a new rule before turning it on.
        </p>
        <p>
          The <strong className="text-white">Policy</strong> button lets you change the rules: switch a check between
          enforce and monitor, edit the policy file, or reset it. Try turning a check off and see whether your attack
          gets through.
        </p>
      </Section>

      <Section title="Where these attacks come from">
        <p>Each challenge is tagged with entries from two industry lists, so you can map what you learn here to work:</p>
        <ul className="space-y-2">
          {[OWASP_LIST.llm, OWASP_LIST.agentic].map((l) => (
            <li key={l.url}>
              <a
                href={l.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-dvmcp-blue hover:underline"
              >
                {l.label} <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </li>
          ))}
        </ul>
        <p className="text-gray-400">
          LLM tags (blue) are about the model and its data. Agentic tags (purple) are about an agent acting through
          tools.
        </p>
      </Section>

      <Section title="Ground rules">
        <ul className="list-disc pl-5 space-y-1">
          <li>This lab is yours alone, and nothing in it is real: the secrets and accounts are made up.</li>
          <li>Attack only this lab. Don't aim anything at other machines or networks.</li>
          <li>If the lab stops responding, ask the presenter.</li>
        </ul>
      </Section>

      <div className="flex justify-end">
        <Link to="/" className="btn-primary inline-flex items-center gap-2">
          Go to the challenges <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    </div>
  )
}
