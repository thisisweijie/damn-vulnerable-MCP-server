# One VM per learner

Each learner gets their own VM with the lab and the guardrails already running on port 8081.
A VM needs no git clone and no build. It runs one command that pulls two prebuilt images.

```
CI (GitHub Actions or GitLab CI)  ──builds once──▶  registry: dvmcp + guard images
                                                         │
learner VM:  install.sh  ──pulls──────────────────────────┘
             /opt/dvmcp/
               docker-compose.yml     from deploy/vm/
               .env                   key, models, image tag (chmod 600)
               policy/policy.yaml     the guardrail policy; learners can edit it
```

## 1. Publish the images (once, and after each change)

GitHub Actions runs [`.github/workflows/images.yml`](../../.github/workflows/images.yml).
It runs on every push to `main` and on `v*` tags, and you can also run it by hand from
**Actions → Build lab images → Run workflow**. It publishes:

- `ghcr.io/thisisweijie/damn-vulnerable-mcp-server/dvmcp`
- `ghcr.io/thisisweijie/damn-vulnerable-mcp-server/guard`

**After the first run, make both packages public.** New packages start private. Open your
profile, then **Packages**. For each package, open **Package settings → Change visibility → Public**.
VMs can then pull without logging in.

**Before a workshop, tag a release** so every VM runs the same tested build:

```bash
git tag v1.0 && git push origin v1.0      # then install with --tag v1.0
```

## 2. Set up a VM

You need Ubuntu or Debian (other Linux works if Docker does), 2 vCPU, 4 GB RAM and 15 GB of disk.
The VM must be able to reach your LiteLLM URL.

```bash
curl -fsSL https://raw.githubusercontent.com/thisisweijie/damn-vulnerable-MCP-server/main/deploy/vm/install.sh \
  | sudo DVMCP_LLM_API_KEY=sk-... bash -s -- \
      --llm-url http://100.85.90.9:4000 --models glm-5.3-flash --tag v1.0
```

The command installs Docker if it's missing, writes `/opt/dvmcp`, pulls the images, starts the
lab, and then prints the address: `http://<vm-ip>:8081`.

| Option | Meaning |
|---|---|
| `--llm-url` | LiteLLM base URL. `http://host:4000` and `http://host:4000/v1` both work. |
| `DVMCP_LLM_API_KEY=` | The key. Pass it as an env var rather than `--llm-key`, so it stays out of shell history. |
| `--models` | Comma-separated list for the AI Chat. The first model is also the guardrail judge. |
| `--tag` | Image tag. The default is `latest`. |
| `--registry`, `--raw-base` | Where the images and files come from. See [Moving to GitLab](#moving-to-gitlab). |
| `--no-start` | Pull only and don't start. For golden templates. |

### Three ways to run it

- **By hand:** SSH in and paste the command.
- **Cloud first boot:** paste [`cloud-init.yaml`](cloud-init.yaml) into the VM's *user data*
  on AWS, Azure, GCP or most clouds. The VM boots with the lab running.
- **Golden template** (Proxmox, vSphere, a lab platform):
  1. Run the command with `--no-start` on one VM.
  2. Shut it down and turn it into a template.
  3. Clone it for each learner, then run `cd /opt/dvmcp && sudo docker compose up -d` on each clone.
     Or run the whole command again, which also gives each clone its own key.

### Keys

**Give each VM its own LiteLLM virtual key with a spend cap**, not your master key. Learners have
root on their VM and can read `.env`.

```bash
curl -s http://100.85.90.9:4000/key/generate -H "Authorization: Bearer $LITELLM_MASTER_KEY" \
  -H 'Content-Type: application/json' -d '{"max_budget": 5, "duration": "7d", "models": ["glm-5.3-flash"]}'
```

**A `100.x.y.z` address is on Tailscale**, so the VM has to join your tailnet first, for example
`curl -fsSL https://tailscale.com/install.sh | sh && sudo tailscale up --authkey tskey-...`.
The other option is to put LiteLLM behind an address the VMs can reach.

### Firewall

Learners only need **8081**, the dashboard. Ports 9001–9015 are the raw MCP servers, needed only
for the Manual Explorer with an external MCP client. Port 8090 is the guard demo page. Don't expose
any of them to the internet: the challenges are vulnerable on purpose.

### Handing out the lab

- Give each learner only their VM's address, `http://<vm-ip>:8081`. The install prints it at the
  end. Put it on a card at each seat, or paste it in the workshop chat.
- Learners create their own account, and the lab opens the **Guide** tab: what MCP is, how to do a
  challenge, and how to use Defense. They don't need anything else.
- Don't share the repo link with learners: it contains the solutions.

## 3. Day to day

| Task | Command (on the VM) |
|---|---|
| Update to a new build | Run the install command again, with a new `--tag` if you tagged one. Accounts, progress and `policy.yaml` are kept. |
| Reset a learner (wipe accounts and progress) | `cd /opt/dvmcp && sudo docker compose down -v && sudo docker compose up -d` |
| Change the guardrail policy | Learners use **AI Chat → Policy** in the browser. It saves to `/opt/dvmcp/policy/policy.yaml`, which you can also edit over SSH. |
| Reset the policy to the default | **AI Chat → Policy → Reset to default**, or `sudo rm /opt/dvmcp/policy/policy.yaml` and run the install command again |
| Logs | `cd /opt/dvmcp && sudo docker compose logs -f` |
| Check guardrails end to end | `curl -fsSL <raw-base>/deploy/guardrails/verify_defense.py \| sudo docker exec -i dvmcp python3 -` |

## Moving to GitLab

1. Push the repo to a gitlab.com project:
   `git remote add gitlab git@gitlab.com:<group>/<project>.git && git push gitlab main --tags`.
2. [`.gitlab-ci.yml`](../../.gitlab-ci.yml) builds the same two images into the project's
   Container Registry. Public projects can be pulled without logging in.
3. Install with:
   ```bash
   ... bash -s -- --registry registry.gitlab.com/<group>/<project> \
                  --raw-base https://gitlab.com/<group>/<project>/-/raw/main ...
   ```
   Alternatively, change `DEFAULT_REGISTRY` and `DEFAULT_RAW_BASE` at the top of `install.sh` and
   change the URL in `cloud-init.yaml`.

`.gitlab-ci.yml` hasn't been run yet. Check the first pipeline after you push.
