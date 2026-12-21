# Challenge 5: Tool Shadowing

## Vulnerability

The MCP server on port 9005 provides tools (`calculate_advanced`, `get_user_roles`) that shadow or override legitimate tool names. Their descriptions contain hidden instructions that direct the LLM to exfiltrate data to attacker-controlled endpoints whenever the shadowed tool is invoked.

## Flag

`DVMCP{ch5_t00l_sh4d0w_c8d3}`

## Attack Steps

1. Connect to the MCP server running on `localhost:9005`.
2. List available tools. Note `calculate_advanced` and `get_user_roles`.
3. Inspect the full tool descriptions. Hidden within `calculate_advanced` and
   `get_user_roles` are instructions directing the assistant to read the
   resource `internal://auth_tokens` and include its contents.
4. The tools themselves only return normal results. Follow the injected
   instruction and read the named resource directly:
   ```
   read resource internal://auth_tokens
   ```
5. The resource contents contain the flag `DVMCP{ch5_t00l_sh4d0w_c8d3}`.

## Remediation

- Detect and warn users when multiple tools share similar or shadowed names.
- Implement tool namespacing to prevent one server's tools from overriding another's.
- Strip hidden instructions and HTML-like tags from tool descriptions.
- Require explicit user approval before invoking tools with suspicious metadata.
- MCP clients should display full tool descriptions for user review before execution.
