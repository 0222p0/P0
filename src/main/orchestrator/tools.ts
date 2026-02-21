import fs from 'fs/promises'
import path from 'path'
import { exec } from 'child_process'
import { promisify } from 'util'
import type { ToolDef } from './types'
import { screenshot, getDom } from '../playwright/visual'
import { click, typeText, press, scroll, hover } from '../playwright/interact'
import { connectToApp, getPage } from '../playwright/connection'
import { getConsoleLogs } from '../playwright/console-listener'
import { getNetworkLogs } from '../playwright/network-listener'

const execAsync = promisify(exec)
const PROJECT_ROOT = process.cwd()

// ---- Security: enforce paths stay within PROJECT_ROOT ----

function safePath(inputPath: string): string {
  const resolved = path.resolve(PROJECT_ROOT, inputPath)
  if (!resolved.startsWith(PROJECT_ROOT)) {
    throw new Error(`Path traversal rejected: ${inputPath}`)
  }
  return resolved
}

// ---- Tool Definitions ----

export const DEV_TOOL_DEFS: ToolDef[] = [
  // ===== Browser Visual Tools =====
  {
    name: 'screenshot',
    description: '截图当前页面，返回 base64 PNG。可截图 web_app（用户 Web 应用）或 videv_ui（ViDev 自身界面）。',
    inputSchema: {
      type: 'object',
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
    inputSchema: { type: 'object', properties: {} }
  },
  // ===== Browser Interaction Tools =====
  {
    name: 'click',
    description: '点击页面中的元素（CSS 选择器）。',
    inputSchema: {
      type: 'object',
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
      type: 'object',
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
      type: 'object',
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
      type: 'object',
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
      type: 'object',
      required: ['selector'],
      properties: {
        selector: { type: 'string', description: 'CSS 选择器' }
      }
    }
  },
  // ===== Browser Navigation Tools =====
  {
    name: 'navigate',
    description: '在浏览器中导航到指定 URL。',
    inputSchema: {
      type: 'object',
      required: ['url'],
      properties: {
        url: { type: 'string', description: '目标 URL，如 http://localhost:3000' }
      }
    }
  },
  {
    name: 'reload',
    description: '重新加载当前页面。',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'eval_js',
    description: '在页面中执行 JavaScript 代码并返回结果。',
    inputSchema: {
      type: 'object',
      required: ['code'],
      properties: {
        code: { type: 'string', description: 'JavaScript 表达式' }
      }
    }
  },
  // ===== Logs Tools =====
  {
    name: 'get_console_logs',
    description: '获取最近的浏览器控制台日志。',
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'number', description: '返回条目数', default: 50 }
      }
    }
  },
  {
    name: 'get_network_logs',
    description: '获取最近的网络请求日志。',
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'number', description: '返回条目数', default: 50 }
      }
    }
  },
  // ===== File System Tools =====
  {
    name: 'read_file',
    description: '读取项目中指定文件的内容。路径相对于项目根目录。',
    inputSchema: {
      type: 'object',
      required: ['path'],
      properties: {
        path: { type: 'string', description: '文件路径，相对于项目根目录，如 src/main/core/index.ts' }
      }
    }
  },
  {
    name: 'write_file',
    description: '写入或覆盖项目中的文件。会自动创建父目录。路径相对于项目根目录。',
    inputSchema: {
      type: 'object',
      required: ['path', 'content'],
      properties: {
        path: { type: 'string', description: '文件路径，相对于项目根目录' },
        content: { type: 'string', description: '文件的完整内容' }
      }
    }
  },
  {
    name: 'create_directory',
    description: '创建目录（包括所有中间目录）。路径相对于项目根目录。',
    inputSchema: {
      type: 'object',
      required: ['path'],
      properties: {
        path: { type: 'string', description: '目录路径，相对于项目根目录' }
      }
    }
  },
  {
    name: 'list_directory',
    description: '列出指定目录的内容（文件和子目录）。路径相对于项目根目录。',
    inputSchema: {
      type: 'object',
      required: ['path'],
      properties: {
        path: { type: 'string', description: '目录路径，相对于项目根目录，默认为 . (根目录)' }
      }
    }
  },
  {
    name: 'run_command',
    description: '在项目根目录执行 shell 命令，返回 stdout 和 stderr。适合运行 npm、tsc、git 等命令。',
    inputSchema: {
      type: 'object',
      required: ['command'],
      properties: {
        command: { type: 'string', description: '要执行的命令，如 npm run build 或 npx tsc --noEmit' },
        timeout_ms: { type: 'number', description: '超时毫秒数，默认 60000（60秒）', default: 60000 }
      }
    }
  },
  {
    name: 'search_code',
    description: '在项目代码中搜索关键词、函数名或模式。使用 ripgrep（rg）搜索。',
    inputSchema: {
      type: 'object',
      required: ['pattern'],
      properties: {
        pattern: { type: 'string', description: '搜索的正则表达式或字符串' },
        path: { type: 'string', description: '限制搜索的目录，相对于项目根目录，默认搜索整个项目' },
        glob: { type: 'string', description: '文件 glob 过滤，如 *.ts 或 *.tsx' }
      }
    }
  },
  {
    name: 'read_spec',
    description: '读取 ViDev 的规格文档。不传 module 时读取完整的 videv-spec-v4.md 主规格文档。',
    inputSchema: {
      type: 'object',
      properties: {
        module: { type: 'string', description: '模块名称，如 orchestrator、database。不传则读取主 spec 文档' }
      }
    }
  }
]

