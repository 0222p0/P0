/**
 * mcp-server/tools/browser-run.ts
 * MCP tool handlers for browser navigation and app launching.
 */

import { spawn } from 'child_process'
import { connectToApp, getPage } from '../../playwright/connection'

export const browserRunToolDefs = [
  {
    name: 'navigate',
    description: '在浏览器中导航到指定 URL。',
    inputSchema: {
      type: 'object' as const,
      required: ['url'],
      properties: {
        url: { type: 'string', description: '目标 URL，如 http://localhost:3000' }
      }
    }
  },
  {
    name: 'start_app',
    description: `启动用户的 Web 应用（npm dev server 等），然后在 BrowserView 中打开。
      返回应用启动状态。`,
    inputSchema: {
      type: 'object' as const,
      required: ['command'],
      properties: {
        command: { type: 'string', description: '启动命令，如 "npm run dev"' },
        cwd: { type: 'string', description: '工作目录（项目路径）' },
        url: { type: 'string', description: '启动后打开的 URL', default: 'http://localhost:3000' },
        waitMs: { type: 'number', description: '等待应用启动的毫秒数', default: 3000 }
      }
    }
  },
  {
    name: 'reload',
    description: '重新加载当前页面。',
    inputSchema: {
      type: 'object' as const,
      properties: {}
    }
  },
  {
    name: 'eval_js',
    description: '在页面中执行 JavaScript 代码并返回结果。用于检查状态或触发操作。',
    inputSchema: {
      type: 'object' as const,
      required: ['code'],
      properties: {
        code: { type: 'string', description: 'JavaScript 表达式，返回值会被序列化' }
      }
    }
  }
]

export async function handleBrowserRunTool(name: string, args: Record<string, unknown>) {
  try {
    switch (name) {
      case 'navigate': {
        await connectToApp(args.url as string)
        return { content: [{ type: 'text', text: `已导航到: ${args.url}` }] }
      }

      case 'start_app': {
        const command = args.command as string
        const cwd = (args.cwd as string) || process.cwd()
        const url = (args.url as string) || 'http://localhost:3000'
        const waitMs = (args.waitMs as number) || 3000

        const [cmd, ...cmdArgs] = command.split(' ')
        const child = spawn(cmd, cmdArgs, {
          cwd,
          detached: true,
          stdio: 'ignore',
          env: { ...process.env }
        })
        child.unref()

        // Wait for app to start
        await new Promise(r => setTimeout(r, waitMs))

        // Navigate to app
        await connectToApp(url)

        return {
          content: [{
            type: 'text',
            text: `应用已启动（PID: ${child.pid}），已导航到 ${url}`
          }]
        }
      }

      case 'reload': {
        const page = getPage()
        if (!page) return { content: [{ type: 'text', text: '页面未连接' }], isError: true }
        await page.reload()
        return { content: [{ type: 'text', text: '页面已重新加载' }] }
      }

      case 'eval_js': {
        const page = getPage()
        if (!page) return { content: [{ type: 'text', text: '页面未连接' }], isError: true }
        const result = await page.evaluate(args.code as string)
        return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] }
      }

      default:
        return { content: [{ type: 'text', text: `未知工具: ${name}` }], isError: true }
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    return { content: [{ type: 'text', text: `操作失败: ${msg}` }], isError: true }
  }
}
