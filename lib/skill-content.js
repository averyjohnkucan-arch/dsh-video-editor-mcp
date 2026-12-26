import {BRIDGE_PATH, SKILL_NAME} from './paths.js';

export const SKILL_DESCRIPTION =
  'MCP video editor bridge for timeline editing across CapCut, OpenCut, Blender VSE, Remotion, and FFmpeg: ' +
  'manage projects, clips, tracks, captions, subtitles, transitions, effects, audio fade, denoise, voice, ' +
  'shots, XML import/export, explainer video, shorts, and render video with dryRun safety.';

export function buildSkillContent({bridgePath = BRIDGE_PATH, defaultDryRun = true} = {}) {
  const dryRunRule = defaultDryRun
    ? 'ALWAYS pass `"dryRun": true` first (this is the default safety mode) to preview mutations before writing project files or rendering.'
    : 'Default dry-run is currently disabled in plugin settings, but passing `"dryRun": true` first is still strongly recommended before mutating projects or rendering.';

  return `# Video Editor MCP (\`${SKILL_NAME}\`)

Control the local \`AISEO-VirtualabDigital/mcp-video-editor\` server (59 tools across CapCut, OpenCut, Blender VSE, Remotion, and FFmpeg) on demand through the zero-bloat CLI bridge.

## Safety Rule (\`dryRun: true\` Default)

> **IMPORTANT:** ${dryRunRule}
> Only set \`"dryRun": false\` after inspecting the dry-run plan and confirming the target project/output path with the user.

## Bridge CLI

Exact bridge script path:
\`${bridgePath}\`

### Common Commands

\`\`\`bash
# Check installation status and detected Blender / FFmpeg / FFprobe binaries
node "${bridgePath}" status

# Clone and build upstream mcp-video-editor into ~/.dsh/dsh-video-editor-mcp/upstream
node "${bridgePath}" setup

# List or search the 59 MCP tools
node "${bridgePath}" list-tools
node "${bridgePath}" list-tools --search timeline --limit 15

# Inspect the exact JSON input schema for a tool before calling it
node "${bridgePath}" describe create_project

# Invoke any tool (always test with dryRun: true first!)
node "${bridgePath}" call create_project '{"editor":"opencut","name":"demo","dryRun":true}'

# Pass large JSON payloads via file or write outputs to a directory
node "${bridgePath}" call batch_timeline --args-file /tmp/args.json --out-dir /tmp/out
\`\`\`

## 59 Tools by Category

Use \`list-tools --search <keyword>\` and \`describe <tool>\` to get exact parameter names and schemas before calling.

1. **Project**: Create, open, list, save, duplicate, and configure projects (CapCut, OpenCut, Blender VSE, Remotion).
2. **Timeline / Clips**: Add, trim, split, move, delete, ripple, speed-ramp, reorder, and manage tracks and clips.
3. **Text / Captions**: Add text overlays, style titles, generate/import/edit captions and SRT/VTT subtitles.
4. **Transitions / Effects**: Apply crossfades, wipes, video filters, color grading, keyframes, and motion presets.
5. **Audio**: Add music/SFX tracks, adjust volume/gain, audio fade in/out, ducking, sync, and denoise.
6. **Export / Render**: Export timelines, render video via FFmpeg/Blender/Remotion, configure resolution/codec/bitrate.
7. **Generation**: Scaffold explainer videos, shorts, templates, and programmatic video scenes.
8. **Shots**: Shot-list planning, scene segmentation, pacing, and beat/cut alignment.
9. **Voice**: Narration/voiceover track placement, alignment, and timing helpers.
10. **Effects Catalog**: Browse and query supported transitions, filters, and presets per editor backend.
11. **XML**: Import/export interchange timelines (FCPXML / Premiere / EDL / XML).
12. **Inspect**: Probe media metadata (ffprobe), inspect timeline state, validate tracks, and diagnose missing assets.

## Recommended Workflow

1. Run \`node "${bridgePath}" status\` — if \`ready: false\`, run \`setup\` first.
2. Search for the right tool with \`list-tools --search <topic>\` and inspect its schema with \`describe <tool>\`.
3. Call the tool with \`"dryRun": true\` first, verify the returned plan, then re-run with \`"dryRun": false\` once confirmed.
`;
}
