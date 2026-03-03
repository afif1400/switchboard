import fs from "node:fs/promises";
import fsSync from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import YAML from "yaml";
import type { GoldenTask, GoldenResult, ComparisonRow } from "./golden-types.js";

export async function loadGoldens(dir: string): Promise<GoldenTask[]> {
  let entries: string[];
  try {
    entries = await fs.readdir(dir).then((e) => e.filter((f) => f.endsWith(".yaml") || f.endsWith(".yml")));
  } catch {
    return [];
  }

  const tasks: GoldenTask[] = [];
  for (const entry of entries) {
    const raw = await fs.readFile(path.join(dir, entry), "utf8");
    const parsed = YAML.parse(raw) as GoldenTask;
    if (parsed && parsed.name && parsed.type && parsed.path) {
      tasks.push(parsed);
    }
  }
  return tasks;
}

export function runGolden(
  task: GoldenTask,
  profile: string,
  goldensDir: string,
  opts: { runtimeCommand?: string; cwd?: string }
): GoldenResult {
  const cwd = opts.cwd ?? process.cwd();
  const timestamp = new Date().toISOString();
  const start = Date.now();

  let stdout = "";
  let stderr = "";
  let exitCode = 0;

  try {
    if (task.type === "script") {
      const scriptPath = path.resolve(goldensDir, task.path);
      stdout = execFileSync("bash", [scriptPath], {
        cwd,
        timeout: 60_000,
        encoding: "utf8",
        stdio: ["pipe", "pipe", "pipe"],
      });
    } else {
      // prompt type — read file, pipe as stdin to runtime
      const runtime = opts.runtimeCommand ?? "claude";
      const scriptPath = path.resolve(goldensDir, task.path);
      const promptContent = fsSync.readFileSync(scriptPath, "utf8");
      stdout = execFileSync(runtime, ["--print"], {
        cwd,
        input: promptContent,
        timeout: 120_000,
        encoding: "utf8",
        stdio: ["pipe", "pipe", "pipe"],
      });
    }
  } catch (e: any) {
    exitCode = e.status ?? 1;
    stdout = e.stdout ?? "";
    stderr = e.stderr ?? "";
  }

  const durationMs = Date.now() - start;
  const passed = evaluateExpectations(task, exitCode, stdout);

  return { task: task.name, profile, timestamp, exit_code: exitCode, duration_ms: durationMs, stdout, stderr, passed };
}

function evaluateExpectations(task: GoldenTask, exitCode: number, stdout: string): boolean {
  const expect = task.expect;
  if (!expect) return exitCode === 0;

  if (expect.exit_code !== undefined && exitCode !== expect.exit_code) return false;
  if (expect.output_contains) {
    for (const s of expect.output_contains) {
      if (!stdout.includes(s)) return false;
    }
  }
  return expect.exit_code !== undefined ? exitCode === expect.exit_code : exitCode === 0;
}

export async function saveResult(result: GoldenResult, stateDir: string): Promise<void> {
  const dir = path.join(stateDir, "results", result.profile);
  await fs.mkdir(dir, { recursive: true });
  const ts = result.timestamp.replace(/[:.]/g, "-");
  const filePath = path.join(dir, `${result.task}_${ts}.json`);
  await fs.writeFile(filePath, JSON.stringify(result, null, 2), "utf8");
}

export async function loadResultsForProfile(
  profile: string,
  stateDir: string
): Promise<Map<string, GoldenResult>> {
  const dir = path.join(stateDir, "results", profile);
  const latest = new Map<string, GoldenResult>();

  let entries: string[];
  try {
    entries = await fs.readdir(dir).then((e) => e.filter((f) => f.endsWith(".json")));
  } catch {
    return latest;
  }

  for (const entry of entries) {
    const raw = await fs.readFile(path.join(dir, entry), "utf8");
    const result = JSON.parse(raw) as GoldenResult;
    const existing = latest.get(result.task);
    if (!existing || result.timestamp > existing.timestamp) {
      latest.set(result.task, result);
    }
  }

  return latest;
}

export async function compareResults(
  profileA: string,
  profileB: string,
  stateDir: string
): Promise<ComparisonRow[]> {
  const [resultsA, resultsB] = await Promise.all([
    loadResultsForProfile(profileA, stateDir),
    loadResultsForProfile(profileB, stateDir),
  ]);

  const allTasks = new Set([...resultsA.keys(), ...resultsB.keys()]);
  const rows: ComparisonRow[] = [];

  for (const task of allTasks) {
    const a = resultsA.get(task) ?? null;
    const b = resultsB.get(task) ?? null;

    let winner: string | null = null;
    if (a && b) {
      if (a.passed && !b.passed) winner = profileA;
      else if (!a.passed && b.passed) winner = profileB;
      else if (a.passed && b.passed) {
        const ratio = a.duration_ms / b.duration_ms;
        if (ratio < 0.9) winner = profileA;
        else if (ratio > 1.1) winner = profileB;
        else winner = "tie";
      }
    } else if (a?.passed) {
      winner = profileA;
    } else if (b?.passed) {
      winner = profileB;
    }

    rows.push({
      task,
      profileA: a ? { passed: a.passed, duration_ms: a.duration_ms } : null,
      profileB: b ? { passed: b.passed, duration_ms: b.duration_ms } : null,
      winner,
    });
  }

  return rows;
}
