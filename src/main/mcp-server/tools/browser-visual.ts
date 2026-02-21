/**
 * mcp-server/tools/browser-visual.ts
 * MCP tool handlers for visual browser capture (screenshot, DOM).
 */

import { screenshot, getDom } from '../../playwright/visual'

export const browserVisualToolDefs = [
  {
    name: 'screenshot',
    description: '截图当前页面，返回 base64 PNG。可截图 web_app（用户 Web 应用）或 videv_ui（ViDev 自身界面）。',
    inputSchema: {
      type: 'object' as const,
      properties: {
        target: {
          type: 'string',
          enum: ['web_app', 'videv_ui'],
          description: '截图目标',
          default: 'web_app'
        }
      }
    }
  },
  {
    name: 'get_dom',
    description: '获取当前页面的 DOM HTML（body 内容），用于了解页面结构。',
    inputSchema: {
      type: 'object' as const,
      properties: {}
    }
  }
]

export async function handleBrowserVisualTool(name: string, args: Record<string, unknown>) {
  switch (name) {
    case 'screenshot': {
      const target = (args.target as 'web_app' | 'videv_ui') ?? 'web_app'
      const base64 = await screenshot(target)
      if (!base64) {
        return { content: [{ type: 'text', text: '截图失败：页面未连接或截图异常' }], isError: true }
      }
      return {
        content: [
          { type: 'text', text: '截图成功' },
          { type: 'image', data: base64, mimeType: 'image/png' }
        ]
      }
    }

    case 'get_dom': {
      const dom = await getDom()
      return { content: [{ type: 'text', text: dom }] }
    }

    default:
      return { content: [{ type: 'text', text: `未知工具: ${name}` }], isError: true }
  }
}
