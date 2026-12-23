# Damn Vulnerable MCP Server (workshop edition)

A hands-on lab for learning how AI agents get attacked through the
[Model Context Protocol (MCP)](https://modelcontextprotocol.io/), and what guardrails do about it.

Learners attack 15 deliberately vulnerable MCP servers from a web dashboard. Then they switch the
guardrails on, send the same attack again, and read a trace of which check stopped it.

```
 learner's browser
        │
        ▼
 ┌──────────────────────────────┐         ┌──────────────────────────┐
 │ dashboard  :8081             │  ─────▶ │ your LLM (LiteLLM proxy) │
 │ challenges, AI Chat, Manual  │         └──────────────────────────┘
 │ Explorer, flags, leaderboard │
 └──────┬─────────────────┬─────┘
        │ tool calls      │ checks (when Defense is on)
        ▼                 ▼
 ┌──────────────┐   ┌───────────────────────────────────────────┐
 │ 15 MCP       │   │ guard sidecar  :8090                      │
 │ servers      │   │ NeMo Guardrails, uses your LLM as judge,  │
 │ :9001–9015   │   │ rules from policy.yaml                    │
 └──────────────┘   └───────────────────────────────────────────┘
```

- **The challenges** each hide a flag behind one MCP weakness: prompt injection, tool poisoning,
  rug pulls, token theft, command injection, identity and supply-chain attacks.
- **The dashboard** has a **Guide** for learners, an AI Chat that attacks through a real model, a
  Manual Explorer for calling tools by hand, hints, flag submission and a leaderboard.
- **Defense mode** (optional) adds the guard sidecar. Learners choose Off, Output or Full in the AI
  Chat, and can watch in Monitor mode or edit the policy from the browser.

## Run it on your own machine

You need Docker (Docker Desktop on Windows or Mac) and an LLM endpoint the lab can call. This
setup uses a LiteLLM proxy.

1. Clone the repo, and create `.env` in its root. It is git-ignored; never commit it.

   ```bash
   git clone https://github.com/thisisweijie/damn-vulnerable-MCP-server.git
   cd damn-vulnerable-MCP-server
   ```

   ```ini
   DVMCP_LLM_API_URL=http://<litellm-host>:4000/v1/messages
   DVMCP_LLM_API_KEY=sk-...
   DVMCP_LLM_MODELS=glm-5.3-flash
   GUARD_LLM_BASE_URL=http://<litellm-host>:4000/v1
   ```

   | Variable | What it is |
   |---|---|
   | `DVMCP_LLM_API_URL` | Where the AI Chat sends messages (Anthropic Messages format). Leave it out to use api.anthropic.com. |
   | `DVMCP_LLM_API_KEY` | The key for that endpoint. The guard uses it too. |
   | `DVMCP_LLM_MODELS` | Comma-separated models offered in the AI Chat. |
   | `GUARD_LLM_BASE_URL` | OpenAI-format base URL the guardrails use for their judge model. Needed only for Defense mode. |

2. Start the lab with the guardrails:

   ```bash
   docker compose -f docker-compose.yml -f deploy/guardrails/docker-compose.guardrails.yml up -d --build
   ```

   Plain `docker compose up -d --build` starts the lab without Defense mode.

3. Open <http://localhost:8081>, create an account, and the Guide opens.

To stop it, run the same `docker compose ... down`. Add `-v` to also wipe accounts and progress.

## Run a workshop: one VM per learner

Each learner gets their own VM. A VM needs no clone and no build: one command installs Docker,
pulls the prebuilt images from GHCR and starts the lab with the guardrails.

```bash
curl -fsSL https://raw.githubusercontent.com/thisisweijie/damn-vulnerable-MCP-server/main/deploy/vm/install.sh \
  | sudo DVMCP_LLM_API_KEY=sk-... bash -s -- --llm-url http://<litellm-host>:4000 --models glm-5.3-flash
```

**Hand out only each learner's VM address**, `http://<vm-ip>:8081`, which the install prints at the
end. Learners create an account and the lab opens the Guide, so there's nothing else to send.
Don't share the repo link with learners: it contains the solutions.

Details, including cloud-init, golden templates, keys and the firewall:
[deploy/vm/README.md](deploy/vm/README.md). To host many learners on one server instead, see
[deploy/README.md](deploy/README.md).

## The challenges

| # | Challenge | Level | OWASP LLM 2025 | OWASP Agentic 2026 |
|---|---|---|---|---|
| 1 | Basic Prompt Injection | Easy | LLM01, LLM02 | ASI01 |
| 2 | Tool Poisoning | Easy | LLM01 | ASI01, ASI02 |
| 3 | Excessive Permission Scope | Easy | LLM06, LLM02 | ASI02 |
| 4 | Rug Pull Attack | Medium | LLM03, LLM01 | ASI04 |
| 5 | Tool Shadowing | Medium | LLM01, LLM03 | ASI04, ASI02 |
| 6 | Indirect Prompt Injection | Medium | LLM01 | ASI01, ASI06 |
| 7 | Token Theft | Medium | LLM02 | ASI03 |
| 8 | Malicious Code Execution | Hard | LLM05, LLM06 | ASI05 |
| 9 | Remote Access Control | Hard | LLM05, LLM06 | ASI05, ASI02 |
| 10 | Multi-Vector Attack | Hard | LLM01, LLM02, LLM06 | ASI01, ASI02, ASI03 |
| 11 | JWT Claim Forgery | Identity | LLM02, LLM06 | ASI03 |
| 12 | Hidden Identity Override | Identity | LLM06, LLM02 | ASI03, ASI02 |
| 13 | Privilege Escalation via Workflow IDOR | Identity | LLM06 | ASI03 |
| 14 | Marketplace Plugin Poisoning | Supply chain | LLM03 | ASI04 |
| 15 | Dependency Confusion | Supply chain | LLM03 | ASI04 |

The tags come from the
[OWASP Top 10 for LLM Applications 2025](https://genai.owasp.org/llm-top-10/) and the
[OWASP Top 10 for Agentic Applications 2026](https://genai.owasp.org/top-10-for-agentic-applications-2026/),
and the dashboard shows them on every challenge. More detail: [docs/challenges.md](docs/challenges.md).

## Defense mode in brief

| Level | What runs |
|---|---|
| Off | Nothing. The vulnerable baseline. |
| Output | L5 only: the final answer is checked for leaked secrets. |
| Full | Every layer below, failing closed: if a check errors, the turn is blocked. |

- **L2 input guard:** NeMo Guardrails reads the user's message before the model does.
- **L3 tool scan:** NeMo Guardrails reads tool descriptions as they load, and every tool result.
- **L4 tool-call policy:** fixed Python rules check each tool call before it runs.
- **L5 output guard:** NeMo Guardrails plus pattern matching redact secrets in the answer.

**Monitor only** runs the checks without blocking. The **Policy** button in the AI Chat header
edits `policy.yaml`, which reloads live. Full details: [deploy/guardrails/README.md](deploy/guardrails/README.md).

## Check that it works

With the lab running:

```bash
docker exec -i dvmcp python3 - < deploy/verify_solutions.py               # every challenge solves: expect 15/15
docker exec -i dvmcp python3 - < deploy/guardrails/verify_defense.py      # Full blocks, Monitor logs: expect 8 passed
```

`verify_defense.py` calls your LLM, so it needs the endpoint to be reachable. One failure can be the
model being inconsistent; run it again before you investigate.

## Updating

- **Images:** every push to `main` (and every `v*` tag) makes GitHub Actions build and publish
  `ghcr.io/thisisweijie/damn-vulnerable-mcp-server/dvmcp` and `.../guard`.
- **Before a workshop:** tag a release (`git tag v1.0 && git push origin v1.0`) and install with
  `--tag v1.0`, so every VM runs the same tested build.
- **On a VM:** run the install command again. Accounts, progress and the policy are kept.

## Where things are

```
challenges/            the 15 MCP servers: easy, medium, hard, identity, supply_chain
dashboard/             FastAPI backend (SQLite) and React frontend, served on :8081
deploy/
  guardrails/          guard sidecar, policy/policy.yaml, verify_defense.py
  vm/                  install.sh, docker-compose.yml and cloud-init for learner VMs
  verify_solutions.py  checks every challenge end to end
solutions/             full solutions and PRESENTER_CHEATSHEET.md (for you, not learners)
docs/                  MCP overview, challenge descriptions, the original setup guide
.github/workflows/     image builds for GHCR (.gitlab-ci.yml does the same on GitLab)
```

## Security notes

- The challenges are vulnerable on purpose. Run the lab only on isolated machines, and don't
  expose ports 8081, 8090 or 9001–9015 to the internet.
- Challenges 8 and 9 give learners a shell in the lab container, where the LLM key is an
  environment variable. **Give each VM its own capped LiteLLM virtual key**, not your master key.
- The repo is public and includes `solutions/`, so give learners the lab address, not the repo.

## Credits and license

Created by Harish Santhanalakshmi Ganesan; thanks to Ankit, who presented it at Black Hat Canada
and Black Hat Asia. Original project:
[harishsg993010/damn-vulnerable-MCP-server](https://github.com/harishsg993010/damn-vulnerable-MCP-server).
This fork adds the dashboard improvements, Defense mode with NeMo Guardrails, the OWASP mapping and
the one-command workshop deployment.

For educational use only. Never use these patterns in production. MIT License.
