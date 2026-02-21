/**
 * mcp-server/tools/browser-interact.ts
 * MCP tool handlers for browser interaction (click, type, press, scroll, hover).
 */

import { click, typeText, press, scroll, hover } from '../../playwright/interact'

export const browserInteractToolDefs = [
  {
    name: 'click',
    description: '点击页面中的元素（CSS 选择器）。',
    inputSchema: {
      type: 'object' as const,
      required: ['selector'],
      properties: {
        selector: { type: 'string', description: 'CSS 选择器' }
      }
    }
  },
  {
    name: 'type',
    description: '在输入框中输入文本（先清空再填入）。',
    inputSchema: {
      type: 'object' as const,
      required: ['selector', 'text'],
      properties: {
        selector: { type: 'string', description: 'CSS 选择器' },
        text: { type: 'string', description: '要输入的文本' }
      }
    }
  },
  {
    name: 'press',
    description: '按键盘按键，如 Enter、Escape、Tab、ArrowDown 等。',
    inputSchema: {
      type: 'object' as const,
      required: ['key'],
      properties: {
        key: { type: 'string', description: '按键名称，如 Enter' }
      }
    }
  },
  {
    name: 'scroll',
    description: '在页面或指定元素内滚动。',
    inputSchema: {
      type: 'object' as const,
      required: ['selector', 'direction'],
      properties: {
        selector: { type: 'string', description: 'CSS 选择器，或 "body" 表示页面' },
        direction: { type: 'string', enum: ['up', 'down'], description: '滚动方向' },
        amount: { type: 'number', description: '滚动像素数', default: 300 }
      }
    }
  },
  {
    name: 'hover',
    description: '鼠标悬停在指定元素上。',
    inputSchema: {
      type: 'object' as const,
      required: ['selector'],
      properties: {
        selector: { type: 'string', description: 'CSS 选择器' }
      }
    }
  }
]

export async function handleBrowserInteractTool(name: string, args: Record<string, unknown>) {
  try {
    switch (name) {
      case 'click':
        await click(args.selector as string)
        return { content: [{ type: 'text', text: `已点击: ${args.selector}` }] }

      case 'type':
        await typeText(args.selector as string, args.text as string)
        return { content: [{ type: 'text', text: `已输入文本到: ${args.selector}` }] }

      case 'press':
        await press(args.key as string)
        return { content: [{ type: 'text', text: `已按键: ${args.key}` }] }

      case 'scroll':
        await scroll(
          args.selector as string,
          args.direction as 'up' | 'down',
          (args.amount as number) ?? 300
        )
        return { content: [{ type: 'text', text: `已滚动 ${args.direction}` }] }

      case 'hover':
        await hover(args.selector as string)
        return { content: [{ type: 'text', text: `已悬停: ${args.selector}` }] }

      default:
        return { content: [{ type: 'text', text: `未知工具: ${name}` }], isError: true }
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    return { content: [{ type: 'text', text: `操作失败: ${msg}` }], isError: true }
  }
}
