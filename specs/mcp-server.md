# MCP Server 模块 Spec

## 模块信息
- **名称**: mcp-server
- **状态**: stable
- **创建日期**: 2026-02-21
- **作者**: ViDev Agent

## 概述

MCP (Model Context Protocol) Server 是 ViDev 的核心能力暴露层。它通过标准 MCP 协议（stdio 传输），将 Playwright 浏览器控制能力、任务管理能力、资源访问能力等以 Tools 和 Resources 的形式提供给 Orchestrator 和 Workers。

**传输方式**: stdio（标准输入输出）- 通过 stdin 接收消息，stdout 发送响应

## 职责

1. **MCP Server 生命周期管理**: 初始化、运行、关闭
2. **Tools 注册与路由**: 处理来自 Agent 的工具调用
3. **Resources 注册与订阅**: 提供项目状态、任务图等资源的访问
4. **错误处理与日志**: 统一的错误处理和日志记录

## 接口

### 导出函数

```typescript
// 初始化并启动 MCP Server（stdio 模式）
export async function startMCPServer(): Promise<void>

// 停止 MCP Server
export async function stopMCPServer(): Promise<void>

// 获取 Server 状态
export function getMCPStatus(): { isRunning: boolean }
```

### Tools 分类

| 类别 | Tools | 说明 |
|------|-------|------|
| browser-visual | screenshot, get_dom | 视觉捕获 |
| browser-interact | click, type, press, scroll, hover | 浏览器交互 |
| browser-run | navigate, start_app, reload, eval_js | 应用控制 |
| logs | get_console_logs, get_network_log | 日志获取 |
| snapshot | snapshot_before, snapshot_after, get_visual_diff | 视觉对比 |

### Resources

| URI | 内容类型 | 说明 |
|-----|---------|------|
| project://context | text/plain | 项目上下文 |
| project://tasks | application/json | 任务图 |
| project://specs | text/markdown | Spec 文档 |
| network://recent | application/json | 最近网络请求 |
| visual://errors | application/json | 最近 JS 错误 |

## 数据结构

### Tool Definition

```typescript
interface ToolDef {
  name: string
  description: string
  inputSchema: JSONSchema
}
```

### Tool Result

```typescript
interface ToolResult {
  content: Array<{
    type: 'text' | 'image'
    text?: string
    data?: string        // base64 for image
    mimeType?: string
  }>
  isError?: boolean
}
```

## 实现细节

### Server 配置

- 使用 `@modelcontextprotocol/sdk` 的 Server 类
- 使用 StdioServerTransport 传输（stdin/stdout）
- 无端口配置，直接通过 stdio 通信

### 工具调用流程

```
Agent (stdin) → MCP Server → Tool Handler → Result → Agent (stdout)
```

### 资源订阅流程

```
Agent (stdin) → MCP Server → Resource Handler → Result → Agent (stdout)
```

## 变更记录

| 日期 | 版本 | 变更内容 |
|------|------|---------|
| 2026-02-21 | 0.1.0 | 初始版本，实现基础 Server 框架 |
