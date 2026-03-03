import fs from "node:fs/promises";
import path from "node:path";
import YAML from "yaml";

export type McpServer =
  | { name: string; type: "sse"; url: string }
  | { name: string; type: "stdio"; command: string; args?: string[] };

export type Profile = {
  files: { from: string; to: string }[];
  env?: { required?: string[] };
  mcp?: { servers?: McpServer[] };
};

export type SwitchboardConfig = {
  version: 1;
  activeProfile?: string;
  runtimeCommand?: string;
  paths?: {
    profilesDir?: string;
    stateDir?: string;
    goldensDir?: string;
  };
  profiles: Record<string, Profile>;
};

export async function saveConfig(cfgPath: string, cfg: SwitchboardConfig): Promise<void> {
  const raw = YAML.stringify(cfg, { lineWidth: 120 });
  await fs.writeFile(cfgPath, raw, "utf8");
}

export async function loadConfig(cwd: string): Promise<{ cfg: SwitchboardConfig; cfgPath: string }> {
  const cfgPath = path.resolve(cwd, "switchboard.yaml");
  const raw = await fs.readFile(cfgPath, "utf8").catch(() => {
    throw new Error(`No switchboard.yaml found at ${cfgPath}`);
  });
  const cfg = YAML.parse(raw) as SwitchboardConfig;
  if (!cfg || cfg.version !== 1) throw new Error("Invalid config: expected version: 1");
  if (!cfg.profiles || typeof cfg.profiles !== "object") throw new Error("Invalid config: missing profiles");
  return { cfg, cfgPath };
}
