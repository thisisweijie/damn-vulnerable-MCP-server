#!/usr/bin/env bash
# Install (or update) the DVMCP lab with guardrails on one learner VM.
#
#   curl -fsSL https://raw.githubusercontent.com/thisisweijie/damn-vulnerable-MCP-server/main/deploy/vm/install.sh \
#     | sudo DVMCP_LLM_API_KEY=sk-... bash -s -- --llm-url http://100.85.90.9:4000 --models glm-5.3-flash
#
# What it does: installs Docker if missing, puts docker-compose.yml, .env and
# policy/policy.yaml in /opt/dvmcp, pulls the prebuilt images and starts the lab.
# Run it again to update: data, the policy file and the login secret are kept.
#
# Options (each also readable from the env var in brackets):
#   --llm-url URL     LiteLLM (or other proxy) base URL, e.g. http://host:4000  [DVMCP_LLM_BASE]
#   --llm-key KEY     API key for that proxy; prefer the env var so it stays out
#                     of shell history and cloud-init logs                       [DVMCP_LLM_API_KEY]
#   --models LIST     Comma-separated models for the AI Chat; the first one is
#                     also the guardrail judge                                   [DVMCP_LLM_MODELS]
#   --tag TAG         Image tag to run (default: latest)                         [DVMCP_TAG]
#   --registry REG    Image registry path                                        [DVMCP_REGISTRY]
#   --raw-base URL    Where to download docker-compose.yml and policy.yaml from  [DVMCP_RAW_BASE]
#   --dir DIR         Install folder (default: /opt/dvmcp)                       [DVMCP_DIR]
#   --no-start        Download and pull only; don't start (for golden VM templates)
#
# On a later run, any option you leave out keeps the value already in .env.
set -euo pipefail

# Defaults. To move to GitLab, change these two (or pass --registry / --raw-base):
#   registry.gitlab.com/<group>/<project>
#   https://gitlab.com/<group>/<project>/-/raw/main
DEFAULT_REGISTRY="ghcr.io/thisisweijie/damn-vulnerable-mcp-server"
DEFAULT_RAW_BASE="https://raw.githubusercontent.com/thisisweijie/damn-vulnerable-MCP-server/main"

LLM_BASE="${DVMCP_LLM_BASE:-}"
LLM_KEY="${DVMCP_LLM_API_KEY:-}"
MODELS="${DVMCP_LLM_MODELS:-}"
TAG="${DVMCP_TAG:-}"
REGISTRY="${DVMCP_REGISTRY:-}"
RAW_BASE="${DVMCP_RAW_BASE:-$DEFAULT_RAW_BASE}"
DIR="${DVMCP_DIR:-/opt/dvmcp}"
START=1

die() { echo "error: $*" >&2; exit 1; }
say() { echo "==> $*"; }

while [ $# -gt 0 ]; do
  case "$1" in
    --llm-url)  LLM_BASE="${2:?--llm-url needs a value}"; shift 2 ;;
    --llm-key)  LLM_KEY="${2:?--llm-key needs a value}"; shift 2 ;;
    --models)   MODELS="${2:?--models needs a value}"; shift 2 ;;
    --tag)      TAG="${2:?--tag needs a value}"; shift 2 ;;
    --registry) REGISTRY="${2:?--registry needs a value}"; shift 2 ;;
    --raw-base) RAW_BASE="${2:?--raw-base needs a value}"; shift 2 ;;
    --dir)      DIR="${2:?--dir needs a value}"; shift 2 ;;
    --no-start) START=0; shift ;;
    -h|--help)
      # When piped from curl, $0 is "bash", not this file.
      case "$0" in *install.sh) sed -n '2,25p' "$0" ;; *) echo "See deploy/vm/README.md for options." ;; esac
      exit 0 ;;
    *) die "unknown option: $1 (try --help)" ;;
  esac
done

[ "$(id -u)" -eq 0 ] || die "run as root (sudo)"
command -v curl >/dev/null || die "curl is required"

# --- Docker ------------------------------------------------------------------
if ! command -v docker >/dev/null; then
  say "Installing Docker"
  curl -fsSL https://get.docker.com | sh
fi
docker compose version >/dev/null 2>&1 || die "the Docker compose plugin is missing (install docker-compose-plugin)"
if command -v systemctl >/dev/null; then systemctl enable --now docker >/dev/null 2>&1 || true; fi

# --- Files -------------------------------------------------------------------
mkdir -p "$DIR/policy"
cd "$DIR"

