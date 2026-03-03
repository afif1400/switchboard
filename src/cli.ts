#!/usr/bin/env node
import { Command } from "commander";

const program = new Command();

program
  .name("switchboard")
  .description("Profiles + doctor checks for AI toolchains")
  .version("0.1.1");

// Default command: status
program
  .command("status", { isDefault: true })
  .description("Show current switchboard status")
  .action(async () => {
    const { status } = await import("./commands/status.js");
    await status();
  });

// Init
program
  .command("init")
  .description("Scaffold switchboard.yaml + profile/golden directories")
  .action(async () => {
    const { init } = await import("./commands/init.js");
    await init();
  });

// Use
program
  .command("use")
  .argument("<profile>", "profile name")
  .description("Atomically apply a profile's config files")
  .option("--dry-run", "preview changes without applying")
  .action(async (profile, opts) => {
    const { useProfile } = await import("./commands/use.js");
    await useProfile(profile, { dryRun: opts.dryRun });
  });

// Doctor
program
  .command("doctor")
  .argument("[profile]", "profile name (defaults to activeProfile)")
  .description("Validate config + ping MCP servers")
  .option("--no-mcp", "skip MCP checks")
  .action(async (profile, opts) => {
    const { doctor } = await import("./commands/doctor.js");
    await doctor(profile ?? null, { mcp: opts.mcp });
  });

// Capture
program
  .command("capture")
  .argument("<profile>", "profile name")
  .description("Capture current live config files into a profile folder")
  .action(async (profile) => {
    const { captureProfile } = await import("./commands/capture.js");
    await captureProfile(profile);
  });

// Profile subcommands
const profileCmd = program.command("profile").description("Manage profiles");

profileCmd
  .command("list")
  .alias("ls")
  .description("List all profiles")
  .action(async () => {
    const { profileList } = await import("./commands/profile.js");
    await profileList();
  });

profileCmd
  .command("show")
  .argument("[name]", "profile name (defaults to active)")
  .description("Show profile details")
  .action(async (name) => {
    const { profileShow } = await import("./commands/profile.js");
    await profileShow(name);
  });

profileCmd
  .command("create")
  .argument("<name>", "new profile name")
  .option("--from <existing>", "clone from existing profile")
  .description("Create a new profile")
  .action(async (name, opts) => {
    const { profileCreate } = await import("./commands/profile.js");
    await profileCreate(name, { from: opts.from });
  });

profileCmd
  .command("delete")
  .alias("rm")
  .argument("<name>", "profile name to delete")
  .description("Delete a profile from config")
  .action(async (name) => {
    const { profileDelete } = await import("./commands/profile.js");
    await profileDelete(name);
  });

// Golden subcommands
const goldenCmd = program.command("golden").description("Golden task benchmarking");

goldenCmd
  .command("list")
  .alias("ls")
  .description("List golden tasks")
  .action(async () => {
    const { goldenList } = await import("./commands/golden.js");
    await goldenList();
  });

goldenCmd
  .command("run")
  .option("-p, --profile <name>", "profile to run against")
  .option("-t, --task <name>", "run a specific task only")
  .description("Run golden tasks and save results")
  .action(async (opts) => {
    const { goldenRun } = await import("./commands/golden.js");
    await goldenRun({ profile: opts.profile, task: opts.task });
  });

goldenCmd
  .command("compare")
  .argument("<profileA>", "first profile")
  .argument("<profileB>", "second profile")
  .description("Compare golden results between two profiles")
  .action(async (profileA, profileB) => {
    const { goldenCompare } = await import("./commands/golden.js");
    await goldenCompare(profileA, profileB);
  });

program.parseAsync(process.argv);
