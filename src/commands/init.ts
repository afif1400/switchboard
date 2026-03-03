import fs from "node:fs/promises";
import path from "node:path";

async function exists(p: string): Promise<boolean> {
  try {
    await fs.stat(p);
    return true;
  } catch {
    return false;
  }
}

const DEFAULT_CONFIG = `version: 1
activeProfile: default

paths:
  profilesDir: "./profiles"
  stateDir: "~/.switchboard"
  goldensDir: "./goldens"

profiles:
  default:
    files:
      - from: ".claude/settings.json"
        to: "~/.claude/settings.json"
    env:
      required: []
    mcp:
      servers: []
`;

const EXAMPLE_GOLDEN = `name: hello
description: Verify basic script execution
type: script
path: hello.sh
expect:
  exit_code: 0
  output_contains:
    - "hello"
`;

const HELLO_SCRIPT = `#!/usr/bin/env bash
echo "hello from switchboard"
`;

export async function init() {
  const cwd = process.cwd();
  const cfgPath = path.join(cwd, "switchboard.yaml");

  if (await exists(cfgPath)) {
    process.stdout.write(`switchboard.yaml already exists at ${cfgPath}\n`);
    process.stdout.write("Aborting to avoid overwriting existing config.\n");
    return;
  }

  // Create config
  await fs.writeFile(cfgPath, DEFAULT_CONFIG, "utf8");
  process.stdout.write(`Created: switchboard.yaml\n`);

  // Create profile directory
  const profileDir = path.join(cwd, "profiles", "default");
  await fs.mkdir(profileDir, { recursive: true });
  process.stdout.write(`Created: profiles/default/\n`);

  // Create goldens directory + example
  const goldensDir = path.join(cwd, "goldens");
  await fs.mkdir(goldensDir, { recursive: true });
  await fs.writeFile(path.join(goldensDir, "hello.yaml"), EXAMPLE_GOLDEN, "utf8");
  await fs.writeFile(path.join(goldensDir, "hello.sh"), HELLO_SCRIPT, { mode: 0o755 });
  process.stdout.write(`Created: goldens/hello.yaml + hello.sh\n`);

  process.stdout.write(`\nNext steps:\n`);
  process.stdout.write(`  1. Edit switchboard.yaml to define your file mappings\n`);
  process.stdout.write(`  2. Place config files under profiles/default/\n`);
  process.stdout.write(`  3. Run: switchboard use default\n`);
  process.stdout.write(`  4. Run: switchboard doctor\n`);
}