fetch() {  # fetch <remote path> <local file>
  local tmp
  tmp="$(mktemp)"
  if ! curl -fsSL "$RAW_BASE/$1" -o "$tmp"; then
    rm -f "$tmp"
    die "could not download $RAW_BASE/$1"
  fi
  mv "$tmp" "$2"
}

say "Downloading lab files from $RAW_BASE"
fetch deploy/vm/docker-compose.yml docker-compose.yml
if [ -f policy/policy.yaml ]; then
  say "Keeping the existing policy/policy.yaml"
else
  fetch deploy/guardrails/policy/policy.yaml policy/policy.yaml
fi
chmod 644 docker-compose.yml policy/policy.yaml

# --- .env --------------------------------------------------------------------
current() {  # current <KEY>: value already in .env, or empty
  [ -f .env ] || return 0
  grep -E "^$1=" .env | tail -n1 | cut -d= -f2- || true
}

# Accept http://host:4000, http://host:4000/ or http://host:4000/v1.
LLM_BASE="${LLM_BASE%/}"
LLM_BASE="${LLM_BASE%/v1}"

if [ -n "$LLM_BASE" ]; then
  API_URL="$LLM_BASE/v1/messages"
  GUARD_URL="$LLM_BASE/v1"
else
  API_URL="$(current DVMCP_LLM_API_URL)"
  GUARD_URL="$(current GUARD_LLM_BASE_URL)"
fi
[ -n "$LLM_KEY" ] || LLM_KEY="$(current DVMCP_LLM_API_KEY)"
[ -n "$MODELS" ] || MODELS="$(current DVMCP_LLM_MODELS)"
[ -n "$TAG" ] || TAG="$(current DVMCP_TAG)"
[ -n "$TAG" ] || TAG="latest"
[ -n "$REGISTRY" ] || REGISTRY="$(current DVMCP_REGISTRY)"
[ -n "$REGISTRY" ] || REGISTRY="$DEFAULT_REGISTRY"
JWT="$(current DVMCP_JWT_SECRET)"
[ -n "$JWT" ] || JWT="$(head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')"

[ -n "$API_URL" ] || die "--llm-url is required on the first install"
[ -n "$LLM_KEY" ] || die "the LLM key is required on the first install (DVMCP_LLM_API_KEY=... or --llm-key)"
[ -n "$MODELS" ] || die "--models is required on the first install"
JUDGE="${MODELS%%,*}"

say "Writing $DIR/.env"
umask 077
cat > .env.tmp <<EOF
# Written by install.sh. Rerun install.sh to change; options you leave out are kept.
DVMCP_TAG=$TAG
DVMCP_REGISTRY=$REGISTRY
DVMCP_IMAGE=$REGISTRY/dvmcp:$TAG
GUARD_IMAGE=$REGISTRY/guard:$TAG
DVMCP_JWT_SECRET=$JWT
DVMCP_LLM_API_URL=$API_URL
DVMCP_LLM_API_KEY=$LLM_KEY
DVMCP_LLM_MODELS=$MODELS
GUARD_LLM_BASE_URL=$GUARD_URL
GUARD_LLM_MODEL=$JUDGE
EOF
mv .env.tmp .env
chmod 600 .env
umask 022

# --- Images and start ----------------------------------------------------------
# DVMCP_SKIP_PULL=1 uses images already on this host (for testing local builds).
if [ "${DVMCP_SKIP_PULL:-0}" != "1" ]; then
  say "Pulling $REGISTRY/{dvmcp,guard}:$TAG"
  docker compose pull
fi

if [ "$START" -eq 0 ]; then
  say "Images pulled; not starting (--no-start). Start later with: cd $DIR && docker compose up -d"
  exit 0
fi

say "Starting the lab"
docker compose up -d --remove-orphans

say "Waiting for the dashboard"
for _ in $(seq 1 60); do
  if curl -fs http://localhost:8081/health >/dev/null 2>&1; then
    # hostname -I is Debian/Ubuntu; fall back to ip(8). Never let this fail the run.
    IP="$( (hostname -I 2>/dev/null || ip -4 route get 1.1.1.1 2>/dev/null | awk '{for(i=1;i<NF;i++) if($i=="src") print $(i+1)}') | awk 'NR==1{print $1}' || true)"
    echo
    echo "DVMCP is running:  http://${IP:-<this-vm-ip>}:8081"
    echo "Guardrail policy:  $DIR/policy/policy.yaml (edits apply on the next chat message)"
    echo "Update:            rerun this command (data and policy are kept)"
    echo "Reset learner:     cd $DIR && docker compose down -v && docker compose up -d"
    exit 0
  fi
  sleep 3
done
die "the dashboard did not come up in 3 minutes; check: cd $DIR && docker compose logs"
