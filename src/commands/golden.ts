import path from "node:path";
import { loadConfig } from "../lib/config.js";
import { resolvePath } from "../lib/paths.js";
import { defaultStateDir, readState } from "../lib/state.js";
import { loadGoldens, runGolden, saveResult, compareResults } from "../lib/golden.js";

function resolveGoldensDir(cfg: { paths?: { goldensDir?: string } }, cwd: string): string {
  return resolvePath(cfg.paths?.goldensDir ?? "./goldens", cwd);
}

export async function goldenList() {
  const cwd = process.cwd();
  const { cfg } = await loadConfig(cwd);
  const goldensDir = resolveGoldensDir(cfg, cwd);
  const tasks = await loadGoldens(goldensDir);

  if (!tasks.length) {
    process.stdout.write(`No golden tasks found in ${goldensDir}\n`);
    return;
  }

  for (const t of tasks) {
    const desc = t.description ? ` - ${t.description}` : "";
    process.stdout.write(`  ${t.name} (${t.type}) ${t.path}${desc}\n`);
  }
}

export async function goldenRun(opts: { profile?: string; task?: string }) {
  const cwd = process.cwd();
  const { cfg } = await loadConfig(cwd);
  const stateDir = cfg.paths?.stateDir ? resolvePath(cfg.paths.stateDir, cwd) : defaultStateDir();
  const state = await readState(stateDir);
  const goldensDir = resolveGoldensDir(cfg, cwd);

  const profileName = opts.profile ?? cfg.activeProfile ?? state.activeProfile;
  if (!profileName) throw new Error("No profile specified and no active profile set");

  const profile = cfg.profiles[profileName];
  if (!profile) throw new Error(`Unknown profile: ${profileName}`);

  // Warn about missing env vars
  const required = profile.env?.required ?? [];
  for (const k of required) {
    if (!process.env[k]) {
      process.stdout.write(`Warning: required env var ${k} is not set\n`);
    }
  }

  let tasks = await loadGoldens(goldensDir);
  if (!tasks.length) {
    process.stdout.write(`No golden tasks found in ${goldensDir}\n`);
    return;
  }

  if (opts.task) {
    tasks = tasks.filter((t) => t.name === opts.task);
    if (!tasks.length) throw new Error(`No golden task named "${opts.task}"`);
  }

  process.stdout.write(`Running ${tasks.length} golden task(s) for profile "${profileName}"\n\n`);

  for (const task of tasks) {
    const result = runGolden(task, profileName, goldensDir, { runtimeCommand: cfg.runtimeCommand, cwd });
    await saveResult(result, stateDir);

    const status = result.passed ? "PASS" : "FAIL";
    process.stdout.write(`  ${status} ${task.name} (${result.duration_ms}ms)\n`);
  }
}

export async function goldenCompare(profileA: string, profileB: string) {
  const cwd = process.cwd();
  const { cfg } = await loadConfig(cwd);
  const stateDir = cfg.paths?.stateDir ? resolvePath(cfg.paths.stateDir, cwd) : defaultStateDir();

  if (!cfg.profiles[profileA]) throw new Error(`Unknown profile: ${profileA}`);
  if (!cfg.profiles[profileB]) throw new Error(`Unknown profile: ${profileB}`);

  const rows = await compareResults(profileA, profileB, stateDir);

  if (!rows.length) {
    process.stdout.write("No results to compare. Run golden tasks first.\n");
    return;
  }

  // Header
  const pad = (s: string, n: number) => s.padEnd(n);
  process.stdout.write(`${pad("Task", 20)} ${pad(profileA, 20)} ${pad(profileB, 20)} Winner\n`);
  process.stdout.write(`${"─".repeat(20)} ${"─".repeat(20)} ${"─".repeat(20)} ${"─".repeat(12)}\n`);

  for (const row of rows) {
    const fmtResult = (r: { passed: boolean; duration_ms: number } | null) => {
      if (!r) return pad("(no data)", 20);
      const s = r.passed ? "PASS" : "FAIL";
      return pad(`${s} ${r.duration_ms}ms`, 20);
    };

    process.stdout.write(
      `${pad(row.task, 20)} ${fmtResult(row.profileA)} ${fmtResult(row.profileB)} ${row.winner ?? "-"}\n`
    );
  }
}
