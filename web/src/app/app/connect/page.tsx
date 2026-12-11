"use client";

import { useEffect, useState } from "react";

export default function ConnectPage() {
  const [origin, setOrigin] = useState("https://your-app.vercel.app");

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const mcpJson = `{
  "mcpServers": {
    "leads-crm": {
      "url": "${origin}/api/mcp",
      "headers": {
        "Authorization": "Bearer lcrm_YOUR_KEY"
      }
    }
  }
}`;

  const curl = `curl -s ${origin}/api/v1/due \\
  -H "Authorization: Bearer lcrm_YOUR_KEY"`;

  return (
    <section className="stack" style={{ maxWidth: 800 }}>
      <div className="card-form" style={{ maxWidth: "100%" }}>
        <h2>Connect Claude / Grok / ChatGPT</h2>
        <p className="muted">
          Create a key under <strong>AI keys</strong>, then point each tool at this CRM.
          All tools share the same workspace — you no longer care which AI found the lead.
        </p>
      </div>

      <div className="panel detail">
        <h2>1. MCP (Claude Desktop / Cowork, Cursor, Grok)</h2>
        <p className="muted">
          Add this to your MCP config. Replace the key with one from AI keys.
        </p>
        <pre className="mono" style={{ whiteSpace: "pre-wrap" }}>
          {mcpJson}
        </pre>
      </div>

      <div className="panel detail">
        <h2>2. Claude skill</h2>
        <p className="muted">
          Install the updated <span className="mono">leads-crm</span> skill from this
          repo. It tells Claude to use the MCP tools (or the REST API below) instead of
          the old in-Claude artifact database.
        </p>
      </div>

      <div className="panel detail">
        <h2>3. REST (ChatGPT Actions / any HTTP client)</h2>
        <p className="muted">
          OpenAPI lives at <span className="mono">{origin}/openapi.yaml</span>. Slim
          intent endpoints: <span className="mono">/api/v1/due</span>,{" "}
          <span className="mono">find</span>, <span className="mono">leads</span>,{" "}
          <span className="mono">plan</span>, <span className="mono">mark-sent</span>,{" "}
          <span className="mono">log</span>.
        </p>
        <pre className="mono" style={{ whiteSpace: "pre-wrap" }}>
          {curl}
        </pre>
      </div>
    </section>
  );
}
