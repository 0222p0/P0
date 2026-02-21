/**
 * mcp-server/index.ts
 * MCP Server 核心实现 - stdio 传输模式
 * 通过 stdin 接收消息，stdout 发送响应
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ListResourcesRequestSchema,
  ReadResourceRequestSchema,
  SubscribeRequestSchema,
  UnsubscribeRequestSchema
} from '@modelcontextprotocol/sdk/types.js'
import { ALL_TOOL_DEFS, executeMCPTool } from './tools'
import { RESOURCE_LIST, getResource } from './resources'
import { onResourceUpdate, triggerResourceUpdate } from './resources/subscription'

let _server: Server | null = null
let _transport: StdioServerTransport | null = null
let _isRunning = false

/**
 * 获取 MCP Server 运行状态
 */
export function getMCPStatus(): { isRunning: boolean } {
  return { isRunning: _isRunning }
}

/**
 * 创建并配置 MCP Server
 */
function createServer(): Server {
  const server = new Server(
    {
      name: 'videv-mcp-server',
      version: '0.1.0'
    },
    {
      capabilities: {
        tools: {},
        resources: {
          subscribe: true,
          listChanged: true
        }
      }
    }
  )

  // ListTools - 返回所有可用工具
  server.setRequestHandler(ListToolsRequestSchema, async () => {
    return { tools: ALL_TOOL_DEFS }
  })

  // CallTool - 执行工具调用
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params
    console.error(`[mcp-server] Tool called: ${name}`, args)

    try {
      const result = await executeMCPTool(name, args as Record<string, unknown>)
      return result
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      console.error(`[mcp-server] Tool error: ${name}`, message)
      return {
        content: [{ type: 'text', text: `Tool execution failed: ${message}` }],
        isError: true
      }
    }
  })

  // ListResources - 返回所有可用资源
  server.setRequestHandler(ListResourcesRequestSchema, async () => {
    return { resources: RESOURCE_LIST }
  })

  // ReadResource - 读取资源内容
  server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
    const { uri } = request.params
    console.error(`[mcp-server] Resource read: ${uri}`)

    const resource = await getResource(uri)
    if (!resource) {
      throw new Error(`Resource not found: ${uri}`)
    }

    return {
      contents: [{
        uri: resource.uri,
        mimeType: resource.mimeType,
        text: resource.text
      }]
    }
  })

  // Subscribe - 订阅资源更新
  server.setRequestHandler(SubscribeRequestSchema, async (request) => {
    const { uri } = request.params
    console.error(`[mcp-server] Resource subscribed: ${uri}`)

    // Store subscription (in memory for now)
    onResourceUpdate((updatedUri) => {
      if (updatedUri === uri || uri === '*') {
        // Notify client about resource change
        // In stdio mode, the server can send notifications
        server.notification({
          method: 'notifications/resources/updated',
          params: { uri: updatedUri }
        }).catch(() => { /* ignore */ })
      }
    })

    return {}
  })

  // Unsubscribe - 取消订阅
  server.setRequestHandler(UnsubscribeRequestSchema, async (request) => {
    const { uri } = request.params
    console.error(`[mcp-server] Resource unsubscribed: ${uri}`)
    return {}
  })

  return server
}

/**
 * 启动 MCP Server（stdio 模式）
 * 注意：stdio 模式会占用 stdin/stdout，通常在子进程中运行
 */
export async function startMCPServer(): Promise<void> {
  if (_isRunning) {
    console.error('[mcp-server] Already running')
    return
  }

  try {
    _server = createServer()
    _transport = new StdioServerTransport()

    // Connect server to transport
    await _server.connect(_transport)
    _isRunning = true

    console.error('[mcp-server] MCP Server started (stdio mode)')

    // Handle process termination
    process.on('SIGINT', async () => {
      await stopMCPServer()
      process.exit(0)
    })

    process.on('SIGTERM', async () => {
      await stopMCPServer()
      process.exit(0)
    })

  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.error('[mcp-server] Failed to start:', message)
    throw err
  }
}

/**
 * 停止 MCP Server
 */
export async function stopMCPServer(): Promise<void> {
  if (!_isRunning) return

  console.error('[mcp-server] Stopping...')

  try {
    await _server?.close()
  } catch { /* ignore */ }

  _server = null
  _transport = null
  _isRunning = false

  console.error('[mcp-server] Stopped')
}

// Auto-start if this file is run directly (for testing)
if (require.main === module) {
  startMCPServer().catch((err) => {
    console.error('[mcp-server] Fatal error:', err)
    process.exit(1)
  })
}