// ---- Tool Handlers ----

export async function executeTool(
  name: string,
  args: Record<string, unknown>
): Promise<{ content: string; isError?: boolean }> {
  try {
    // ===== Browser Visual Tools =====
    switch (name) {
      case 'screenshot': {
        const target = (args.target as 'web_app' | 'videv_ui') ?? 'web_app'
        const base64 = await screenshot(target)
        if (!base64) {
          return { content: '截图失败：页面未连接', isError: true }
        }
        return { content: `[截图成功 - ${target}]\n![screenshot](data:image/png;base64,${base64.slice(0, 100)}...)` }
      }

      case 'get_dom': {
        const dom = await getDom()
        return { content: `[页面 DOM]\n${dom.slice(0, 5000)}${dom.length > 5000 ? '\n... [已截断]' : ''}` }
      }
    }

    // ===== Browser Interaction Tools =====
    switch (name) {
      case 'click':
        await click(args.selector as string)
        return { content: `✓ 已点击: ${args.selector}` }

      case 'type':
        await typeText(args.selector as string, args.text as string)
        return { content: `✓ 已输入文本到: ${args.selector}` }

      case 'press':
        await press(args.key as string)
        return { content: `✓ 已按键: ${args.key}` }

      case 'scroll':
        await scroll(
          args.selector as string,
          args.direction as 'up' | 'down',
          (args.amount as number) ?? 300
        )
        return { content: `✓ 已滚动 ${args.direction}` }

      case 'hover':
        await hover(args.selector as string)
        return { content: `✓ 已悬停: ${args.selector}` }
    }

    // ===== Browser Navigation Tools =====
    switch (name) {
      case 'navigate': {
        await connectToApp(args.url as string)
        return { content: `✓ 已导航到: ${args.url}` }
      }

      case 'reload': {
        const page = getPage()
        if (!page) return { content: '页面未连接', isError: true }
        await page.reload()
        return { content: '✓ 页面已重新加载' }
      }

      case 'eval_js': {
        const page = getPage()
        if (!page) return { content: '页面未连接', isError: true }
        const result = await page.evaluate(args.code as string)
        return { content: `[执行结果]\n${JSON.stringify(result, null, 2)}` }
      }
    }

    // ===== Logs Tools =====
    switch (name) {
      case 'get_console_logs': {
        const limit = (args.limit as number) ?? 50
        const logs = getConsoleLogs(limit)
        return { content: `[控制台日志 - 最近 ${logs.length} 条]\n${JSON.stringify(logs, null, 2)}` }
      }

      case 'get_network_logs': {
        const limit = (args.limit as number) ?? 50
        const logs = getNetworkLogs(limit)
        return { content: `[网络日志 - 最近 ${logs.length} 条]\n${JSON.stringify(logs, null, 2)}` }
      }
    }

    // ===== File System Tools =====
    switch (name) {
      case 'read_file': {
        const filePath = safePath(args.path as string)
        const content = await fs.readFile(filePath, 'utf-8')
        const lines = content.split('\n').length
        return { content: `[文件: ${args.path} | ${lines} 行]\n\n${content}` }
      }

      case 'write_file': {
        const filePath = safePath(args.path as string)
        await fs.mkdir(path.dirname(filePath), { recursive: true })
        await fs.writeFile(filePath, args.content as string, 'utf-8')
        return { content: `✓ 已写入: ${args.path}` }
      }

      case 'create_directory': {
        const dirPath = safePath(args.path as string)
        await fs.mkdir(dirPath, { recursive: true })
        return { content: `✓ 目录已创建: ${args.path}` }
      }

      case 'list_directory': {
        const dirPath = safePath((args.path as string) || '.')
        const entries = await fs.readdir(dirPath, { withFileTypes: true })

        // Filter out node_modules and .git for cleaner output
        const filtered = entries.filter(
          e => e.name !== 'node_modules' && e.name !== '.git' && e.name !== 'out' && e.name !== 'dist'
        )

        const lines = filtered.map(e => {
          const marker = e.isDirectory() ? '📁' : '📄'
          return `${marker} ${e.name}`
        })

        return { content: `[目录: ${args.path || '.'}]\n\n${lines.join('\n')}` }
      }

      case 'run_command': {
        const timeout = (args.timeout_ms as number) ?? 60000
        const command = args.command as string

        // Reject dangerous commands
        const BLOCKED = ['rm -rf', 'rmdir /s', 'format', 'mkfs', ':(){ :|:& };:']
        for (const blocked of BLOCKED) {
          if (command.includes(blocked)) {
            return { content: `❌ 命令被拒绝: 包含危险操作 "${blocked}"`, isError: true }
          }
        }

        try {
          const { stdout, stderr } = await execAsync(command, {
            cwd: PROJECT_ROOT,
            timeout,
            env: { ...process.env, PATH: process.env.PATH }
          })

          const out = [stdout, stderr].filter(Boolean).join('\n--- stderr ---\n')
          const truncated = out.length > 8000 ? out.slice(0, 8000) + '\n... [输出已截断]' : out
          return { content: `[命令: ${command}]\n\n${truncated || '(无输出)'}` }
        } catch (err: unknown) {
          const e = err as { stdout?: string; stderr?: string; message?: string }
          const out = [e.stdout, e.stderr, e.message].filter(Boolean).join('\n')
          const truncated = out.length > 8000 ? out.slice(0, 8000) + '\n... [输出已截断]' : out
          return { content: `[命令失败: ${command}]\n\n${truncated}`, isError: true }
        }
      }

      case 'search_code': {
        const pattern = args.pattern as string
        const searchPath = args.path ? path.resolve(PROJECT_ROOT, args.path as string) : PROJECT_ROOT
        const glob = args.glob as string | undefined

        const globFlag = glob ? `--glob "${glob}"` : ''
        const cmd = `rg --line-number --color never --max-count 5 --max-filesize 1M ${globFlag} "${pattern.replace(/"/g, '\\"')}" "${searchPath}" 2>&1 || grep -rn --include="*.ts" --include="*.tsx" -m 5 "${pattern.replace(/"/g, '\\"')}" "${searchPath}" 2>&1 | head -50`

        try {
          const { stdout } = await execAsync(cmd, { cwd: PROJECT_ROOT, timeout: 15000 })
          return { content: `[搜索: ${pattern}]\n\n${stdout || '未找到匹配'}` }
        } catch {
          return { content: `[搜索: ${pattern}]\n\n未找到匹配` }
        }
      }

      case 'read_spec': {
        const module = args.module as string | undefined
        if (!module) {
          // Read the main spec file
          const specPath = path.join(PROJECT_ROOT, 'videv-spec-v4.md')
          const content = await fs.readFile(specPath, 'utf-8')
          // Return first 10000 chars to avoid overwhelming context
          const preview = content.length > 10000
            ? content.slice(0, 10000) + '\n\n... [文档已截断，请用 read_file 读取完整内容]'
            : content
          return { content: `[主规格文档 videv-spec-v4.md]\n\n${preview}` }
        } else {
          // Read from specs/ directory in userData
          const { app } = await import('electron')
          const specsDir = path.join(app.getPath('userData'), 'specs')
          const specPath = path.join(specsDir, `${module}.md`)
          try {
            const content = await fs.readFile(specPath, 'utf-8')
            return { content: `[模块 Spec: ${module}]\n\n${content}` }
          } catch {
            return { content: `❌ 未找到模块 Spec: ${module}。可用的 Spec 文件在 ${specsDir}`, isError: true }
          }
        }
      }

      default:
        return { content: `❌ 未知工具: ${name}`, isError: true }
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err)
    return { content: `❌ 工具执行失败 [${name}]: ${message}`, isError: true }
  }
}
