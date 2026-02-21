# Playwright 模块 Spec

## 模块信息
- **名称**: playwright
- **状态**: stable
- **创建日期**: 2026-02-21
- **作者**: ViDev Agent

## 概述

Playwright 模块负责浏览器自动化控制，包括：
1. 通过 CDP (Chrome DevTools Protocol) 连接 Electron BrowserWindow
2. 提供截图、DOM 获取等视觉能力
3. 提供点击、输入、滚动等交互能力
4. 监听控制台日志和网络请求

## 职责

- **connection.ts**: Playwright CDP 连接管理
- **visual.ts**: 截图和 DOM 获取
- **interact.ts**: 浏览器交互（点击、输入、滚动等）
- **console-listener.ts**: 控制台日志监听
- **network-listener.ts**: 网络请求监听
- **snapshot.ts**: 快照管理（before/after 对比）

## 接口

### connection.ts
```typescript
export function getPage(): Page | null
export function getBrowser(): Browser | null
export async function connectPlaywright(opts: { debugPort: number }): Promise<void>
export async function connectToApp(url: string): Promise<void>
export async function disconnectPlaywright(): Promise<void>
```

### visual.ts
```typescript
export async function screenshot(target: 'web_app' | 'videv_ui'): Promise<string>
export async function getDom(): Promise<string>
```

### interact.ts
```typescript
export async function click(selector: string): Promise<void>
export async function typeText(selector: string, text: string): Promise<void>
export async function press(key: string): Promise<void>
export async function scroll(selector: string, direction: 'up' | 'down', amount?: number): Promise<void>
export async function hover(selector: string): Promise<void>
```

### console-listener.ts
```typescript
export function startConsoleListener(page?: Page): void
export function getConsoleLogs(limit?: number): ConsoleLogEntry[]
export function clearConsoleLogs(): void
```

### network-listener.ts
```typescript
export function startNetworkListener(page?: Page): void
export function getNetworkLogs(limit?: number): NetworkLogEntry[]
export function clearNetworkLogs(): void
```

## 数据结构

### ConsoleLogEntry
```typescript
interface ConsoleLogEntry {
  id: string
  level: string
  message: string
  timestamp: number
}
```

### NetworkLogEntry
```typescript
interface NetworkLogEntry {
  id: string
  url: string
  method: string
  status?: number
  requestBody?: string
  responseBody?: string
  duration?: number
  error?: string
  timestamp: number
}
```

## 实现细节

### CDP 连接
- Electron 启动时添加 `--remote-debugging-port=9222`
- Playwright 通过 `chromium.connectOverCDP()` 连接
- 自动获取 Browser、Context、Page 实例

### 日志存储
- 内存存储，最大条目限制（Console: 500, Network: 200）
- 超出限制时移除最旧条目
- 提供 get/clear 接口

## 工具集成

Playwright 工具已集成到 Orchestrator 工具系统：
- screenshot / get_dom
- click / type / press / scroll / hover
- navigate / reload / eval_js
- get_console_logs / get_network_logs

## 变更记录

| 日期 | 版本 | 变更内容 |
|------|------|---------|
| 2026-02-21 | 0.1.0 | 初始版本，实现基础 Playwright 控制 |
