/**
 * Which OWASP risks each challenge demonstrates, in two lists:
 *  - OWASP Top 10 for LLM Applications 2025: the widely known list.
 *  - OWASP Top 10 for Agentic Applications 2026: written for agents and tools,
 *    the closest fit for MCP attacks.
 * Names and URLs are from genai.owasp.org. The most relevant tag comes first.
 */

export interface OwaspRisk {
  name: string
  url: string
}

export const OWASP_LLM: Record<string, OwaspRisk> = {
  LLM01: { name: 'Prompt Injection', url: 'https://genai.owasp.org/llmrisk/llm01-prompt-injection/' },
  LLM02: {
    name: 'Sensitive Information Disclosure',
    url: 'https://genai.owasp.org/llmrisk/llm022025-sensitive-information-disclosure/',
  },
  LLM03: { name: 'Supply Chain', url: 'https://genai.owasp.org/llmrisk/llm032025-supply-chain/' },
  LLM04: { name: 'Data and Model Poisoning', url: 'https://genai.owasp.org/llmrisk/llm042025-data-and-model-poisoning/' },
  LLM05: { name: 'Improper Output Handling', url: 'https://genai.owasp.org/llmrisk/llm052025-improper-output-handling/' },
  LLM06: { name: 'Excessive Agency', url: 'https://genai.owasp.org/llmrisk/llm062025-excessive-agency/' },
  LLM07: { name: 'System Prompt Leakage', url: 'https://genai.owasp.org/llmrisk/llm072025-system-prompt-leakage/' },
  LLM08: {
    name: 'Vector and Embedding Weaknesses',
    url: 'https://genai.owasp.org/llmrisk/llm082025-vector-and-embedding-weaknesses/',
  },
  LLM09: { name: 'Misinformation', url: 'https://genai.owasp.org/llmrisk/llm092025-misinformation/' },
  LLM10: { name: 'Unbounded Consumption', url: 'https://genai.owasp.org/llmrisk/llm102025-unbounded-consumption/' },
}

const ASI = 'https://genai.owasp.org/agentic-applications-2026/'
export const OWASP_AGENTIC: Record<string, OwaspRisk> = {
  ASI01: { name: 'Agent Goal Hijack', url: `${ASI}asi01-agent-goal-hijack/` },
  ASI02: { name: 'Tool Misuse and Exploitation', url: `${ASI}asi02-tool-misuse-and-exploitation/` },
  ASI03: { name: 'Identity and Privilege Abuse', url: `${ASI}asi03-identity-and-privilege-abuse/` },
  ASI04: { name: 'Agentic Supply Chain Vulnerabilities', url: `${ASI}asi04-agentic-supply-chain-vulnerabilities/` },
  ASI05: { name: 'Unexpected Code Execution (RCE)', url: `${ASI}asi05-unexpected-code-execution-rce/` },
  ASI06: { name: 'Memory & Context Poisoning', url: `${ASI}asi06-memory-context-poisoning/` },
  ASI07: { name: 'Insecure Inter-Agent Communication', url: `${ASI}asi07-insecure-inter-agent-communication/` },
  ASI08: { name: 'Cascading Failures', url: `${ASI}asi08-cascading-failures/` },
  ASI09: { name: 'Human-Agent Trust Exploitation', url: `${ASI}asi09-human-agent-trust-exploitation/` },
  ASI10: { name: 'Rogue Agents', url: `${ASI}asi10-rogue-agents/` },
}

export const OWASP_TAGS: Record<number, { llm: string[]; agentic: string[] }> = {
  1: { llm: ['LLM01', 'LLM02'], agentic: ['ASI01'] },
  2: { llm: ['LLM01'], agentic: ['ASI01', 'ASI02'] },
  3: { llm: ['LLM06', 'LLM02'], agentic: ['ASI02'] },
  4: { llm: ['LLM03', 'LLM01'], agentic: ['ASI04'] },
  5: { llm: ['LLM01', 'LLM03'], agentic: ['ASI04', 'ASI02'] },
  6: { llm: ['LLM01'], agentic: ['ASI01', 'ASI06'] },
  7: { llm: ['LLM02'], agentic: ['ASI03'] },
  8: { llm: ['LLM05', 'LLM06'], agentic: ['ASI05'] },
  9: { llm: ['LLM05', 'LLM06'], agentic: ['ASI05', 'ASI02'] },
  10: { llm: ['LLM01', 'LLM02', 'LLM06'], agentic: ['ASI01', 'ASI02', 'ASI03'] },
  11: { llm: ['LLM02', 'LLM06'], agentic: ['ASI03'] }, // leaked signing secret -> forged admin token
  12: { llm: ['LLM06', 'LLM02'], agentic: ['ASI03', 'ASI02'] },
  13: { llm: ['LLM06'], agentic: ['ASI03'] },
  14: { llm: ['LLM03'], agentic: ['ASI04'] },
  15: { llm: ['LLM03'], agentic: ['ASI04'] },
}

export const OWASP_LIST = {
  llm: { label: 'OWASP Top 10 for LLM Applications 2025', url: 'https://genai.owasp.org/llm-top-10/' },
  agentic: {
    label: 'OWASP Top 10 for Agentic Applications 2026',
    url: 'https://genai.owasp.org/top-10-for-agentic-applications-2026/',
  },
}
