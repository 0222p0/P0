import { ClaudeAPIAdapter } from './adapters/claude-api'
import { makeOrchestrator, type Orchestrator } from './make-orchestrator'
import type { ViDevConfig } from '../core/config-loader'

let _orchestrator: Orchestrator | null = null

export async function initOrchestrator(config: ViDevConfig): Promise<Orchestrator> {
  const activeId = config.orchestrator.active
  const adapterConfig = config.orchestrator.adapters[activeId]

  if (!adapterConfig) {
    throw new Error(`No adapter config found for: ${activeId}`)
  }

  let adapter: ClaudeAPIAdapter

  if (adapterConfig.type === 'claude-api') {
    if (!adapterConfig.apiKey) {
      console.warn('[orchestrator] ANTHROPIC_API_KEY not set — orchestrator will fail on use')
    }
    adapter = new ClaudeAPIAdapter({
      id: activeId,
      model: adapterConfig.model,
      apiKey: adapterConfig.apiKey,
      maxTokens: adapterConfig.maxTokens ?? 8192
    })
  } else {
    throw new Error(`Adapter type "${adapterConfig.type}" not yet implemented. Use claude-api for now.`)
  }

  await adapter.connect()
  _orchestrator = makeOrchestrator(adapter)

  console.log(`[orchestrator] Initialized: ${_orchestrator.name} (${activeId})`)
  return _orchestrator
}

export function getOrchestrator(): Orchestrator {
  if (!_orchestrator) {
    throw new Error('Orchestrator not initialized. Call initOrchestrator() first.')
  }
  return _orchestrator
}
