import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { loadConfig } from "../lib/config.js";
import { resolvePath } from "../lib/paths.js";
import { defaultStateDir, ensureDir, writeState } from "../lib/state.js";

async function fileExists(p: string) {
  try {
    await fs.stat(p);
    return true;
  } catch {
    return false;
  }
}

async function atomicCopy(src: string, dest: string) {
  await ensureDir(path.dirname(dest));
  const tmp = dest + ".tmp-" + Math.random().toString(16).slice(2);
  await fs.copyFile(src, tmp);
  await fs.rename(tmp, dest);
}

export async function useProfile(profileName: string, opts: { dryRun?: boolean } = {}) {
  const cwd = process.cwd();
  const { cfg } = await loadConfig(cwd);

  const profilesDir = cfg.paths?.profilesDir ?? "./profiles";
  const stateDir = cfg.paths?.stateDir ? resolvePath(cfg.paths.stateDir, cwd) : defaultStateDir();

  const profile = cfg.profiles[profileName];
  if (!profile) throw new Error(`Unknown profile: ${profileName}`);

  const backupRoot = path.join(stateDir, "backups", new Date().toISOString().replace(/[:.]/g, "-"));
  if (!opts.dryRun) {
    await ensureDir(backupRoot);
  }

  for (const mapping of profile.files) {
    const src = resolvePath(path.join(profilesDir, profileName, mapping.from), cwd);
    const dest = resolvePath(mapping.to, cwd);

    if (!(await fileExists(src))) {
      throw new Error(`Missing source file for profile "${profileName}": ${src}`);
    }

    if (opts.dryRun) {
      if (await fileExists(dest)) {
        process.stdout.write(`Would backup: ${dest}\n`);
      }
      process.stdout.write(`Would apply: ${src} -> ${dest}\n`);
      continue;
    }

    // Backup existing dest (if present)
    if (await fileExists(dest)) {
      const rel = dest.startsWith(os.homedir())
        ? path.join("HOME", dest.slice(os.homedir().length + 1))
        : dest.replace(/^[\\/]/, "");
      const backupPath = path.join(backupRoot, rel);
      await ensureDir(path.dirname(backupPath));
      await fs.copyFile(dest, backupPath);
    }

    await atomicCopy(src, dest);
    process.stdout.write(`Applied: ${src} -> ${dest}\n`);
  }

  if (opts.dryRun) {
    process.stdout.write(`\n(dry run) Would set active profile: ${profileName}\n`);
    return;
  }

  await writeState(stateDir, { activeProfile: profileName, lastAppliedAt: new Date().toISOString() });
  process.stdout.write(`\nActive profile: ${profileName}\nBackups: ${backupRoot}\n`);
}
