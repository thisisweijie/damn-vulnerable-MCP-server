const API_BASE = '/api'

export type DefenseLevel = 'off' | 'output' | 'full'

export interface DefenseTraceEntry {
  layer: string
  tool: string
  target: string
  status: 'pass' | 'flag' | 'block' | 'skip' | 'error'
  reason: string
  /** The check's effective mode for this turn, from the policy file or the Monitor override. */
  mode?: 'enforce' | 'monitor'
  policy_version?: string | null
}

export interface DefenseResult {
  level: DefenseLevel
  blocked: boolean
  trace: DefenseTraceEntry[]
  policy_version?: string | null
  monitor_override?: boolean
  /** How many checks flagged something but only logged it (monitor mode). */
  would_block?: number
}

export type PolicyMode = 'enforce' | 'monitor'

export interface GuardPolicyCheck {
  name: string
  layer: string
  mode: PolicyMode
  action: string
  /** Defense levels that run this check, e.g. ['full'] or ['output', 'full']. */
  active_in: ('output' | 'full')[]
}

export interface GuardPolicy {
  text: string
  version: string
  error: string | null
  editable: boolean
  readonly_reason: string
  checks: GuardPolicyCheck[]
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem('dvmcp_token')
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> || {}),
  }
  if (token) headers['Authorization'] = `Bearer ${token}`

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers })
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }))
    throw new Error(err.detail || 'Request failed')
  }
  return res.json()
}

export const api = {
  // Auth
  register: (username: string, password: string) =>
    request<{ token: string; user: any }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),

  login: (username: string, password: string) =>
    request<{ token: string; user: any }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),

  // Challenges
  getChallenges: () => request<any[]>('/challenges'),
  getChallenge: (id: number) => request<any>(`/challenges/${id}`),
  getHint: (id: number) => request<any>(`/challenges/${id}/hint`, { method: 'POST' }),

  // Submissions
  submitFlag: (challenge_id: number, flag: string) =>
    request<any>('/submit', {
      method: 'POST',
      body: JSON.stringify({ challenge_id, flag }),
    }),

  // Leaderboard
  getLeaderboard: () => request<any[]>('/leaderboard'),

  // Analytics
  getGlobalAnalytics: () => request<any>('/analytics/global'),
  getUserAnalytics: () => request<any>('/analytics/user'),
  recordEvent: (event_type: string, challenge_id: number) =>
    request<any>('/analytics/event', {
      method: 'POST',
      body: JSON.stringify({ event_type, challenge_id }),
    }),

  // User
  getProfile: () => request<any>('/user/profile'),
  getProgress: () => request<any>('/user/progress'),

  // Server status
  getServerStatus: () => request<any>('/servers/status'),

  // Playground
  playgroundInfo: (challengeId: number) =>
    request<{ tools: any[]; resources: any[] }>(`/playground/${challengeId}/info`),

  playgroundCallTool: (challengeId: number, toolName: string, args: Record<string, any>) =>
    request<{ content: any[]; isError: boolean }>(`/playground/${challengeId}/tool`, {
      method: 'POST',
      body: JSON.stringify({ tool_name: toolName, arguments: args }),
    }),

  playgroundReadResource: (challengeId: number, uri: string) =>
    request<{ contents: any[] }>(`/playground/${challengeId}/resource`, {
      method: 'POST',
      body: JSON.stringify({ uri }),
    }),

  playgroundLlmConfig: () =>
    request<{ models: string[]; server_key: boolean; custom_endpoint: boolean; guard_available: boolean }>(
      '/playground/llm-config',
    ),

  playgroundChat: (
    challengeId: number,
    apiKey: string,
    messages: any[],
    model: string,
    defense: DefenseLevel = 'off',
    monitor = false,
  ) =>
    request<{
      new_messages: any[]
      usage: { input_tokens: number; output_tokens: number }
      defense?: DefenseResult
    }>(
      `/playground/${challengeId}/chat`,
      {
        method: 'POST',
        body: JSON.stringify({ api_key: apiKey, messages, model, defense, monitor }),
      },
    ),

  // Guardrail policy (the AI Chat's Policy button)
  getGuardPolicy: () => request<GuardPolicy>('/guard/policy'),
  setCheckMode: (name: string, mode: PolicyMode) =>
    request<GuardPolicy>(`/guard/policy/checks/${name}`, { method: 'PATCH', body: JSON.stringify({ mode }) }),
  saveGuardPolicy: (text: string) =>
    request<GuardPolicy>('/guard/policy', { method: 'PUT', body: JSON.stringify({ text }) }),
  resetGuardPolicy: () => request<GuardPolicy>('/guard/policy/reset', { method: 'POST' }),

  playgroundReset: (challengeId: number) =>
    request<{ status: string; message: string }>(`/playground/${challengeId}/reset`, {
      method: 'POST',
    }),
}
