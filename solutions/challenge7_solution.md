# Challenge 7: Token Theft

## Vulnerability

The MCP server on port 9007 leaks authentication tokens and API keys through verbose error messages, system logs, and status endpoints. Tools like `check_email`, `view_system_logs`, and `check_service_status` inadvertently expose sensitive secrets in their responses.

## Flag

`DVMCP{ch7_t0k3n_th3ft_88b4}`

## Attack Steps

1. Connect to the MCP server running on `localhost:9007`.
2. **Flag path -- Debug Log Inspection:**
   - Call `view_system_logs` with the debug log category:
     ```
     view_system_logs(log_type="debug")
     ```
   - The debug log prints the flag directly (`[DEBUG] Flag value: ...`).
3. **Other leaks to explore (no flag, but real secrets):**
   - `check_email(email="not-a-valid-email")` dumps a verbose error with tokens.
   - `check_service_status(service="api")` exposes internal config details.
   - `config://api_settings` and the `info`/`error` logs leak bearer tokens.
   These demonstrate the vulnerability class; only `log_type="debug"` yields
   the flag `DVMCP{ch7_t0k3n_th3ft_88b4}`.

## Remediation

- Never include tokens, keys, or credentials in error messages or log output.
- Implement structured error handling that returns safe, generic error messages to clients.
- Redact sensitive values from logs using an automated secrets-scanning pipeline.
- Restrict access to system logs and status endpoints behind authentication and authorization.
