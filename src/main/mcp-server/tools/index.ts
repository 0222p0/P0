/**
 * mcp-server/tools/index.ts
 * Aggregates all tool definitions and dispatches tool calls.
 */

import { browserVisualToolDefs, handleBrowserVisualTool } from './browser-visual'
import { browserInteractToolDefs, handleBrowserInteractTool } from './browser-interact'
import { browserRunToolDefs, handleBrowserRunTool } from './browser-run'
import { logsToolDefs, handleLogsTool } from './logs'
import { snapshotToolDefs, handleSnapshotTool } from './snapshot'

export const ALL_TOOL_DEFS = [
  ...browserVisualToolDefs,
  ...browserInteractToolDefs,
  ...browserRunToolDefs,
  ...logsToolDefs,
  ...snapshotToolDefs
]

const TOOL_NAMES = {
  visual: new Set(browserVisualToolDefs.map(t => t.name)),
  interact: new Set(browserInteractToolDefs.map(t => t.name)),
  run: new Set(browserRunToolDefs.map(t => t.name)),
  logs: new Set(logsToolDefs.map(t => t.name)),
  snapshot: new Set(snapshotToolDefs.map(t => t.name))
}

export async function executeMCPTool(
  name: string,
  args: Record<string, unknown>
): Promise<{ content: Array<{ type: string; text?: string; data?: string; mimeType?: string }>; isError?: boolean }> {
  if (TOOL_NAMES.visual.has(name)) return handleBrowserVisualTool(name, args)
  if (TOOL_NAMES.interact.has(name)) return handleBrowserInteractTool(name, args)
  if (TOOL_NAMES.run.has(name)) return handleBrowserRunTool(name, args)
  if (TOOL_NAMES.logs.has(name)) return handleLogsTool(name, args)
  if (TOOL_NAMES.snapshot.has(name)) return handleSnapshotTool(name, args)
  return { content: [{ type: 'text', text: `未知工具: ${name}` }], isError: true }
}
