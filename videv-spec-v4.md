# ViDev — 可视化 AI 协同开发平台
## 产品开发规格文档 v4.0

> 变更说明（相较 v3.0）：移除 OpenClaw 依赖，改为自研 Agent 运行时；新增可插拔 Orchestrator 架构（任何 Agent 均可成为指挥家）；新增 orchestrator-tools 模块（指挥能力注入层）；新增 Worker Agent 管理；更新配置体系（videv.config.json）。

---

## 目录

1. [产品概述](#1-产品概述)
2. [核心架构](#2-核心架构)
3. [技术选型](#3-技术选型)
4. [Spec-first 工作流](#4-spec-first-工作流)
5. [模块化代码组织](#5-模块化代码组织)
6. [模块详细设计](#6-模块详细设计)
   - 6.1 [core — Electron 主进程](#61-core--electron-主进程)
   - 6.2 [orchestrator — 指挥家层](#62-orchestrator--指挥家层)
   - 6.3 [orchestrator-tools — 指挥能力工具集](#63-orchestrator-tools--指挥能力工具集)
   - 6.4 [workers — Worker Agent 管理](#64-workers--worker-agent-管理)
   - 6.5 [terminal — Terminal 管理](#65-terminal--terminal-管理)
   - 6.6 [playwright — 浏览器自动化](#66-playwright--浏览器自动化)
   - 6.7 [mcp-server — MCP 服务](#67-mcp-server--mcp-服务)
   - 6.8 [database — 数据持久化](#68-database--数据持久化)
   - 6.9 [spec-engine — Spec 引擎](#69-spec-engine--spec-引擎)
   - 6.10 [ui — 渲染层](#610-ui--渲染层)
7. [数据流与通信协议](#7-数据流与通信协议)
8. [配置体系](#8-配置体系)
9. [数据库 Schema](#9-数据库-schema)
10. [目录结构](#10-目录结构)
11. [开发阶段规划](#11-开发阶段规划)
12. [环境依赖与启动](#12-环境依赖与启动)

---

## 1. 产品概述

### 1.1 产品定位

ViDev 是一款基于 Electron 的桌面端 AI 协同开发 IDE。核心特点是**可插拔的 Orchestrator 架构**：任何 LLM Agent（本地/远程/CLI 进程）均可通过注入指挥工具集成为指挥家，调度多个 Worker Agent 协同完成开发任务。Agent 通过 MCP 服务获得完整的视觉感知和应用控制能力。

### 1.2 核心设计理念

**指挥能力与 Agent 实现解耦**

指挥家不是一个固定的 Agent，而是一套可以"穿"在任何 Agent 身上的能力层：

```
任意 Agent（Claude / GPT / 本地模型 / 远程服务 / CLI 进程）
        +
指挥工具集（create_task_graph / spawn_worker / assign_task / ...）
        +
指挥角色定义（System Prompt 注入）
        ↓
= 具备完整指挥能力的 Orchestrator
```

### 1.3 控制目标

| 目标 | 标识 | 控制方式 |
|------|------|---------|
| 用户的 Web 应用 | `web_app` | Playwright 控制内嵌 BrowserView |
| ViDev 自身界面 | `videv_ui` | Playwright connectOverCDP 连接主窗口 |

### 1.4 核心用户场景

1. 用户在 Terminal 输入需求，Orchestrator 自动拆解任务、spawn Worker Agents、协调并行开发
2. 用户随时切换 Orchestrator（从 Claude API 换成本地 Ollama 或远程自定义 Agent）
3. Agent 启动用户 Web 项目，自动化测试交互流程，返回截图和日志
4. 多 Worker 并行开发，通过 MCP Spec Resource 共享接口定义，互不干扰

---

## 2. 核心架构

### 2.1 整体架构图

```
┌──────────────────────────────────────────────────────────────────────────┐
│                            ViDev Electron App                            │
│                                                                          │
│  ┌────────────────────────────────────────────────────────────────────┐  │
│  │                     Renderer Process (React UI)                     │  │
│  │                                                                    │  │
│  │  ┌───────────┐ ┌──────────────┐ ┌───────────────┐ ┌───────────┐  │  │
│  │  │Orchestrator│ │ Monaco Editor│ │   日志面板     │ │  Spec面板 │  │  │
│  │  │控制台      │ │              │ │ Console/Network│ │           │  │  │
│  │  │           │ │              │ │               │ │           │  │  │
│  │  │Task Graph  │ │              │ │               │ │           │  │  │
│  │  │Worker状态  │ │              │ │               │ │           │  │  │
│  │  └───────────┘ └──────────────┘ └───────────────┘ └───────────┘  │  │
│  │                                                                    │  │
│  │  ┌──────────────────────────────────────────────────────────────┐ │  │
│  │  │              内嵌 BrowserView（用户 Web 应用）                │ │  │
│  │  └──────────────────────────────────────────────────────────────┘ │  │
│  │                                                                    │  │
│  │  ┌──────────────────────────────────────────────────────────────┐ │  │
│  │  │  Terminal（Orchestrator 对话入口 + Worker 状态流）             │ │  │
│  │  └──────────────────────────────────────────────────────────────┘ │  │
│  └────────────────────────────────────────────────────────────────────┘  │
│                                  ↕ IPC                                    │
│  ┌────────────────────────────────────────────────────────────────────┐  │
│  │                       Main Process (Node.js)                        │  │
│  │                                                                    │  │
│  │  ┌──────────────────────────────────────────────────────────────┐ │  │
│  │  │                    Orchestrator 层                            │ │  │
│  │  │                                                              │ │  │
│  │  │  OrchestratorAdapter（可替换）                               │ │  │
│  │  │  ├── ClaudeAPIAdapter      直接调用 Anthropic API            │ │  │
│  │  │  ├── OpenAIAdapter         GPT-4o 等                        │ │  │
│  │  │  ├── CLIProcessAdapter     本地终端进程（Claude Code 等）     │ │  │
│  │  │  ├── RemoteAgentAdapter    远程 Agent（HTTP/WebSocket）      │ │  │
│  │  │  └── LocalLLMAdapter       Ollama 本地模型                  │ │  │
│  │  │                                                              │ │  │
│  │  │  makeOrchestrator(adapter)                                   │ │  │
│  │  │  └── 注入 orchestrator-tools + System Prompt                │ │  │
│  │  └──────────────────────────────────────────────────────────────┘ │  │
│  │                          ↓ spawn / assign                           │  │
│  │  ┌──────────────────────────────────────────────────────────────┐ │  │
│  │  │                     Worker Agent 层                           │ │  │
│  │  │                                                              │ │  │
│  │  │  Worker-1（前端）  Worker-2（后端）  Worker-3（测试）          │ │  │
│  │  │  任意 Adapter       任意 Adapter      任意 Adapter            │ │  │
│  │  │  + worker-tools    + worker-tools    + worker-tools          │ │  │
│  │  └──────────────────────────────────────────────────────────────┘ │  │
│  │                          ↕ MCP Protocol                             │  │
│  │  ┌──────────────────────────────────────────────────────────────┐ │  │
│  │  │                    MCP Server (:3100)                         │ │  │
│  │  │                                                              │ │  │
│  │  │  通用 Tools              Orchestrator Tools    Resources      │ │  │
│  │  │  screenshot()            create_task_graph()  project://     │ │  │
│  │  │  click/type/scroll       spawn_worker()       agents://      │ │  │
│  │  │  get_console_logs()      assign_task()        visual://      │ │  │
│  │  │  get_network_log()       send_to_worker()     network://     │ │  │
│  │  │  start_app()             get_worker_status()  specs://       │ │  │
│  │  │  snapshot_before/after   terminate_worker()   orchestrator:/ │ │  │
│  │  └──────────────────────────────────────────────────────────────┘ │  │
│  │                          ↕                                          │  │
│  │  ┌──────────────────────────────────────────────────────────────┐ │  │
│  │  │              Playwright 控制层 + SQLite 数据库                │ │  │
│  │  └──────────────────────────────────────────────────────────────┘ │  │
│  └────────────────────────────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────────────────────┘
```

### 2.2 核心设计原则

**指挥能力可注入**：任何 Agent 通过 `makeOrchestrator()` 函数注入指挥工具集和角色定义，即可成为 Orchestrator，不依赖特定框架。

**Adapter 统一接口**：所有 Agent（本地/远程/CLI）实现统一的 `OrchestratorAdapter` 接口，对上层透明。

**MCP 作为唯一能力通道**：Orchestrator 和 Worker 的所有能力（视觉、交互、任务管理、上下文）均通过 MCP Tools/Resources 获取。

**Playwright 统一控制**：浏览器自动化、console 监听、网络拦截全部由 Playwright 负责。

**模块单一职责**：每个文件只做一件事，模块间通过明确接口通信。

**Spec 即契约**：任何模块开发前先产出 Spec，通过 MCP Resource 实时共享。

---

## 3. 技术选型

| 层次 | 技术 | 版本 | 用途 |
|------|------|------|------|
| 桌面框架 | Electron | 32+ | 主应用容器 |
| 前端框架 | React + TypeScript | 18+ | UI 渲染 |
| 构建工具 | electron-vite | latest | 开发/构建 |
| 代码编辑器 | Monaco Editor | latest | 内嵌代码编辑 |
| Terminal | xterm.js + node-pty | latest | 内嵌终端 |
| 图片标注 | Excalidraw | latest | 截图圈注标注 |
| LLM 调用 | Anthropic SDK / OpenAI SDK / Ollama | latest | Agent 大脑（可替换）|
| MCP 框架 | @modelcontextprotocol/sdk | latest | MCP Server |
| 浏览器自动化 | Playwright | latest | 浏览器控制 |
| 数据库 | better-sqlite3 | latest | 本地持久化 |
| 视觉 Diff | pixelmatch + pngjs | latest | Before/After 对比 |
| Spec 文件监听 | chokidar | latest | specs/ 目录变更监听 |

---

## 4. Spec-first 工作流

### 4.1 工作流定义

```
收到开发任务
      ↓
读取已有 Spec（project://specs）
      ↓
产出/更新本模块 Spec（specs/{module}.md）
      ↓
按 Spec 实现代码
      ↓
运行验证（Playwright 自动化）
      ↓
发现问题 → 更新 Spec → 修复 → 重新验证
      ↓
标记 Spec 状态为 stable
```

### 4.2 Spec 文档格式

```markdown
# {模块名} Spec

## 状态
draft | in-progress | stable | deprecated

## 职责
本模块负责什么，明确不负责什么

## 对外接口
\`\`\`typescript
export function doSomething(params: Params): Promise<Result>
\`\`\`

## 数据结构
\`\`\`typescript
interface Params { ... }
interface Result { ... }
\`\`\`

## 依赖模块
- 依赖 {module-a}：用于 ...

## 不依赖
- 不直接依赖 {module-x}

## MCP Tools/Resources（如适用）

## 边界条件与错误处理

## 变更记录
- {日期} {AgentId}：{变更描述}
```

### 4.3 CLAUDE.md（Agent 开发规范）

```markdown
# ViDev Agent 开发规范

## Spec-first 规则（必须遵守）
1. 开发任何模块前，先读取 project://specs 下所有已有 Spec
2. 产出本模块 Spec，状态标记为 draft，再开始开发
3. 开始开发时更新状态为 in-progress
4. 验证通过后更新状态为 stable
5. 每次接口变更都更新 Spec 并追加变更记录

## 模块化规则（必须遵守）
1. 每个文件只做一件事（单一职责）
2. 模块间只通过导出接口通信
3. 禁止访问其他模块的内部实现
4. 禁止循环依赖

## 开发流程
1. 代码修改前调用 snapshot_before
2. 修改完成后调用 snapshot_after
3. 调用 get_console_logs 检查错误
4. 调用 get_network_log 验证 API 请求

## 禁止
- 没有 Spec 直接写代码
- 一个文件混合多个模块职责
- 跨模块访问内部实现
```

---

## 5. 模块化代码组织

### 5.1 依赖层次

```
ui（渲染层）
      ↓ IPC
core（主进程入口与编排）
      ↓
┌──────────────────────────────────────────────┐
│  orchestrator  │  workers  │  terminal       │
└──────────────────────────────────────────────┘
      ↓
┌──────────────────────────────────────────────┐
│  orchestrator-tools  │  playwright           │
└──────────────────────────────────────────────┘
      ↓
┌──────────────────────────────────────────────┐
│  mcp-server  │  database  │  spec-engine     │
└──────────────────────────────────────────────┘
```

### 5.2 模块职责速览

| 模块 | 路径 | 职责 |
|------|------|------|
| core | `src/main/core/` | Electron 窗口、BrowserView、服务启动编排 |
| orchestrator | `src/main/orchestrator/` | Adapter 接口、各类 Adapter 实现、makeOrchestrator 注入函数 |
| orchestrator-tools | `src/main/orchestrator-tools/` | 指挥专属 MCP Tools（任务管理、Worker 管理） |
| workers | `src/main/workers/` | Worker Agent 生命周期管理、消息路由 |
| terminal | `src/main/terminal/` | node-pty 进程管理、xterm.js IPC 桥接 |
| playwright | `src/main/playwright/` | 浏览器自动化、console/network 监听 |
| mcp-server | `src/main/mcp-server/` | MCP Server、Tools 注册、Resources 注册 |
| database | `src/main/database/` | SQLite 连接、Schema、查询封装 |
| spec-engine | `src/main/spec-engine/` | Spec 文件读写、变更监听、MCP Resource 暴露 |
| ui | `src/renderer/` | React 组件、实时日志、Orchestrator 控制台 |

---

## 6. 模块详细设计

### 6.1 core — Electron 主进程

**职责**：应用生命周期管理、BrowserWindow/BrowserView 创建、各服务启动编排、IPC 通道注册。不包含任何业务逻辑。

```typescript
// core/index.ts
app.whenReady().then(async () => {
  await initDatabase()
  await initSpecEngine()
  await startMCPServer({ port: 3100 })

  const mainWindow = createMainWindow()
  const browserView = createBrowserView()
  mainWindow.addBrowserView(browserView)

  await connectPlaywright({ debugPort: 9222 })

  // 从配置加载并初始化 Orchestrator
  const config = loadConfig()
  const orchestrator = await initOrchestrator(config.orchestrator)

  registerIpcHandlers({ mainWindow, browserView, orchestrator })

  mainWindow.loadURL(
    process.env.VITE_DEV_SERVER_URL ??
    path.join(__dirname, '../renderer/index.html')
  )
})
```

**文件拆分**：

```
src/main/core/
  index.ts          # 启动入口与服务编排
  window.ts         # BrowserWindow 创建与配置
  browser-view.ts   # BrowserView + CDP 端口暴露
  ipc.ts            # 所有 IPC 通道统一注册
  config-loader.ts  # 读取 videv.config.json
```

---

### 6.2 orchestrator — 指挥家层

**职责**：定义统一的 Adapter 接口；实现各类 Adapter（Claude API / OpenAI / CLI 进程 / 远程 Agent / 本地 LLM）；提供 `makeOrchestrator()` 注入函数，将任意 Adapter 升级为具备完整指挥能力的 Orchestrator。

**文件拆分**：

```
src/main/orchestrator/
  types.ts                  # OrchestratorAdapter 接口定义
  make-orchestrator.ts      # 指挥能力注入函数（核心）
  runner.ts                 # Orchestrator 主循环（工具调用 + 流式输出）
  adapters/
    claude-api.ts           # 直接调用 Anthropic API
    openai.ts               # OpenAI / 兼容接口
    cli-process.ts          # 本地 CLI 进程（stdin/stdout 通信）
    remote-agent.ts         # 远程 Agent（HTTP SSE / WebSocket）
    local-llm.ts            # Ollama 等本地 LLM
```

**核心接口定义**：

```typescript
// orchestrator/types.ts

export interface Message {
  role: 'user' | 'assistant' | 'tool'
  content: string
  toolCallId?: string
  toolName?: string
}

export interface ToolCall {
  id: string
  name: string
  args: Record<string, unknown>
}

export interface LLMResponse {
  type: 'text' | 'tool_calls' | 'error'
  text?: string
  toolCalls?: ToolCall[]
  error?: string
}

export interface OrchestratorAdapter {
  readonly id: string
  readonly name: string

  // 生命周期
  connect(): Promise<void>
  disconnect(): Promise<void>
  isReady(): boolean

  // 核心调用：传入对话历史 + 可用工具定义，返回 LLM 响应
  call(messages: Message[], tools: ToolDef[]): Promise<LLMResponse>

  // 流式版本：逐 token 输出
  stream(messages: Message[], tools: ToolDef[]): AsyncIterable<string>

  // Adapter 自身的 System Prompt（可为空）
  baseSystemPrompt?: string
}

export interface OrchestratorContext {
  workerId: string
  projectPath: string
  mcpServerUrl: string
}
```

**核心注入函数**：

```typescript
// orchestrator/make-orchestrator.ts
import { ORCHESTRATOR_SYSTEM_PROMPT } from './prompts'
import { ORCHESTRATOR_TOOLS } from '../orchestrator-tools'
import type { OrchestratorAdapter } from './types'

export interface Orchestrator extends OrchestratorAdapter {
  // 注入后额外具备的方法
  runTask(userInput: string, onChunk: (text: string) => void): Promise<void>
}

export function makeOrchestrator(adapter: OrchestratorAdapter): Orchestrator {
  // 合并 System Prompt：指挥角色定义 prepend 到 Adapter 自身的 Prompt
  const mergedSystemPrompt = [
    ORCHESTRATOR_SYSTEM_PROMPT,
    adapter.baseSystemPrompt
  ].filter(Boolean).join('\n\n---\n\n')

  return {
    ...adapter,

    async runTask(userInput: string, onChunk: (text: string) => void) {
      await runOrchestratorLoop({
        adapter,
        systemPrompt: mergedSystemPrompt,
        // 通用 MCP Tools + 指挥专属 Tools
        tools: [...GENERAL_MCP_TOOLS, ...ORCHESTRATOR_TOOLS],
        userInput,
        onChunk
      })
    }
  }
}

// orchestrator/prompts.ts
export const ORCHESTRATOR_SYSTEM_PROMPT = `
# 你是 ViDev 的 AI 指挥家

## 核心职责
你负责协调多个 Worker Agent 共同完成复杂的软件开发任务。
你是唯一与用户直接对话的 Agent，Worker 只接受你的指令。

## 工作流程
1. 收到用户任务后，先读取 project://specs 和 project://context 了解项目现状
2. 用 create_task_graph 把任务拆解，明确每个子任务的依赖关系和预期产出
3. 用 spawn_worker 创建合适角色的 Worker，传入明确的职责描述
4. 用 assign_task + send_message_to_worker 传递具体指令
5. 通过 get_all_worker_status 监控进度，处理阻塞和失败
6. 所有任务完成后，用 screenshot 确认最终状态，向用户汇报

## 决策原则
- 能并行的任务绝不串行
- 每个 Worker 只做一件事，职责明确
- 遇到不确定时，先 screenshot 观察当前状态再决策
- 每一步决策都记录到 orchestrator://log
- 任务失败时，先分析原因（查看 console_logs / network_log），再决定重试或重规划

## 你不做的事
- 不直接写代码（交给 Worker）
- 不直接操作文件（交给 Worker）
- 不跳过 Spec 直接开发
`.trim()
```

**Orchestrator 主循环**：

```typescript
// orchestrator/runner.ts
import { executeMCPTool } from '../mcp-server/client'
import type { OrchestratorAdapter, Message, ToolDef } from './types'

interface RunLoopOptions {
  adapter: OrchestratorAdapter
  systemPrompt: string
  tools: ToolDef[]
  userInput: string
  onChunk: (text: string) => void
}

export async function runOrchestratorLoop(options: RunLoopOptions): Promise<void> {
  const { adapter, systemPrompt, tools, userInput, onChunk } = options

  const messages: Message[] = [
    { role: 'user', content: userInput }
  ]

  // 主循环：LLM 调用 → 工具执行 → 再次调用，直到 LLM 输出纯文本
  while (true) {
    const response = await adapter.call(messages, tools)

    if (response.type === 'error') {
      onChunk(`[Error] ${response.error}`)
      break
    }

    // LLM 决定调用工具
    if (response.type === 'tool_calls' && response.toolCalls) {
      messages.push({
        role: 'assistant',
        content: JSON.stringify(response.toolCalls)
      })

      // 并行执行所有工具调用
      const toolResults = await Promise.all(
        response.toolCalls.map(async (call) => {
          const result = await executeMCPTool(call.name, call.args)
          return {
            role: 'tool' as const,
            content: JSON.stringify(result),
            toolCallId: call.id,
            toolName: call.name
          }
        })
      )

      messages.push(...toolResults)
      continue // 带工具结果再次调用 LLM
    }

    // LLM 输出纯文本，流式推送给用户
    if (response.type === 'text' && response.text) {
      // 流式输出
      for await (const chunk of adapter.stream(messages, tools)) {
        onChunk(chunk)
      }
      break
    }
  }
}
```

**各类 Adapter 实现**：

```typescript
// orchestrator/adapters/claude-api.ts
import Anthropic from '@anthropic-ai/sdk'
import type { OrchestratorAdapter, Message, LLMResponse, ToolDef } from '../types'

export class ClaudeAPIAdapter implements OrchestratorAdapter {
  readonly id: string
  readonly name = 'Claude API'
  private client: Anthropic

  constructor(private config: {
    id: string
    apiKey: string
    model: string
    maxTokens?: number
  }) {
    this.id = config.id
    this.client = new Anthropic({ apiKey: config.apiKey })
  }

  async connect() { /* API 无需连接 */ }
  async disconnect() { }
  isReady() { return true }

  async call(messages: Message[], tools: ToolDef[]): Promise<LLMResponse> {
    const response = await this.client.messages.create({
      model: this.config.model,
      max_tokens: this.config.maxTokens ?? 8192,
      tools: tools.map(t => ({
        name: t.name,
        description: t.description,
        input_schema: t.inputSchema
      })),
      messages: messages.map(m => ({
        role: m.role === 'tool' ? 'user' : m.role,
        content: m.content
      }))
    })

    if (response.stop_reason === 'tool_use') {
      return {
        type: 'tool_calls',
        toolCalls: response.content
          .filter(b => b.type === 'tool_use')
          .map(b => ({
            id: (b as any).id,
            name: (b as any).name,
            args: (b as any).input
          }))
      }
    }

    return {
      type: 'text',
      text: response.content
        .filter(b => b.type === 'text')
        .map(b => (b as any).text)
        .join('')
    }
  }

  async *stream(messages: Message[], tools: ToolDef[]): AsyncIterable<string> {
    const stream = this.client.messages.stream({
      model: this.config.model,
      max_tokens: this.config.maxTokens ?? 8192,
      tools: tools.map(t => ({
        name: t.name,
        description: t.description,
        input_schema: t.inputSchema
      })),
      messages: messages.map(m => ({
        role: m.role === 'tool' ? 'user' : m.role,
        content: m.content
      }))
    })

    for await (const event of stream) {
      if (event.type === 'content_block_delta' &&
          event.delta.type === 'text_delta') {
        yield event.delta.text
      }
    }
  }
}

// orchestrator/adapters/cli-process.ts
import { spawn, ChildProcess } from 'child_process'
import { createInterface } from 'readline'
import type { OrchestratorAdapter, Message, LLMResponse, ToolDef } from '../types'

export class CLIProcessAdapter implements OrchestratorAdapter {
  readonly id: string
  readonly name: string
  private process: ChildProcess | null = null
  private ready = false

  constructor(private config: {
    id: string
    name: string
    command: string
    args: string[]
    cwd?: string
    env?: Record<string, string>
  }) {
    this.id = config.id
    this.name = config.name
  }

  async connect() {
    this.process = spawn(this.config.command, this.config.args, {
      cwd: this.config.cwd,
      env: { ...process.env, ...this.config.env },
      stdio: ['pipe', 'pipe', 'pipe']
    })
    this.ready = true
  }

  async disconnect() {
    this.process?.kill()
    this.process = null
    this.ready = false
  }

  isReady() { return this.ready && this.process !== null }

  async call(messages: Message[], tools: ToolDef[]): Promise<LLMResponse> {
    // 将对话历史和工具定义序列化，通过 stdin 发送
    const payload = JSON.stringify({ messages, tools }) + '\n'
    this.process!.stdin!.write(payload)

    // 从 stdout 读取一行 JSON 响应
    return new Promise((resolve) => {
      const rl = createInterface({ input: this.process!.stdout! })
      rl.once('line', (line) => {
        rl.close()
        resolve(JSON.parse(line))
      })
    })
  }

  async *stream(messages: Message[], tools: ToolDef[]): AsyncIterable<string> {
    // CLI 进程逐行输出流式内容
    const payload = JSON.stringify({ messages, tools, stream: true }) + '\n'
    this.process!.stdin!.write(payload)

    const rl = createInterface({ input: this.process!.stdout! })
    for await (const line of rl) {
      if (line === '[DONE]') break
      yield line
    }
  }
}

// orchestrator/adapters/remote-agent.ts
import type { OrchestratorAdapter, Message, LLMResponse, ToolDef } from '../types'

export class RemoteAgentAdapter implements OrchestratorAdapter {
  readonly id: string
  readonly name: string
  private connected = false

  constructor(private config: {
    id: string
    name: string
    endpoint: string
    auth?: string
    protocol: 'http-sse' | 'websocket'
  }) {
    this.id = config.id
    this.name = config.name
  }

  async connect() {
    // 测试连通性
    const res = await fetch(`${this.config.endpoint}/health`, {
      headers: this.config.auth
        ? { Authorization: `Bearer ${this.config.auth}` }
        : {}
    })
    if (!res.ok) throw new Error(`Remote agent not reachable: ${this.config.endpoint}`)
    this.connected = true
  }

  async disconnect() { this.connected = false }
  isReady() { return this.connected }

  async call(messages: Message[], tools: ToolDef[]): Promise<LLMResponse> {
    const res = await fetch(`${this.config.endpoint}/run`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(this.config.auth ? { Authorization: `Bearer ${this.config.auth}` } : {})
      },
      body: JSON.stringify({ messages, tools })
    })
    return res.json()
  }

  async *stream(messages: Message[], tools: ToolDef[]): AsyncIterable<string> {
    const res = await fetch(`${this.config.endpoint}/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(this.config.auth ? { Authorization: `Bearer ${this.config.auth}` } : {})
      },
      body: JSON.stringify({ messages, tools })
    })

    const reader = res.body!.getReader()
    const decoder = new TextDecoder()

    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      yield decoder.decode(value)
    }
  }
}

// orchestrator/adapters/local-llm.ts
import OpenAI from 'openai'  // Ollama 兼容 OpenAI 接口
import type { OrchestratorAdapter, Message, LLMResponse, ToolDef } from '../types'

export class LocalLLMAdapter implements OrchestratorAdapter {
  readonly id: string
  readonly name: string
  private client: OpenAI

  constructor(private config: {
    id: string
    name: string
    baseUrl: string   // e.g. http://localhost:11434/v1
    model: string     // e.g. qwen2.5-coder:32b
  }) {
    this.id = config.id
    this.name = config.name
    this.client = new OpenAI({
      baseURL: config.baseUrl,
      apiKey: 'ollama'  // Ollama 不需要真实 key
    })
  }

  async connect() { }
  async disconnect() { }
  isReady() { return true }

  async call(messages: Message[], tools: ToolDef[]): Promise<LLMResponse> {
    const response = await this.client.chat.completions.create({
      model: this.config.model,
      messages: messages.map(m => ({ role: m.role as any, content: m.content })),
      tools: tools.map(t => ({
        type: 'function' as const,
        function: { name: t.name, description: t.description, parameters: t.inputSchema }
      }))
    })

    const choice = response.choices[0]

    if (choice.finish_reason === 'tool_calls') {
      return {
        type: 'tool_calls',
        toolCalls: choice.message.tool_calls!.map(tc => ({
          id: tc.id,
          name: tc.function.name,
          args: JSON.parse(tc.function.arguments)
        }))
      }
    }

    return { type: 'text', text: choice.message.content ?? '' }
  }

  async *stream(messages: Message[], tools: ToolDef[]): AsyncIterable<string> {
    const stream = await this.client.chat.completions.create({
      model: this.config.model,
      messages: messages.map(m => ({ role: m.role as any, content: m.content })),
      stream: true
    })

    for await (const chunk of stream) {
      const delta = chunk.choices[0]?.delta?.content
      if (delta) yield delta
    }
  }
}
```

---

### 6.3 orchestrator-tools — 指挥能力工具集

**职责**：定义并实现 Orchestrator 专属的 MCP Tools。这些工具只有 Orchestrator 才会调用，Worker 不具备。每个文件负责一组相关工具。

**文件拆分**：

```
src/main/orchestrator-tools/
  index.ts              # 汇总导出所有指挥工具定义
  task-management.ts    # create_task_graph, assign_task, update_task_status,
                        # get_task_graph, mark_task_done, wait_for_task, get_task_result
  worker-management.ts  # spawn_worker, send_message_to_worker,
                        # get_all_worker_status, terminate_worker
  broadcast.ts          # broadcast_context（向所有 Worker 广播上下文更新）
  log.ts                # write_orchestrator_log（决策记录）
```

**完整工具定义**：

```typescript
// orchestrator-tools/task-management.ts
import { db } from '../database'
import { triggerResourceUpdate } from '../mcp-server/resources/subscription'

export const taskManagementToolDefs = [
  {
    name: 'create_task_graph',
    description: `把用户需求拆解成有依赖关系的任务图，写入 project://tasks。
      每个任务需指定：标题、描述、分配的 Worker 角色、依赖的任务 ID 列表。
      调用后立即返回任务图，Orchestrator 可基于此调度 Worker。`,
    inputSchema: {
      type: 'object',
      required: ['tasks'],
      properties: {
        tasks: {
          type: 'array',
          items: {
            type: 'object',
            required: ['id', 'title', 'description', 'workerRole'],
            properties: {
              id: { type: 'string', description: '任务唯一 ID，如 task-auth-spec' },
              title: { type: 'string' },
              description: { type: 'string', description: '详细任务说明，Worker 将基于此执行' },
              workerRole: { type: 'string', description: 'Worker 角色，如 frontend / backend / test' },
              dependsOn: {
                type: 'array',
                items: { type: 'string' },
                description: '依赖的任务 ID 列表，这些任务完成后本任务才能开始',
                default: []
              },
              priority: { type: 'number', default: 0 }
            }
          }
        }
      }
    }
  },
  {
    name: 'assign_task',
    description: '把指定任务分配给某个 Worker，任务状态变为 running。',
    inputSchema: {
      type: 'object',
      required: ['taskId', 'workerId'],
      properties: {
        taskId: { type: 'string' },
        workerId: { type: 'string' }
      }
    }
  },
  {
    name: 'get_task_graph',
    description: '获取当前完整任务图，包含所有任务的状态、依赖关系和 Worker 分配情况。',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'mark_task_done',
    description: '标记任务完成，记录产出摘要，触发下游依赖任务解锁（状态变为 pending-ready）。',
    inputSchema: {
      type: 'object',
      required: ['taskId'],
      properties: {
        taskId: { type: 'string' },
        resultSummary: { type: 'string', description: '任务产出摘要，供其他 Worker 参考' }
      }
    }
  },
  {
    name: 'wait_for_task',
    description: '阻塞等待某个任务完成，完成后返回任务结果。用于串行依赖场景。',
    inputSchema: {
      type: 'object',
      required: ['taskId'],
      properties: {
        taskId: { type: 'string' },
        timeout: { type: 'number', description: '超时毫秒数', default: 120000 }
      }
    }
  },
  {
    name: 'get_task_result',
    description: '获取已完成任务的产出详情。',
    inputSchema: {
      type: 'object',
      required: ['taskId'],
      properties: { taskId: { type: 'string' } }
    }
  }
]

// 工具处理函数
export async function handleTaskManagementTool(name: string, args: any) {
  switch (name) {
    case 'create_task_graph': {
      const stmt = db.prepare(`
        INSERT OR REPLACE INTO tasks
          (id, title, description, worker_role, depends_on, status, priority, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, 'pending', ?, datetime('now'), datetime('now'))
      `)
      for (const task of args.tasks) {
        stmt.run(
          task.id, task.title, task.description, task.workerRole,
          JSON.stringify(task.dependsOn ?? []), task.priority ?? 0
        )
      }
      triggerResourceUpdate('project://tasks')
      const tasks = db.prepare('SELECT * FROM tasks ORDER BY priority DESC').all()
      return { content: [{ type: 'text', text: `任务图已创建，共 ${args.tasks.length} 个任务\n${JSON.stringify(tasks, null, 2)}` }] }
    }

    case 'assign_task': {
      db.prepare(`
        UPDATE tasks SET worker_id = ?, status = 'running', updated_at = datetime('now')
        WHERE id = ?
      `).run(args.workerId, args.taskId)
      triggerResourceUpdate('project://tasks')
      return { content: [{ type: 'text', text: `任务 ${args.taskId} 已分配给 Worker ${args.workerId}` }] }
    }

    case 'get_task_graph': {
      const tasks = db.prepare('SELECT * FROM tasks ORDER BY priority DESC').all()
      return { content: [{ type: 'text', text: JSON.stringify(tasks, null, 2) }] }
    }

    case 'mark_task_done': {
      db.prepare(`
        UPDATE tasks SET status = 'done', result_summary = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(args.resultSummary ?? '', args.taskId)

      // 检查哪些下游任务的依赖已全部完成，解锁它们
      const allTasks = db.prepare('SELECT * FROM tasks').all() as any[]
      for (const task of allTasks) {
        if (task.status !== 'pending') continue
        const deps = JSON.parse(task.depends_on ?? '[]') as string[]
        const allDone = deps.every(depId =>
          allTasks.find(t => t.id === depId)?.status === 'done'
        )
        if (allDone) {
          db.prepare(`UPDATE tasks SET status = 'pending-ready' WHERE id = ?`).run(task.id)
        }
      }

      triggerResourceUpdate('project://tasks')
      return { content: [{ type: 'text', text: `任务 ${args.taskId} 已标记完成` }] }
    }

    case 'wait_for_task': {
      const timeout = args.timeout ?? 120000
      const start = Date.now()
      while (Date.now() - start < timeout) {
        const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(args.taskId) as any
        if (task?.status === 'done') {
          return { content: [{ type: 'text', text: `任务完成：${task.result_summary}` }] }
        }
        await new Promise(r => setTimeout(r, 1000))
      }
      return { content: [{ type: 'text', text: `等待超时：任务 ${args.taskId} 未在规定时间内完成` }], isError: true }
    }

    case 'get_task_result': {
      const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(args.taskId) as any
      if (!task) return { content: [{ type: 'text', text: '任务不存在' }], isError: true }
      return { content: [{ type: 'text', text: JSON.stringify(task, null, 2) }] }
    }
  }
}
```

```typescript
// orchestrator-tools/worker-management.ts
import { spawnWorker, getWorker, getAllWorkers, terminateWorker } from '../workers'

export const workerManagementToolDefs = [
  {
    name: 'spawn_worker',
    description: `创建一个新的 Worker Agent，赋予它明确的角色和职责。
      Worker 会继承 Orchestrator 的 MCP 连接，具备所有通用工具能力（截图、交互、日志等）。
      返回 workerId，后续用此 ID 向 Worker 发指令。`,
    inputSchema: {
      type: 'object',
      required: ['role', 'systemPrompt'],
      properties: {
        role: {
          type: 'string',
          description: 'Worker 角色标识，如 frontend / backend / test / devops'
        },
        systemPrompt: {
          type: 'string',
          description: '该 Worker 的职责描述，会作为其 System Prompt 注入'
        },
        adapterConfig: {
          type: 'object',
          description: '可选：指定该 Worker 使用的 Adapter（不填则使用默认 Adapter）',
          properties: {
            type: { type: 'string', enum: ['claude-api', 'openai', 'local-llm', 'cli-process', 'remote-agent'] },
            model: { type: 'string' }
          }
        }
      }
    }
  },
  {
    name: 'send_message_to_worker',
    description: '向指定 Worker 发送指令，Worker 会立即处理并异步执行。',
    inputSchema: {
      type: 'object',
      required: ['workerId', 'message'],
      properties: {
        workerId: { type: 'string' },
        message: { type: 'string', description: '给 Worker 的具体指令' },
        waitForReply: {
          type: 'boolean',
          description: '是否等待 Worker 回复后再返回（同步模式）',
          default: false
        }
      }
    }
  },
  {
    name: 'get_all_worker_status',
    description: '获取所有当前活跃 Worker 的状态，包括角色、当前任务、最后更新时间。',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'terminate_worker',
    description: '任务完成后销毁 Worker，释放资源。',
    inputSchema: {
      type: 'object',
      required: ['workerId'],
      properties: { workerId: { type: 'string' } }
    }
  }
]

export async function handleWorkerManagementTool(name: string, args: any) {
  switch (name) {
    case 'spawn_worker': {
      const worker = await spawnWorker({
        role: args.role,
        systemPrompt: args.systemPrompt,
        adapterConfig: args.adapterConfig
      })
      return {
        content: [{
          type: 'text',
          text: `Worker 已创建：ID=${worker.id}，角色=${args.role}`
        }]
      }
    }

    case 'send_message_to_worker': {
      const worker = getWorker(args.workerId)
      if (!worker) {
        return { content: [{ type: 'text', text: `Worker ${args.workerId} 不存在` }], isError: true }
      }
      if (args.waitForReply) {
        const reply = await worker.sendAndWait(args.message)
        return { content: [{ type: 'text', text: reply }] }
      }
      worker.send(args.message)
      return { content: [{ type: 'text', text: `指令已发送给 Worker ${args.workerId}` }] }
    }

    case 'get_all_worker_status': {
      const workers = getAllWorkers()
      const status = workers.map(w => ({
        id: w.id, role: w.role, status: w.status,
        currentTask: w.currentTask, lastUpdate: w.lastUpdate
      }))
      return { content: [{ type: 'text', text: JSON.stringify(status, null, 2) }] }
    }

    case 'terminate_worker': {
      await terminateWorker(args.workerId)
      return { content: [{ type: 'text', text: `Worker ${args.workerId} 已终止` }] }
    }
  }
}
```

---

### 6.4 workers — Worker Agent 管理

**职责**：Worker Agent 的创建、消息路由、状态管理、生命周期销毁。Worker 本质上是一个 Adapter 实例，注入了 Worker 角色 Prompt 和通用 MCP Tools（不含指挥工具）。

**文件拆分**：

```
src/main/workers/
  worker.ts             # Worker 类定义，封装 Adapter + 消息队列
  worker-registry.ts    # 全局 Worker 注册表（spawn/get/list/terminate）
  worker-prompts.ts     # 各类 Worker 角色的 System Prompt 模板
  worker-runner.ts      # Worker 任务执行主循环（与 Orchestrator runner 相同逻辑）
```

**对外接口**：

```typescript
// workers/worker-registry.ts
export interface WorkerInstance {
  id: string
  role: string
  status: 'idle' | 'running' | 'done' | 'error'
  currentTask: string | null
  lastUpdate: number
  send(message: string): void
  sendAndWait(message: string, timeout?: number): Promise<string>
  terminate(): Promise<void>
}

export async function spawnWorker(options: {
  role: string
  systemPrompt: string
  adapterConfig?: Partial<AdapterConfig>
}): Promise<WorkerInstance>

export function getWorker(workerId: string): WorkerInstance | undefined
export function getAllWorkers(): WorkerInstance[]
export function terminateWorker(workerId: string): Promise<void>
```

**Worker 角色 Prompt 模板**：

```typescript
// workers/worker-prompts.ts

// 每个 Worker 都注入这个基础 Prompt
export const WORKER_BASE_PROMPT = `
# 你是 ViDev 的 Worker Agent

## 基本原则
- 你只接受来自 Orchestrator 的指令，不直接与用户对话
- 完成任务后，通过更新 project://tasks 中的任务状态向 Orchestrator 汇报
- 开发任何模块前，先读取 project://specs，产出 Spec 后再写代码
- 代码修改前调用 snapshot_before，修改后调用 snapshot_after
- 每次操作后调用 get_console_logs 检查是否有错误

## 你不做的事
- 不创建新的 Worker（那是 Orchestrator 的职责）
- 不修改任务图（只能更新自己负责的任务状态）
`.trim()

// 特定角色的附加描述（由 Orchestrator 在 spawn_worker 时传入）
// 例：
// "你是前端开发工程师，负责实现 React 组件。技术栈：React + TypeScript + Tailwind。"
// "你是后端开发工程师，负责实现 RESTful API。技术栈：Node.js + Express + PostgreSQL。"
// "你是测试工程师，负责通过 Playwright 验证功能是否正确实现。"
```

---

### 6.5 terminal — Terminal 管理

**职责**：xterm.js + node-pty 进程管理；Orchestrator 输入/输出流的 IPC 桥接。移除了 OpenClaw 相关逻辑，Terminal 现在直接连接自研 Orchestrator。

**文件拆分**：

```
src/main/terminal/
  pty-manager.ts      # node-pty 进程生命周期（用于 CLI Process Adapter）
  orchestrator-bridge.ts  # 将 Orchestrator 输出流式写入 Terminal UI
  ipc-bridge.ts       # Terminal IPC 事件处理
```

**Orchestrator 与 Terminal 的连接**：

```typescript
// terminal/orchestrator-bridge.ts
import { mainWindow } from '../core'
import type { Orchestrator } from '../orchestrator'

export function connectOrchestratorToTerminal(orchestrator: Orchestrator) {
  // 监听来自 Terminal UI 的用户输入
  ipcMain.handle('orchestrator:input', async (_, input: string) => {
    await orchestrator.runTask(input, (chunk) => {
      // 流式输出推送到 Terminal UI
      mainWindow?.webContents.send('orchestrator:output', chunk)
    })
  })
}
```

---

### 6.6 playwright — 浏览器自动化

与 v3.0 完全相同，无变化。

```
src/main/playwright/
  connection.ts
  visual.ts
  interact.ts
  wait.ts
  evaluate.ts
  console-listener.ts
  network-listener.ts
  snapshot.ts
```

---

### 6.7 mcp-server — MCP 服务

**职责**：MCP Server 启动；注册通用 Tools（browser + logs + snapshot）和 Orchestrator 专属 Tools；注册所有 Resources。Orchestrator 和 Worker 连接同一个 MCP Server，但 Orchestrator 专属工具只对 Orchestrator 的 session 可见（通过 session role 过滤）。

**文件拆分**：

```
src/main/mcp-server/
  index.ts                    # Server 启动，session 管理
  tools/
    index.ts                  # 汇总注册（通用 + 指挥）
    browser-visual.ts         # screenshot, get_dom
    browser-interact.ts       # click, type, press, scroll, drag, hover
    browser-wait.ts           # wait_for, wait_for_network, wait_for_load
    browser-run.ts            # start_app, navigate, reload, eval_js
    logs.ts                   # get_console_logs, get_network_log, clear_logs
    snapshot.ts               # snapshot_before, snapshot_after, get_visual_diff
    orchestrator-bridge.ts    # 桥接 orchestrator-tools 的工具到 MCP
  resources/
    index.ts
    subscription.ts           # 订阅管理器
    project.ts                # project://context, project://tasks
    agents.ts                 # agents://status
    visual.ts                 # visual://annotations, visual://errors
    network.ts                # network://recent
    specs.ts                  # project://specs/{module}
    orchestrator.ts           # orchestrator://log
```

**MCP Resource URI 完整列表**：

```
project://context          项目整体上下文
project://tasks            任务图（含依赖关系和状态）
agents://status            所有 Worker 当前状态
visual://annotations       用户最新标注
visual://errors            最近 JS 运行时错误
network://recent           最近网络请求
project://specs/{module}   各模块 Spec 文档
orchestrator://log         Orchestrator 决策日志
```

---

### 6.8 database — 数据持久化

与 v3.0 相同结构，新增 `tasks` 表的字段（`worker_id`, `worker_role`, `depends_on`, `result_summary`）和 `orchestrator_logs` 表。

**文件拆分**：

```
src/main/database/
  connection.ts
  schema.ts
  console-logs.ts
  network-logs.ts
  snapshots.ts
  context-store.ts
  agent-status.ts
  tasks.ts              # 扩展支持 Task Graph 字段
  annotations.ts
  orchestrator-logs.ts  # 新增：Orchestrator 决策日志
```

---

### 6.9 spec-engine — Spec 引擎

与 v3.0 完全相同，无变化。

```
src/main/spec-engine/
  reader.ts
  writer.ts
  watcher.ts
  template.ts
```

---

### 6.10 ui — 渲染层

新增 Orchestrator 控制台组件（任务图可视化、Worker 状态面板、Adapter 切换）。

**文件拆分**：

```
src/renderer/
  App.tsx
  components/
    orchestrator/
      OrchestratorConsole.tsx     # Orchestrator 对话界面（替代 Terminal Tab）
      TaskGraph.tsx               # 任务依赖图可视化
      WorkerStatusPanel.tsx       # 所有 Worker 实时状态
      AdapterSwitcher.tsx         # 切换 Orchestrator Adapter
    terminal/
      AgentTerminal.tsx           # Worker 的 Terminal 输出（只读，展示 Worker 执行过程）
      TerminalManager.tsx
    editor/
      CodeEditor.tsx
    logs/
      ConsolePanel.tsx
      NetworkPanel.tsx
      LogPanelContainer.tsx
    visual/
      AnnotationPanel.tsx
      DiffViewer.tsx
      VisualPanelContainer.tsx
    spec/
      SpecViewer.tsx
    browser/
      BrowserViewOverlay.tsx
    toolbar/
      Toolbar.tsx
  hooks/
    useOrchestrator.ts            # 新增：Orchestrator 状态和指令发送
    useTaskGraph.ts               # 新增：任务图实时订阅
    useWorkerStatus.ts            # 新增：Worker 状态实时订阅
    useConsoleLogs.ts
    useNetworkLogs.ts
    useSpec.ts
  ipc/
    orchestrator.ts               # 新增：Orchestrator IPC 调用封装
    terminal.ts
    context.ts
    browser.ts
  types/
    global.d.ts
    models.ts
```

---

## 7. 数据流与通信协议

### 7.1 Orchestrator 完整工作流

```
用户输入: "帮我做一个带登录的 Todo App"
        ↓
Orchestrator（任意 Adapter）接收输入
        ↓
读取 project://context 和 project://specs
        ↓
调用 create_task_graph：
  - task-1: 写项目整体 Spec         依赖: []
  - task-2: 实现认证 API            依赖: [task-1]
  - task-3: 实现 Todo API           依赖: [task-1]
  - task-4: 实现登录页面 UI         依赖: [task-1]
  - task-5: 实现 Todo 页面 UI       依赖: [task-1]
  - task-6: 集成测试                依赖: [task-2, task-3, task-4, task-5]
        ↓
调用 spawn_worker × 3：
  - Worker-A: backend（负责 task-2, task-3）
  - Worker-B: frontend（负责 task-4, task-5）
  - Worker-C: spec-writer（负责 task-1）
        ↓
assign_task(task-1, Worker-C) → send_message_to_worker(Worker-C, "写项目整体 Spec...")
        ↓
wait_for_task(task-1)
        ↓
并行：
  assign_task(task-2, Worker-A) + send_message_to_worker(Worker-A, ...)
  assign_task(task-3, Worker-A) + ...
  assign_task(task-4, Worker-B) + ...
  assign_task(task-5, Worker-B) + ...
        ↓
wait_for_task(task-2), wait_for_task(task-3),
wait_for_task(task-4), wait_for_task(task-5)
        ↓
start_app({ project_path, port: 3000 })
        ↓
assign_task(task-6, Worker-C) → send_message_to_worker(Worker-C, "运行集成测试...")
        ↓
wait_for_task(task-6)
        ↓
screenshot() → 截图最终状态
        ↓
terminate_worker(Worker-A/B/C)
        ↓
向用户汇报完成，附截图
```

### 7.2 Adapter 切换流程

```
用户在 UI 点击「切换 Orchestrator」→ 选择 LocalLLM（Ollama）
        ↓
AdapterSwitcher 发送 IPC: orchestrator:switch { adapterId: 'local-llm' }
        ↓
Main Process:
  1. 当前 Orchestrator.disconnect()
  2. 读取 videv.config.json 中 local-llm 的配置
  3. new LocalLLMAdapter(config)
  4. makeOrchestrator(adapter) 注入指挥工具和 Prompt
  5. 新 Orchestrator.connect()
        ↓
IPC 返回成功 → UI 更新显示当前 Adapter 名称
        ↓
用户继续对话，无感知切换完成
```

### 7.3 Worker 消息路由

```
Orchestrator 调用 send_message_to_worker(workerId, message)
        ↓
workers/worker-registry.ts 找到对应 Worker 实例
        ↓
Worker.send(message) → 触发 Worker 的任务执行循环
        ↓
Worker 调用 LLM（自己的 Adapter）→ 执行工具调用
        ↓
Worker 完成后调用 mark_task_done(taskId, resultSummary)
        ↓
triggerResourceUpdate('project://tasks')
        ↓
Orchestrator 订阅了 project://tasks → 感知到任务完成
        ↓
Orchestrator 决策下一步（调度新任务 or 聚合结果）
```

---

## 8. 配置体系

文件：`videv.config.json`（项目根目录）

```json
{
  "orchestrator": {
    "active": "claude-opus",
    "adapters": {
      "claude-opus": {
        "type": "claude-api",
        "name": "Claude Opus（云端）",
        "model": "claude-opus-4-5",
        "apiKey": "${ANTHROPIC_API_KEY}",
        "maxTokens": 8192
      },
      "claude-sonnet": {
        "type": "claude-api",
        "name": "Claude Sonnet（云端，快速）",
        "model": "claude-sonnet-4-5",
        "apiKey": "${ANTHROPIC_API_KEY}"
      },
      "claude-code": {
        "type": "cli-process",
        "name": "Claude Code（本地 CLI）",
        "command": "claude",
        "args": ["--dangerously-skip-permissions"],
        "cwd": "${PROJECT_PATH}"
      },
      "local-qwen": {
        "type": "local-llm",
        "name": "Qwen2.5-Coder 32B（本地）",
        "baseUrl": "http://localhost:11434/v1",
        "model": "qwen2.5-coder:32b"
      },
      "my-remote-agent": {
        "type": "remote-agent",
        "name": "自定义远程 Agent",
        "endpoint": "https://my-agent.example.com",
        "auth": "${REMOTE_AGENT_TOKEN}",
        "protocol": "http-sse"
      }
    }
  },

  "workers": {
    "defaultAdapter": "claude-sonnet",
    "maxConcurrent": 5
  },

  "mcp": {
    "port": 3100
  },

  "playwright": {
    "debugPort": 9222
  }
}
```

---

## 9. 数据库 Schema

```typescript
// database/schema.ts
export const SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS console_logs (
    id TEXT PRIMARY KEY,
    level TEXT NOT NULL,
    message TEXT NOT NULL,
    source TEXT,
    line INTEGER,
    stack TEXT,
    timestamp INTEGER NOT NULL,
    target TEXT NOT NULL DEFAULT 'web_app'
  );

  CREATE TABLE IF NOT EXISTS network_logs (
    id TEXT PRIMARY KEY,
    url TEXT NOT NULL,
    method TEXT NOT NULL,
    request_headers TEXT,
    request_body TEXT,
    status INTEGER,
    response_headers TEXT,
    response_body TEXT,
    duration_ms INTEGER,
    error TEXT,
    timestamp INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS snapshots (
    id TEXT PRIMARY KEY,
    target TEXT NOT NULL DEFAULT 'web_app',
    phase TEXT NOT NULL,
    image_data TEXT NOT NULL,
    description TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS annotations (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    image_data TEXT,
    annotation_json TEXT NOT NULL,
    user_comment TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS context_store (
    uri TEXT PRIMARY KEY,
    data TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  -- 扩展版 tasks，支持 Task Graph
  CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT,
    worker_role TEXT,
    worker_id TEXT,
    depends_on TEXT DEFAULT '[]',
    status TEXT NOT NULL DEFAULT 'pending',
    result_summary TEXT,
    priority INTEGER DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS agent_status (
    id TEXT PRIMARY KEY,
    role TEXT NOT NULL,
    status TEXT NOT NULL,
    current_task TEXT,
    last_action TEXT,
    updated_at TEXT NOT NULL
  );

  -- 新增：Orchestrator 决策日志
  CREATE TABLE IF NOT EXISTS orchestrator_logs (
    id TEXT PRIMARY KEY,
    action TEXT NOT NULL,
    reasoning TEXT,
    result TEXT,
    timestamp INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_console_timestamp ON console_logs(timestamp DESC);
  CREATE INDEX IF NOT EXISTS idx_network_timestamp ON network_logs(timestamp DESC);
  CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
  CREATE INDEX IF NOT EXISTS idx_orchestrator_timestamp ON orchestrator_logs(timestamp DESC);
`
```

---

## 10. 目录结构

```
videv/
├── specs/                                  # Spec 文档（Agent 自动生成与维护）
│   ├── core.md
│   ├── orchestrator.md
│   ├── orchestrator-tools.md
│   ├── workers.md
│   ├── terminal.md
│   ├── playwright.md
│   ├── mcp-server.md
│   ├── database.md
│   ├── spec-engine.md
│   └── ui.md
│
├── src/
│   ├── main/
│   │   ├── core/
│   │   │   ├── index.ts
│   │   │   ├── window.ts
│   │   │   ├── browser-view.ts
│   │   │   ├── ipc.ts
│   │   │   └── config-loader.ts
│   │   │
│   │   ├── orchestrator/
│   │   │   ├── types.ts                   # OrchestratorAdapter 接口
│   │   │   ├── make-orchestrator.ts       # 指挥能力注入（核心）
│   │   │   ├── runner.ts                  # Orchestrator 主循环
│   │   │   ├── prompts.ts                 # ORCHESTRATOR_SYSTEM_PROMPT
│   │   │   └── adapters/
│   │   │       ├── claude-api.ts
│   │   │       ├── openai.ts
│   │   │       ├── cli-process.ts
│   │   │       ├── remote-agent.ts
│   │   │       └── local-llm.ts
│   │   │
│   │   ├── orchestrator-tools/
│   │   │   ├── index.ts
│   │   │   ├── task-management.ts
│   │   │   ├── worker-management.ts
│   │   │   ├── broadcast.ts
│   │   │   └── log.ts
│   │   │
│   │   ├── workers/
│   │   │   ├── worker.ts
│   │   │   ├── worker-registry.ts
│   │   │   ├── worker-prompts.ts
│   │   │   └── worker-runner.ts
│   │   │
│   │   ├── terminal/
│   │   │   ├── pty-manager.ts
│   │   │   ├── orchestrator-bridge.ts
│   │   │   └── ipc-bridge.ts
│   │   │
│   │   ├── playwright/
│   │   │   ├── connection.ts
│   │   │   ├── visual.ts
│   │   │   ├── interact.ts
│   │   │   ├── wait.ts
│   │   │   ├── evaluate.ts
│   │   │   ├── console-listener.ts
│   │   │   ├── network-listener.ts
│   │   │   └── snapshot.ts
│   │   │
│   │   ├── mcp-server/
│   │   │   ├── index.ts
│   │   │   ├── tools/
│   │   │   │   ├── index.ts
│   │   │   │   ├── browser-visual.ts
│   │   │   │   ├── browser-interact.ts
│   │   │   │   ├── browser-wait.ts
│   │   │   │   ├── browser-run.ts
│   │   │   │   ├── logs.ts
│   │   │   │   ├── snapshot.ts
│   │   │   │   └── orchestrator-bridge.ts
│   │   │   └── resources/
│   │   │       ├── index.ts
│   │   │       ├── subscription.ts
│   │   │       ├── project.ts
│   │   │       ├── agents.ts
│   │   │       ├── visual.ts
│   │   │       ├── network.ts
│   │   │       ├── specs.ts
│   │   │       └── orchestrator.ts
│   │   │
│   │   ├── database/
│   │   │   ├── connection.ts
│   │   │   ├── schema.ts
│   │   │   ├── console-logs.ts
│   │   │   ├── network-logs.ts
│   │   │   ├── snapshots.ts
│   │   │   ├── context-store.ts
│   │   │   ├── agent-status.ts
│   │   │   ├── tasks.ts
│   │   │   ├── annotations.ts
│   │   │   └── orchestrator-logs.ts
│   │   │
│   │   └── spec-engine/
│   │       ├── reader.ts
│   │       ├── writer.ts
│   │       ├── watcher.ts
│   │       └── template.ts
│   │
│   ├── preload/
│   │   └── index.ts
│   │
│   └── renderer/
│       ├── App.tsx
│       ├── components/
│       │   ├── orchestrator/
│       │   │   ├── OrchestratorConsole.tsx
│       │   │   ├── TaskGraph.tsx
│       │   │   ├── WorkerStatusPanel.tsx
│       │   │   └── AdapterSwitcher.tsx
│       │   ├── terminal/
│       │   │   ├── AgentTerminal.tsx
│       │   │   └── TerminalManager.tsx
│       │   ├── editor/
│       │   │   └── CodeEditor.tsx
│       │   ├── logs/
│       │   │   ├── ConsolePanel.tsx
│       │   │   ├── NetworkPanel.tsx
│       │   │   └── LogPanelContainer.tsx
│       │   ├── visual/
│       │   │   ├── AnnotationPanel.tsx
│       │   │   ├── DiffViewer.tsx
│       │   │   └── VisualPanelContainer.tsx
│       │   ├── spec/
│       │   │   └── SpecViewer.tsx
│       │   ├── browser/
│       │   │   └── BrowserViewOverlay.tsx
│       │   └── toolbar/
│       │       └── Toolbar.tsx
│       ├── hooks/
│       │   ├── useOrchestrator.ts
│       │   ├── useTaskGraph.ts
│       │   ├── useWorkerStatus.ts
│       │   ├── useConsoleLogs.ts
│       │   ├── useNetworkLogs.ts
│       │   └── useSpec.ts
│       ├── ipc/
│       │   ├── orchestrator.ts
│       │   ├── terminal.ts
│       │   ├── context.ts
│       │   └── browser.ts
│       └── types/
│           ├── global.d.ts
│           └── models.ts
│
├── CLAUDE.md                              # Agent 开发规范
├── videv.config.json                      # ViDev 配置（Adapter / MCP / Playwright）
├── electron.vite.config.ts
└── package.json
```

---

## 11. 开发阶段规划

每个 Phase 开始前，Agent 先产出该 Phase 涉及模块的 Spec，再开始开发。

### Phase 1：基础框架（约 1-2 周）

目标：Electron 运行，数据库和配置体系就绪

- [ ] `specs/core.md` → core 模块实现
- [ ] `specs/database.md` → database 模块实现
- [ ] `specs/spec-engine.md` → spec-engine 模块实现
- [ ] `videv.config.json` 配置体系设计与加载

### Phase 2：Orchestrator 核心（约 2 周）

目标：Orchestrator 可接收用户输入、调用 LLM、工具调用循环可运行

- [ ] `specs/orchestrator.md` → OrchestratorAdapter 接口定义
- [ ] ClaudeAPIAdapter 实现（首个可用 Adapter）
- [ ] `make-orchestrator.ts` 注入函数
- [ ] `runner.ts` 主循环（无工具，先跑通纯对话）
- [ ] Terminal UI 与 Orchestrator 连接（输入/流式输出）

### Phase 3：Playwright 控制层（约 2 周）

目标：Orchestrator 可看到并操作 Web 应用

- [ ] `specs/playwright.md` → playwright 模块实现
- [ ] MCP Server 基础框架 + 通用 Tools（browser-visual + browser-interact）
- [ ] `start_app` 工具实现
- [ ] console/network 日志监听 + UI 实时展示

### Phase 4：指挥工具集（约 1-2 周）

目标：Orchestrator 可 spawn Worker、分配任务、协调多 Agent

- [ ] `specs/orchestrator-tools.md` → orchestrator-tools 模块实现
- [ ] `specs/workers.md` → workers 模块实现
- [ ] Task Graph 数据结构 + 任务依赖解锁逻辑
- [ ] Worker spawn / 消息路由 / 状态同步
- [ ] UI：TaskGraph 可视化 + WorkerStatusPanel

### Phase 5：多 Adapter 支持（约 1 周）

目标：用户可在 UI 自由切换 Orchestrator

- [ ] CLIProcessAdapter（Claude Code 等本地 CLI）
- [ ] RemoteAgentAdapter（HTTP SSE / WebSocket）
- [ ] LocalLLMAdapter（Ollama）
- [ ] OpenAIAdapter
- [ ] UI：AdapterSwitcher 组件

### Phase 6：视觉 Diff + 共享上下文（约 1-2 周）

目标：Spec 驱动开发完整闭环

- [ ] snapshot_before/after + get_visual_diff
- [ ] MCP Resources 完整实现（含 orchestrator://log）
- [ ] spec-engine watcher 与 specs Resource 联动
- [ ] UI：SpecViewer + DiffViewer + AnnotationPanel

---

## 12. 环境依赖与启动

### 12.1 依赖安装

```bash
# 框架
npm install electron electron-vite react react-dom typescript
npm install -D @types/react @types/react-dom @types/node

# Terminal
npm install xterm xterm-addon-fit xterm-addon-web-links node-pty

# MCP
npm install @modelcontextprotocol/sdk express

# LLM SDK（按需安装）
npm install @anthropic-ai/sdk    # Claude API
npm install openai                # OpenAI / Ollama 兼容接口

# 浏览器自动化
npm install playwright
npx playwright install chromium

# 代码编辑器
npm install @monaco-editor/react

# 视觉处理
npm install pixelmatch pngjs
npm install -D @types/pngjs

# 标注工具
npm install @excalidraw/excalidraw

# 数据库
npm install better-sqlite3
npm install -D @types/better-sqlite3

# Spec 文件监听
npm install chokidar
```

### 12.2 启动命令

```bash
# 开发模式
npm run dev

# 构建
npm run build

# 打包安装包
npm run package
```

### 12.3 环境变量

```bash
# .env
ANTHROPIC_API_KEY=sk-ant-...
OPENAI_API_KEY=sk-...          # 可选
REMOTE_AGENT_TOKEN=...         # 可选，远程 Agent 鉴权
```

---

*文档版本：v4.0 | 最后更新：2026-02-21*
