/**
 * mcp-server/tools/logs.ts
 * MCP tool handlers for console and network log access.
 */

import { getConsoleLogs, clearConsoleLogs } from '../../playwright/console-listener'
import { getNetworkLogs, clearNetworkLogs } from '../../playwright/network-listener'

export const logsToolDefs = [
  {
    name: 'get_console_logs',
    description: '获取浏览器控制台日志（console.log/warn/error 等）。用于检查 JS 错误。',
    inputSchema: {
      type: 'object' as const,
      properties: {
        limit: { type: 'number', description: '返回最近 N 条，默认 50', default: 50 },
        level: { type: 'string', enum: ['all', 'error', 'warn', 'log'], description: '过滤日志级别', default: 'all' }
      }
    }
  },
  {
    name: 'get_network_log',
    description: '获取最近的网络请求日志，包含 URL、方法、状态码、耗时。用于调试 API 调用。',
    inputSchema: {
      type: 'object' as const,
      properties: {
        limit: { type: 'number', description: '返回最近 N 条，默认 50', default: 50 }
      }
    }
  },
  {
    name: 'clear_logs',
    description: '清除所有控制台和网络日志缓存。',
    inputSchema: {
      type: 'object' as const,
      properties: {}
    }
  }
]

export async function handleLogsTool(name: string, args: Record<string, unknown>) {
  switch (name) {
    case 'get_console_logs': {
      const limit = (args.limit as number) ?? 50
      const level = (args.level as string) ?? 'all'
      let logs = getConsoleLogs(limit)
      if (level !== 'all') {
        logs = logs.filter(l => l.level === level)
      }
      return { content: [{ type: 'text', text: JSON.stringify(logs, null, 2) }] }
    }

    case 'get_network_log': {
      const limit = (args.limit as number) ?? 50
      const logs = getNetworkLogs(limit)
      return { content: [{ type: 'text', text: JSON.stringify(logs, null, 2) }] }
    }

    case 'clear_logs':
      clearConsoleLogs()
      clearNetworkLogs()
      return { content: [{ type: 'text', text: '日志已清除' }] }

    default:
      return { content: [{ type: 'text', text: `未知工具: ${name}` }], isError: true }
  }
}
