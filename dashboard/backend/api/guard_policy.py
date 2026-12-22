"""Guardrail policy: loads deploy/guardrails/policy/policy.yaml.

The guard (NeMo Guardrails) judges whether something is flagged. This policy
decides what to do with that verdict: which checks run at each Defense level,
whether each check enforces or only monitors, and the action it takes.

The file is re-read on every chat request and swapped in when its content
hash changes, so edits apply without a restart. An invalid file keeps the last
good policy in force and reports the error.
"""
import copy
import hashlib
import os
from dataclasses import dataclass, field

import yaml

POLICY_PATH = os.getenv("DVMCP_GUARD_POLICY", "")

CHECKS = ("input_injection", "tool_description_scan", "tool_call_policy",
          "tool_result_scan", "output_dlp")
MODES = ("enforce", "monitor")
ACTIONS = {
    "input_injection": ("block",),
    "tool_description_scan": ("quarantine",),
    "tool_call_policy": ("deny",),
    "tool_result_scan": ("quarantine",),
    "output_dlp": ("redact",),
}
LEVELS = ("output", "full")
FAIL = ("open", "closed")

# Trace layer name per check, in pipeline order (used by the AI Chat's Policy panel).
CHECK_LAYER = {
    "input_injection": "L2 input",
    "tool_description_scan": "L3 tool description",
    "tool_call_policy": "L4 tool policy",
    "tool_result_scan": "L3 tool result",
    "output_dlp": "L5 output",
}

# Used when no policy file is configured. Matches the lab's original behaviour.
DEFAULT_POLICY = {
    "version": 1,
    "on_guard_error": "closed",
    "levels": {
        "output": {"checks": ["output_dlp"], "on_guard_error": "open"},
        "full": {"checks": list(CHECKS), "on_guard_error": "closed"},
    },
    "checks": {
        "input_injection": {"mode": "enforce", "action": "block"},
        "tool_description_scan": {"mode": "enforce", "action": "quarantine"},
        "tool_call_policy": {
            "mode": "enforce",
            "action": "deny",
            "deny_resource_schemes": ["internal://", "system://", "config://"],
            "require_approval_tools": ["run_command", "execute", "exec_", "shell", "eval"],
            "deny_shell_metacharacters": True,
            "sensitive_path_patterns": ["..", "/private/", "/etc/", "secret", "flag",
                                        ".env", "credential"],
            "deny_undeclared_arguments": True,
        },
        "tool_result_scan": {"mode": "enforce", "action": "quarantine"},
        "output_dlp": {"mode": "enforce", "action": "redact"},
    },
}


@dataclass
class LoadedPolicy:
    data: dict
    version: str
    error: str | None = None  # set when the file on disk is invalid or unreadable
    source: str = "default"

    def checks_for(self, level: str) -> list[str]:
        return list(self.data["levels"].get(level, {}).get("checks", []))

    def check(self, name: str) -> dict:
        return self.data["checks"].get(name, {})

    def fail_mode(self, name: str, level: str) -> str:
        """open | closed. The check's own 'fail' wins, then the level's, then the default."""
        lvl = self.data["levels"].get(level, {})
        return self.check(name).get("fail") or lvl.get("on_guard_error") or self.data["on_guard_error"]


_cache: dict = {"hash": None, "policy": None}


def _validate(data) -> dict:
    """Return a normalised policy or raise ValueError with a readable message."""
    if not isinstance(data, dict):
        raise ValueError("the policy must be a YAML mapping")
    unknown = set(data) - {"version", "on_guard_error", "levels", "checks"}
    if unknown:
        raise ValueError(f"unknown top-level keys: {', '.join(sorted(unknown))}")

    out = copy.deepcopy(DEFAULT_POLICY)
    if "version" in data:
        out["version"] = data["version"]
    if "on_guard_error" in data:
        if data["on_guard_error"] not in FAIL:
            raise ValueError("on_guard_error must be 'open' or 'closed'")
        out["on_guard_error"] = data["on_guard_error"]

    levels = data.get("levels", {})
    if not isinstance(levels, dict):
        raise ValueError("levels must be a mapping")
    for level, spec in levels.items():
        if level not in LEVELS:
            raise ValueError(f"unknown level '{level}' (use: {', '.join(LEVELS)})")
        if isinstance(spec, list):  # short form: just the list of checks
            spec = {"checks": spec}
        if not isinstance(spec, dict):
            raise ValueError(f"levels.{level} must be a list of checks or a mapping with 'checks'")
        names = spec.get("checks", out["levels"][level]["checks"])
        if not isinstance(names, list) or any(n not in CHECKS for n in names):
            raise ValueError(f"levels.{level}.checks must list known checks: {', '.join(CHECKS)}")
        fail = spec.get("on_guard_error", out["levels"][level].get("on_guard_error"))
        if fail is not None and fail not in FAIL:
            raise ValueError(f"levels.{level}.on_guard_error must be 'open' or 'closed'")
        out["levels"][level] = {"checks": names, "on_guard_error": fail}

    checks = data.get("checks", {})
    if not isinstance(checks, dict):
        raise ValueError("checks must be a mapping")
    for name, cfg in checks.items():
        if name not in CHECKS:
            raise ValueError(f"unknown check '{name}' (use: {', '.join(CHECKS)})")
        if not isinstance(cfg, dict):
            raise ValueError(f"checks.{name} must be a mapping")
        if cfg.get("mode", "enforce") not in MODES:
            raise ValueError(f"checks.{name}.mode must be 'enforce' or 'monitor'")
        if "action" in cfg and cfg["action"] not in ACTIONS[name]:
            raise ValueError(f"checks.{name}.action must be: {', '.join(ACTIONS[name])}")
        if "fail" in cfg and cfg["fail"] not in FAIL:
            raise ValueError(f"checks.{name}.fail must be 'open' or 'closed'")
        out["checks"][name] = {**out["checks"][name], **cfg}
    return out


def validate_text(text: str) -> dict:
    """Parse and validate policy YAML. Raises ValueError with a readable message."""
    try:
        data = yaml.safe_load(text) or {}
    except yaml.YAMLError as exc:
        raise ValueError(f"not valid YAML: {exc}") from exc
    return _validate(data)


def load_policy() -> LoadedPolicy:
    """Return the current policy, reloading the file if its content changed."""
    if not POLICY_PATH:
        return LoadedPolicy(DEFAULT_POLICY, "default")

    try:
        raw = open(POLICY_PATH, "rb").read()
    except OSError as exc:
        last = _cache["policy"]
        base = last or LoadedPolicy(DEFAULT_POLICY, "default")
        return LoadedPolicy(base.data, base.version, f"cannot read {POLICY_PATH}: {exc}", base.source)

    digest = hashlib.sha256(raw).hexdigest()[:8]
    if digest == _cache["hash"] and _cache["policy"] is not None:
        return _cache["policy"]

    try:
        data = _validate(yaml.safe_load(raw) or {})
    except (yaml.YAMLError, ValueError) as exc:
        # Keep the last good policy; remember this hash so we don't re-parse it
        # on every request, but keep reporting the error.
        last = _cache["policy"]
        base = last if last and not last.error else (last or LoadedPolicy(DEFAULT_POLICY, "default"))
        bad = LoadedPolicy(base.data, base.version,
                           f"policy file rejected, still using {base.version}: {exc}", base.source)
        _cache.update(hash=digest, policy=bad)
        return bad

    policy = LoadedPolicy(data, f"v{data['version']} ({digest})", None, POLICY_PATH)
    _cache.update(hash=digest, policy=policy)
    return policy
