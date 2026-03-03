import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import type { McpServer } from "./config.js";

type JsonRpcReq = { jsonrpc: "2.0"; id: number; method: string; params?: any };
type JsonRpcRes = { jsonrpc: "2.0"; id: number; result?: any; error?: any };

function nowMs() {
  return Date.now();
}

export async function checkMcpServer(
  server: McpServer,
  timeoutMs = 4000
): Promise<{ ok: boolean; detail: string; latencyMs?: number }> {
  const start = nowMs();
  try {
    if (server.type === "sse") {
      const res = await checkMcpSse(server.url, timeoutMs);
      return { ...res, latencyMs: nowMs() - start };
    } else {
      const res = await checkMcpStdio(server.command, server.args ?? [], timeoutMs);
      return { ...res, latencyMs: nowMs() - start };
    }
  } catch (e: any) {
    return { ok: false, detail: e?.message ?? String(e), latencyMs: nowMs() - start };
  }
}

async function checkMcpSse(url: string, timeoutMs: number): Promise<{ ok: boolean; detail: string }> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);

  try {
    const r = await fetch(url, {
      method: "GET",
      signal: ctrl.signal,
      headers: { Accept: "text/event-stream" }
    });

    const ct = r.headers.get("content-type") ?? "";
    if (!r.ok) return { ok: false, detail: `HTTP ${r.status} from SSE endpoint` };

    const reader = r.body?.getReader();
    if (!reader) return { ok: false, detail: "No response body from SSE endpoint" };

    const { value } = await Promise.race([
      reader.read(),
      delay(timeoutMs).then(() => ({ value: null as any }))
    ]);

    if (!value) return { ok: false, detail: "SSE endpoint connected but no data received (timeout)" };

    const text = new TextDecoder().decode(value);

    if (!ct.includes("text/event-stream")) {
      // Not fatal; some servers are lax with headers.
      // We'll still accept if we got data.
    }

    if (text.includes("data:") || text.includes("event:") || text.trim().length > 0) {
      return { ok: true, detail: "SSE stream reachable" };
    }
    return { ok: true, detail: "SSE stream reachable (no recognizable framing yet)" };
  } finally {
    clearTimeout(t);
  }
}

async function checkMcpStdio(
  command: string,
  args: string[],
  timeoutMs: number
): Promise<{ ok: boolean; detail: string }> {
  return new Promise((resolve) => {
    const child = spawn(command, args, { stdio: ["pipe", "pipe", "pipe"] });

    let settled = false;
    const finish = (ok: boolean, detail: string) => {
      if (settled) return;
      settled = true;
      try {
        child.kill();
      } catch {}
      resolve({ ok, detail });
    };

    const timer = setTimeout(() => finish(false, "stdio server timeout"), timeoutMs);

    let stdoutBuf = "";
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      stdoutBuf += chunk;
      const lines = stdoutBuf.split("\n");
      for (let i = 0; i < lines.length - 1; i++) {
        const line = lines[i].trim();
        if (!line) continue;
        try {
          const msg = JSON.parse(line) as JsonRpcRes;
          if (msg.jsonrpc === "2.0" && typeof msg.id === "number") {
            clearTimeout(timer);
            finish(true, "stdio MCP responded to initialize");
            return;
          }
        } catch {
          // keep buffering
        }
      }
      stdoutBuf = lines[lines.length - 1];
    });

    child.on("error", (e) => {
      clearTimeout(timer);
      finish(false, `spawn error: ${e.message}`);
    });

    const init: JsonRpcReq = {
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2024-11-05",
        capabilities: {},
        clientInfo: { name: "switchboard-doctor", version: "0.1.0" }
      }
    };

    child.stdin.write(JSON.stringify(init) + "\n");
  });
}
