import path from "node:path";
import { loadConfig } from "../lib/config.js";
import { resolvePath } from "../lib/paths.js";
import { defaultStateDir, readState } from "../lib/state.js";

export async function status() {
  const cwd = process.cwd();
  const cfgPath = path.resolve(cwd, "switchboard.yaml");

  let cfg;
  try {
    const result = await loadConfig(cwd);
    cfg = result.cfg;
  } catch {
    process.stdout.write("No switchboard.yaml found in current directory.\n");
    process.stdout.write('Run "switchboard init" to get started.\n');
    return;
  }

  const stateDir = cfg.paths?.stateDir ? resolvePath(cfg.paths.stateDir, cwd) : defaultStateDir();
  const state = await readState(stateDir);

  const profileNames = Object.keys(cfg.profiles);
  const active = cfg.activeProfile ?? state.activeProfile ?? "(none)";

  process.stdout.write(`Switchboard\n`);
  process.stdout.write(`  Config:   ${cfgPath}\n`);
  process.stdout.write(`  Active:   ${active}\n`);
  process.stdout.write(`  Profiles: ${profileNames.length} (${profileNames.join(", ")})\n`);
  if (state.lastAppliedAt) {
    process.stdout.write(`  Applied:  ${state.lastAppliedAt}\n`);
  }
}
