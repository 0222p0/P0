/**
 * mcp-server/resources/specs.ts
 * MCP Resource: project://specs/{module}
 * Exposes spec documents via the spec-engine reader.
 */

import { readSpec, listSpecs } from '../../spec-engine/reader'

export async function getSpecResource(uri: string): Promise<string> {
  // uri = "project://specs/playwright" or "project://specs"
  const match = uri.match(/^project:\/\/specs\/(.+)$/)
  if (match) {
    const moduleName = match[1]
    const content = await readSpec(moduleName)
    return content ?? `(spec "${moduleName}" not found)`
  }

  // List all specs
  const names = await listSpecs()
  return `Available specs:\n${names.map(n => `- ${n}`).join('\n')}`
}

export const SPEC_RESOURCE_TEMPLATE = 'project://specs/{module}'
