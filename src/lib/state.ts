import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";

export type State = {
  activeProfile?: string;
  lastAppliedAt?: string;
};

export async function ensureDir(p: string) {
  await fs.mkdir(p, { recursive: true });
}

export function defaultStateDir(): string {
  return path.join(os.homedir(), ".switchboard");
}

export async function readState(stateDir: string): Promise<State> {
  const p = path.join(stateDir, "state.json");
  try {
    const raw = await fs.readFile(p, "utf8");
    return JSON.parse(raw) as State;
  } catch {
    return {};
  }
}

export async function writeState(stateDir: string, state: State) {
  await ensureDir(stateDir);
  const p = path.join(stateDir, "state.json");
  await fs.writeFile(p, JSON.stringify(state, null, 2), "utf8");
}
