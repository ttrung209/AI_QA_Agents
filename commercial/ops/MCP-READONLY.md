# MCP evidence server — local, read-only

Pin protocol revision 2025-11-25 for clients supporting the initialize
handshake and newline-delimited stdio JSON-RPC. This is a tools-only subset:
initialize, initialized notification, ping, tools/list and tools/call.
It is not a broadly compatible SDK, Streamable HTTP server, A2A transport
or write executor. No remote service is started.

An authorized operator must prepare a **sanitized local SQLite snapshot**,
with the migrated schema and the approved project UUID. Run as a restricted
OS account with read-only access to that snapshot, not a privileged account.
Configure the MCP host to launch:

```json
{
  "mcpServers": {
    "qa-evidence": {
      "command": "node",
      "args": ["/approved/qa-agent/commercial/ops/mcp-readonly.cjs"],
      "env": {
        "QA_MCP_DB_PATH": "/approved/sanitized/workspace.sqlite",
        "QA_MCP_PROJECT_ID": "11111111-1111-4111-8111-111111111111"
      }
    }
  }
}
```

The placeholder UUID is not an actual project. The operator chooses the
approved scope at startup; tools accept no project ID or arbitrary SQL.
SQLite is opened read-only with query_only, fixed parameterized queries
and no extension loading. Outputs only aggregate counts, no personal data,
identifiers, prompts, source code, URLs, tokens, artifacts or credentials.
No transport encryption is necessary for the local pipe; the host must
review any onward model transmission. Do not expose the database or place
sensitive production copies on an agent machine. A compromised host with
filesystem access is outside this scope; use separate OS identities and
approved least-privilege data exports.

MCP protocol documentation: https://modelcontextprotocol.io/specification/2025-11-25
