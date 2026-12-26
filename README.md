# dsh-video-editor-mcp

Standalone DeepSeek Harness (DSH) plugin integrating [AISEO-VirtualabDigital/mcp-video-editor](https://github.com/AISEO-VirtualabDigital/mcp-video-editor) (59 video editing tools across CapCut, OpenCut, Blender VSE, Remotion, and FFmpeg) with **zero eager tool-schema bloat** by default.

## License Separation

- This plugin (`dsh-video-editor-mcp`) is licensed under **MIT** and does **not** vendor or redistribute any upstream code.
- Upstream `AISEO-VirtualabDigital/mcp-video-editor` is licensed under **AGPL-3.0-only** and is cloned and built locally on demand into `~/.dsh/dsh-video-editor-mcp/upstream/` by `lib/setup.js` or the Settings UI.

## Key Features

- **Zero Eager Schema Bloat (`exposureMode: "skill-bridge"` default):** Registers `0` tools on `ctx.tools` and spawns `0` background MCP servers at startup. Exposes 1 keyword-dense DSH Skill (`video-editor-mcp`) that is auto-hidden once in `dsh-skill-manager` so it stays discoverable via `skill_search` without bloating every chat.
- **Optional Native On-Demand MCP (`exposureMode: "mcp-on-demand"`):** Switchable in Settings UI to register `video-editor` on `ctx.mcpManager` with `toolLoading: 'on-demand'`.
- **Automatic Local Binary Detection:** Auto-detects `blender` (`MCP_VIDEO_BLENDER_BIN`), `ffmpeg`, and `ffprobe` (from `PATH` or `~/.dsh/profiles/<profile>/node_modules/{ffmpeg-static,ffprobe-static,@ffprobe-installer/*}`) and injects them into the child MCP process environment.
- **Pure-Node Zero-Dependency Bridge CLI:** `bin/video-editor-bridge.mjs` supports `status`, `setup`, `list-tools`, `describe`, and `call`.
- **Safe by Default:** Prominently documents and defaults to `dryRun: true`.

## CLI Usage

```bash
# Clone and build upstream mcp-video-editor into ~/.dsh/dsh-video-editor-mcp/upstream
node bin/video-editor-bridge.mjs setup

# Check install status and detected Blender / FFmpeg / FFprobe binaries
node bin/video-editor-bridge.mjs status

# List or search all 59 MCP tools
node bin/video-editor-bridge.mjs list-tools
node bin/video-editor-bridge.mjs list-tools --search timeline --limit 10

# Inspect a tool's exact JSON input schema
node bin/video-editor-bridge.mjs describe create_project

# Execute a dry-run smoke call
node bin/video-editor-bridge.mjs call create_project '{"editor":"opencut","name":"smoke_test","dryRun":true}'
```

## Testing

```bash
npm test
```
