# Switchboard (v0.1)

Profiles + doctor checks for AI toolchains.

## What it does (MVP)
- `switchboard use <profile>`: atomically applies a profile's config files (with backups)
- `switchboard doctor [profile]`: validates files + env + pings MCP endpoints (SSE + optional stdio)

## Quickstart
```bash
npm i
npm run build
npm link

# create config + profile assets (example)
cp switchboard.example.yaml switchboard.yaml
mkdir -p profiles/stable profiles/exp
# put your .claude/settings.json and .mcp.json under those profile folders

switchboard doctor
switchboard use stable
switchboard doctor stable
```

## Config
See `switchboard.example.yaml`.

## Capture your current setup (fast onboarding)
This copies the current "to" files (e.g. `~/.claude/settings.json`, `~/.mcp.json`) into `profiles/<profile>/...`
based on the `files:` mappings in `switchboard.yaml`.

```bash
switchboard capture stable
```
