import fs from "node:fs/promises";
import { loadConfig } from "../lib/config.js";
import { resolvePath } from "../lib/paths.js";
import { defaultStateDir, readState } from "../lib/state.js";
import { checkMcpServer } from "../lib/mcp.js";

async function isJsonFile(p: string) {
  return p.endsWith(".json");
}

async function validateJson(p: string) {
  const raw = await fs.readFile(p, "utf8");
  JSON.parse(raw);
}

export async function doctor(profileName: string | null, opts: { mcp: boolean }) {
  const cwd = process.cwd();
  const { cfg } = await loadConfig(cwd);

  const stateDir = cfg.paths?.stateDir ? resolvePath(cfg.paths.stateDir, cwd) : defaultStateDir();
  const state = await readState(stateDir);

  const chosen = profileName ?? cfg.activeProfile ?? state.activeProfile;
  if (!chosen) throw new Error("No profile provided and no activeProfile set");

  const profile = cfg.profiles[chosen];
  if (!profile) throw new Error(`Unknown profile: ${chosen}`);

  process.stdout.write(`Doctor: profile "${chosen}"\n\n`);

  // Env checks
  const required = profile.env?.required ?? [];
  if (required.length) {
    process.stdout.write("Env:\n");
    for (const k of required) {
      const ok = !!process.env[k];
      process.stdout.write(`  ${ok ? "✅" : "❌"} ${k}\n`);
    }
    process.stdout.write("\n");
  }

  // File checks
  process.stdout.write("Files:\n");
  for (const mapping of profile.files) {
    const dest = resolvePath(mapping.to, cwd);
    try {
      await fs.stat(dest);
      process.stdout.write(`  ✅ exists: ${dest}\n`);
      if (await isJsonFile(dest)) {
        await validateJson(dest);
        process.stdout.write(`     ✅ valid json\n`);
      }
    } catch (e: any) {
      process.stdout.write(`  ❌ ${dest} (${e?.message ?? "missing"})\n`);
    }
  }
  process.stdout.write("\n");

  if (!opts.mcp) {
    process.stdout.write("MCP: skipped (--no-mcp)\n");
    return;
  }

  const servers = profile.mcp?.servers ?? [];
  if (!servers.length) {
    process.stdout.write("MCP: none configured\n");
    return;
  }

  process.stdout.write("MCP:\n");
  for (const s of servers) {
    const res = await checkMcpServer(s);
    process.stdout.write(
      `  ${res.ok ? "✅" : "❌"} ${s.name} (${s.type}) - ${res.detail}` +
        (res.latencyMs != null ? ` [${res.latencyMs}ms]` : "") +
        "\n"
    );
  }
}
