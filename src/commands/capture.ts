import fs from "node:fs/promises";
import path from "node:path";
import { loadConfig } from "../lib/config.js";
import { resolvePath } from "../lib/paths.js";

async function fileExists(p: string) {
  try {
    await fs.stat(p);
    return true;
  } catch {
    return false;
  }
}

/**
 * Capture current "to" files into the profile's "from" locations under profilesDir/profileName/.
 * This makes onboarding trivial: create a profile from your current working setup.
 */
export async function captureProfile(profileName: string) {
  const cwd = process.cwd();
  const { cfg } = await loadConfig(cwd);

  const profilesDir = cfg.paths?.profilesDir ?? "./profiles";
  const profile = cfg.profiles[profileName];
  if (!profile) throw new Error(`Unknown profile: ${profileName}`);

  for (const mapping of profile.files) {
    const srcLive = resolvePath(mapping.to, cwd); // current location
    const destProfile = resolvePath(path.join(profilesDir, profileName, mapping.from), cwd); // stored asset

    if (!(await fileExists(srcLive))) {
      throw new Error(`Cannot capture missing file: ${srcLive}`);
    }

    await fs.mkdir(path.dirname(destProfile), { recursive: true });
    await fs.copyFile(srcLive, destProfile);
    process.stdout.write(`Captured: ${srcLive} -> ${destProfile}\n`);
  }

  process.stdout.write(`\nCaptured current config into profile: ${profileName}\n`);
}
