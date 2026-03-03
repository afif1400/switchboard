import fs from "node:fs/promises";
import path from "node:path";
import { loadConfig, saveConfig } from "../lib/config.js";
import { resolvePath } from "../lib/paths.js";
import { defaultStateDir, readState } from "../lib/state.js";

async function dirFileCount(dir: string): Promise<number> {
  try {
    const entries = await fs.readdir(dir, { recursive: true, withFileTypes: true });
    return entries.filter((e) => e.isFile()).length;
  } catch {
    return 0;
  }
}

export async function profileList() {
  const cwd = process.cwd();
  const { cfg } = await loadConfig(cwd);
  const stateDir = cfg.paths?.stateDir ? resolvePath(cfg.paths.stateDir, cwd) : defaultStateDir();
  const state = await readState(stateDir);
  const active = cfg.activeProfile ?? state.activeProfile;

  const names = Object.keys(cfg.profiles);
  if (!names.length) {
    process.stdout.write("No profiles configured.\n");
    return;
  }

  for (const name of names) {
    const p = cfg.profiles[name];
    const marker = name === active ? "●" : "○";
    const fileCount = p.files.length;
    const envCount = p.env?.required?.length ?? 0;
    const mcpCount = p.mcp?.servers?.length ?? 0;
    process.stdout.write(`  ${marker} ${name}  files:${fileCount} env:${envCount} mcp:${mcpCount}\n`);
  }
}

export async function profileShow(name?: string) {
  const cwd = process.cwd();
  const { cfg } = await loadConfig(cwd);
  const stateDir = cfg.paths?.stateDir ? resolvePath(cfg.paths.stateDir, cwd) : defaultStateDir();
  const state = await readState(stateDir);

  const chosen = name ?? cfg.activeProfile ?? state.activeProfile;
  if (!chosen) throw new Error("No profile specified and no active profile set");

  const profile = cfg.profiles[chosen];
  if (!profile) throw new Error(`Unknown profile: ${chosen}`);

  process.stdout.write(`Profile: ${chosen}\n\n`);

  process.stdout.write(`Files:\n`);
  for (const f of profile.files) {
    process.stdout.write(`  ${f.from} -> ${f.to}\n`);
  }

  const envVars = profile.env?.required ?? [];
  if (envVars.length) {
    process.stdout.write(`\nEnv (required):\n`);
    for (const v of envVars) {
      process.stdout.write(`  ${v}\n`);
    }
  }

  const servers = profile.mcp?.servers ?? [];
  if (servers.length) {
    process.stdout.write(`\nMCP servers:\n`);
    for (const s of servers) {
      const detail = s.type === "sse" ? s.url : `${s.command} ${(s.args ?? []).join(" ")}`;
      process.stdout.write(`  ${s.name} (${s.type}) ${detail}\n`);
    }
  }
}

export async function profileCreate(name: string, opts: { from?: string }) {
  const cwd = process.cwd();
  const { cfg, cfgPath } = await loadConfig(cwd);
  const profilesDir = cfg.paths?.profilesDir ?? "./profiles";

  if (cfg.profiles[name]) {
    throw new Error(`Profile "${name}" already exists`);
  }

  if (opts.from) {
    const source = cfg.profiles[opts.from];
    if (!source) throw new Error(`Source profile "${opts.from}" not found`);

    // Deep copy the profile config
    cfg.profiles[name] = JSON.parse(JSON.stringify(source));

    // Copy profile files directory
    const srcDir = resolvePath(path.join(profilesDir, opts.from), cwd);
    const destDir = resolvePath(path.join(profilesDir, name), cwd);
    try {
      await fs.cp(srcDir, destDir, { recursive: true });
    } catch {
      // Source dir may not exist yet, just create empty
      await fs.mkdir(destDir, { recursive: true });
    }
    process.stdout.write(`Created profile "${name}" (cloned from "${opts.from}")\n`);
  } else {
    cfg.profiles[name] = { files: [] };
    const destDir = resolvePath(path.join(profilesDir, name), cwd);
    await fs.mkdir(destDir, { recursive: true });
    process.stdout.write(`Created empty profile "${name}"\n`);
  }

  await saveConfig(cfgPath, cfg);
}

export async function profileDelete(name: string) {
  const cwd = process.cwd();
  const { cfg, cfgPath } = await loadConfig(cwd);
  const stateDir = cfg.paths?.stateDir ? resolvePath(cfg.paths.stateDir, cwd) : defaultStateDir();
  const state = await readState(stateDir);

  if (!cfg.profiles[name]) {
    throw new Error(`Profile "${name}" not found`);
  }

  const active = cfg.activeProfile ?? state.activeProfile;
  if (name === active) {
    throw new Error(`Cannot delete the active profile "${name}". Switch to another profile first.`);
  }

  delete cfg.profiles[name];
  await saveConfig(cfgPath, cfg);
  process.stdout.write(`Deleted profile "${name}" from config.\n`);
  process.stdout.write(`Note: profile files directory was not removed. Delete manually if needed.\n`);
}
