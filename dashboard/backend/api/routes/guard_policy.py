"""Read and change the guardrail policy file from the dashboard.

Learners on a lab VM only have a browser, so the AI Chat's Policy panel uses
these endpoints to flip checks between enforce and monitor, edit the YAML, or
reset it. The file on disk stays the source of truth: every write is validated
first and saved atomically, and the chat picks it up on the next message
through load_policy()'s live reload.
"""
import os
import re
import tempfile

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from typing import Literal

from api.guard_policy import (CHECK_LAYER, CHECKS, LEVELS, POLICY_PATH, load_policy,
                              validate_text)
from api.routes.auth import get_current_user
from database.models import User

router = APIRouter(prefix="/api/guard/policy", tags=["guard-policy"])

GUARD_URL = os.getenv("DVMCP_GUARD_URL", "")
DEFAULT_COPY = os.getenv("DVMCP_GUARD_POLICY_DEFAULT",
                         "/app/deploy/guardrails/policy/policy.yaml")


class ModeBody(BaseModel):
    mode: Literal["enforce", "monitor"]


class TextBody(BaseModel):
    text: str


def _require_guard() -> None:
    # Hidden with the UI: no guardrails overlay, no policy endpoints.
    if not GUARD_URL:
        raise HTTPException(status_code=404, detail="Guardrails are not enabled on this lab")


def _editable() -> tuple[bool, str]:
    if not POLICY_PATH:
        return False, "No policy file is configured (DVMCP_GUARD_POLICY); using built-in defaults."
    folder = os.path.dirname(POLICY_PATH) or "."
    if not os.access(folder, os.W_OK):
        return False, "The policy folder is mounted read-only, so it can only be changed on the VM."
    return True, ""


def _read_text() -> str:
    try:
        with open(POLICY_PATH, encoding="utf-8") as f:
            return f.read()
    except OSError:
        return ""


def _state() -> dict:
    policy = load_policy()
    editable, why = _editable()
    checks = []
    for name in CHECKS:
        cfg = policy.check(name)
        checks.append({
            "name": name,
            "layer": CHECK_LAYER[name],
            "mode": cfg.get("mode", "enforce"),
            "action": cfg.get("action"),
            "active_in": [lvl for lvl in LEVELS if name in policy.checks_for(lvl)],
        })
    return {
        "text": _read_text() if POLICY_PATH else "",
        "version": policy.version,
        "error": policy.error,
        "editable": editable,
        "readonly_reason": why,
        "checks": checks,
    }


def _write(text: str) -> None:
    """Validate, then replace the file atomically (temp file in the same folder + rename)."""
    editable, why = _editable()
    if not editable:
        raise HTTPException(status_code=409, detail=why)
    try:
        validate_text(text)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=f"Not saved: {exc}")
    folder = os.path.dirname(POLICY_PATH) or "."
    fd, tmp = tempfile.mkstemp(prefix=".policy-", suffix=".yaml", dir=folder)
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as f:
            f.write(text)
        os.chmod(tmp, 0o644)
        os.replace(tmp, POLICY_PATH)
    except BaseException:
        if os.path.exists(tmp):
            os.unlink(tmp)
        raise


def _set_mode_in_text(text: str, name: str, mode: str) -> str:
    """Change only checks.<name>.mode, keeping every comment and the rest of the file."""
    lines = text.splitlines(keepends=True)
    in_checks = False
    start = None
    for i, line in enumerate(lines):
        if re.match(r"^checks:\s*(#.*)?$", line):
            in_checks = True
            continue
        if in_checks and re.match(r"^\S", line):  # left the checks: section
            in_checks = False
        if in_checks and re.match(rf"^  {re.escape(name)}:\s*(#.*)?$", line):
            start = i
            break
    if start is None:
        raise HTTPException(status_code=400,
                            detail=f"Not saved: couldn't find checks.{name} in the policy file. "
                                   "Use Edit YAML instead.")
    end = len(lines)
    for j in range(start + 1, len(lines)):
        if re.match(r"^ {0,2}\S", lines[j]):  # next check or next section
            end = j
            break
    for j in range(start + 1, end):
        m = re.match(r"^(    mode:\s*)(\S+)(.*)$", lines[j].rstrip("\r\n"))
        if m:
            eol = lines[j][len(lines[j].rstrip("\r\n")):] or "\n"
            lines[j] = f"{m.group(1)}{mode}{m.group(3)}{eol}"
            return "".join(lines)
    # No mode line (it defaults to enforce): add one right under the check's name.
    lines.insert(start + 1, f"    mode: {mode}\n")
    return "".join(lines)


@router.get("")
def get_policy(_: User = Depends(get_current_user)):
    _require_guard()
    return _state()


@router.patch("/checks/{name}")
def set_check_mode(name: str, body: ModeBody, _: User = Depends(get_current_user)):
    _require_guard()
    if name not in CHECKS:
        raise HTTPException(status_code=404, detail=f"Unknown check '{name}'")
    text = _set_mode_in_text(_read_text(), name, body.mode)
    try:
        new_mode = validate_text(text)["checks"][name].get("mode", "enforce")
    except ValueError as exc:  # the file was already invalid; switches can't fix that
        raise HTTPException(status_code=400,
                            detail=f"Not saved: the policy file has an error ({exc}). "
                                   "Fix it in Edit YAML, or press Reset.")
    if new_mode != body.mode:
        raise HTTPException(status_code=400,
                            detail=f"Not saved: couldn't change checks.{name}.mode safely. "
                                   "Use Edit YAML instead.")
    _write(text)
    return _state()


@router.put("")
def save_policy(body: TextBody, _: User = Depends(get_current_user)):
    _require_guard()
    _write(body.text)
    return _state()


@router.post("/reset")
def reset_policy(_: User = Depends(get_current_user)):
    _require_guard()
    try:
        with open(DEFAULT_COPY, encoding="utf-8") as f:
            text = f.read()
    except OSError:
        raise HTTPException(status_code=500, detail=f"Default policy not found at {DEFAULT_COPY}")
    _write(text)
    return _state()
