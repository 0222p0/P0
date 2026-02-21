# ViDev 开发进度记录

> 最后更新: 2026-02-21 21:05

## 项目概述

ViDev — 可视化 AI 协同开发平台，基于 Electron + React + TypeScript 构建。

## 开发阶段规划（根据 videv-spec-v4.md）

### Phase 1: 基础框架 ✅ 已完成
- [x] `specs/core.md` → core 模块实现
- [x] `specs/database.md` → database 模块实现  
- [x] `specs/spec-engine.md` → spec-engine 模块实现
- [x] `videv.config.json` 配置体系设计与加载

**实现文件:**
- `src/main/core/index.ts` - 主进程入口
- `src/main/core/window.ts` - 窗口管理
- `src/main/core/browser-view.ts` - BrowserView 管理
- `src/main/core/ipc.ts` - IPC 通信
- `src/main/core/config-loader.ts` - 配置加载
- `src/main/database/schema.ts` - 数据库 Schema
- `src/main/database/connection.ts` - 数据库连接
- `src/main/spec-engine/` - Spec 引擎

### Phase 2: Orchestrator 核心 ✅ 已完成
- [x] `specs/orchestrator.md` → OrchestratorAdapter 接口定义
- [x] ClaudeAPIAdapter 实现（首个可用 Adapter）
- [x] `make-orchestrator.ts` 注入函数
- [x] `runner.ts` 主循环（工具调用循环可运行）
- [x] Terminal UI 与 Orchestrator 连接（输入/流式输出）

**实现文件:**
- `src/main/orchestrator/types.ts` - 类型定义
- `src/main/orchestrator/adapters/claude-api.ts` - Claude API Adapter
- `src/main/orchestrator/make-orchestrator.ts` - Orchestrator 工厂
- `src/main/orchestrator/runner.ts` - 主循环
- `src/main/orchestrator/tools.ts` - 基础开发工具
- `src/main/orchestrator/prompts.ts` - System Prompt
- `src/main/terminal/ipc-bridge.ts` - Terminal IPC 桥接
- `src/main/terminal/pty-manager.ts` - PTY 管理

### Phase 3: Playwright 控制层 ✅ 已完成
- [x] `specs/mcp-server.md` → MCP Server Spec 文档 ✅
- [x] `specs/playwright.md` → playwright 模块 Spec ✅
- [x] MCP Server 基础框架（stdio 传输）✅
- [x] Playwright 工具集成到 Orchestrator ✅
- [x] console/network 日志监听 ✅
- [ ] UI 实时展示 logs

**已完成:**
- ✅ `src/main/mcp-server/index.ts` - stdio 传输模式
- ✅ `src/main/mcp-server/tools/` - browser-visual, browser-interact, browser-run, logs, snapshot
- ✅ `src/main/mcp-server/resources/` - project, specs, subscription
- ✅ `src/main/playwright/` - connection, visual, interact, console-listener, network-listener, snapshot
- ✅ `src/main/orchestrator/tools.ts` - 集成所有浏览器工具
- ✅ `src/main/core/index.ts` - 初始化 Playwright 和 listeners

**Phase 3 剩余:**
- UI 实时展示 console/network 日志（需要在 renderer 中添加面板）

### Phase 4: 指挥工具集 ⏳ 待开发
- [ ] `specs/orchestrator-tools.md` → orchestrator-tools 模块实现
- [ ] `specs/workers.md` → workers 模块实现
- [ ] Task Graph 数据结构 + 任务依赖解锁逻辑
- [ ] Worker spawn / 消息路由 / 状态同步
- [ ] UI: TaskGraph 可视化 + WorkerStatusPanel

**缺失模块:**
- `src/main/orchestrator-tools/` - 目录不存在
- `src/main/workers/` - 目录不存在

### Phase 5: 多 Adapter 支持 ⏳ 部分完成
- [ ] CLIProcessAdapter（Claude Code 等本地 CLI）
- [ ] RemoteAgentAdapter（HTTP SSE / WebSocket）
- [ ] LocalLLMAdapter（Ollama）
- [ ] OpenAIAdapter
- [x] ClaudeAPIAdapter ✅ 已实现
- [ ] UI: AdapterSwitcher 组件

### Phase 6: 视觉 Diff + 共享上下文 ⏳ 待开发
- [ ] snapshot_before/after + get_visual_diff
- [ ] MCP Resources 完整实现（含 orchestrator://log）
- [ ] spec-engine watcher 与 specs Resource 联动
- [ ] UI: SpecViewer + DiffViewer + AnnotationPanel

## 当前开发重点

**下一阶段目标: Phase 4 - 指挥工具集（orchestrator-tools + workers）**

### 待完成任务:

1. **创建 orchestrator-tools.md Spec 文档**
   - task-management: create_task_graph, assign_task, mark_task_done, get_task_graph
   - worker-management: spawn_worker, send_message_to_worker, get_worker_status, terminate_worker
   - broadcast: broadcast_context
   - log: write_orchestrator_log

2. **创建 workers.md Spec 文档**
   - Worker 类定义和生命周期
   - WorkerRegistry 管理多个 Worker
   - WorkerRunner 执行任务

3. **实现 orchestrator-tools 模块**
   - `src/main/orchestrator-tools/index.ts`
   - `src/main/orchestrator-tools/task-management.ts`
   - `src/main/orchestrator-tools/worker-management.ts`
   - `src/main/orchestrator-tools/broadcast.ts`
   - `src/main/orchestrator-tools/log.ts`

4. **实现 workers 模块**
   - `src/main/workers/worker.ts`
   - `src/main/workers/worker-registry.ts`
   - `src/main/workers/worker-prompts.ts`
   - `src/main/workers/worker-runner.ts`

5. **更新数据库操作**
   - tasks.ts 支持 Task Graph 操作
   - agent-status.ts 支持 Worker 状态

6. **UI 组件（可选）**
   - TaskGraph 可视化
   - WorkerStatusPanel

## 文件清单

### 已存在的核心文件
```
src/
├── main/
│   ├── core/
│   │   ├── index.ts
│   │   ├── window.ts
│   │   ├── browser-view.ts
│   │   ├── ipc.ts
│   │   └── config-loader.ts
│   ├── database/
│   │   ├── schema.ts
│   │   ├── connection.ts
│   │   ├── console-logs.ts
│   │   ├── network-logs.ts
│   │   ├── snapshots.ts
│   │   ├── annotations.ts
│   │   ├── context-store.ts
│   │   ├── tasks.ts
│   │   ├── agent-status.ts
│   │   └── orchestrator-logs.ts
│   ├── orchestrator/
│   │   ├── index.ts
│   │   ├── types.ts
│   │   ├── make-orchestrator.ts
│   │   ├── runner.ts
│   │   ├── tools.ts
│   │   ├── prompts.ts
│   │   └── adapters/
│   │       └── claude-api.ts
│   ├── terminal/
│   │   ├── pty-manager.ts
│   │   └── ipc-bridge.ts
│   ├── spec-engine/
│   │   ├── reader.ts
│   │   ├── writer.ts
│   │   ├── watcher.ts
│   │   └── template.ts
│   ├── playwright/
│   │   ├── connection.ts
│   │   ├── visual.ts
│   │   ├── interact.ts
│   │   ├── snapshot.ts
│   │   ├── console-listener.ts
│   │   └── network-listener.ts
│   ├── mcp-server/
│   │   ├── index.ts               # ✅ MCP Server 核心 (stdio 模式)
│   │   ├── tools/
│   │   │   ├── index.ts
│   │   │   ├── browser-visual.ts
│   │   │   ├── browser-interact.ts
│   │   │   ├── browser-run.ts
│   │   │   ├── snapshot.ts
│   │   │   └── logs.ts
│   │   └── resources/
│   │       ├── index.ts
│   │       ├── project.ts
│   │       ├── specs.ts
│   │       └── subscription.ts
│   └── index.ts
├── preload/
│   └── index.ts
└── renderer/
    ├── App.tsx
    ├── main.tsx
    ├── index.html
    ├── index.css
    ├── components/
    │   ├── chat/
    │   │   ├── ChatPanel.tsx
    │   │   └── ToolCallBlock.tsx
    │   └── terminal/
    │       └── AgentTerminal.tsx
    ├── hooks/
    │   └── useOrchestrator.ts
    └── ipc/
        └── orchestrator.ts
```

### 缺失的关键文件
```
src/main/
├── orchestrator-tools/          # Phase 4
│   ├── index.ts
│   ├── task-management.ts
│   ├── worker-management.ts
│   ├── broadcast.ts
│   └── log.ts
├── workers/                     # Phase 4
│   ├── worker.ts
│   ├── worker-registry.ts
│   ├── worker-prompts.ts
│   └── worker-runner.ts
└── orchestrator/adapters/       # Phase 5
    ├── openai.ts
    ├── cli-process.ts
    ├── remote-agent.ts
    └── local-llm.ts
```

## 下次开发建议

按照 Spec-first 规则，开发 Phase 4 的步骤：

1. **创建 orchestrator-tools.md Spec**
   - 定义 Task Graph 相关工具（create_task_graph, assign_task, mark_task_done）
   - 定义 Worker 管理工具（spawn_worker, terminate_worker）
   - 定义广播和日志工具

2. **创建 workers.md Spec**
   - Worker 生命周期定义
   - Worker 与 Orchestrator 的通信协议
   - Worker 工具集定义

3. **实现 orchestrator-tools 模块**
   - 复用现有的 database/tasks.ts
   - 实现任务依赖解锁逻辑
   - 集成到 Orchestrator 工具系统

4. **实现 workers 模块**
   - 基础 Worker 类
   - WorkerRegistry 管理多个 Worker
   - Worker 状态同步

5. **集成测试**
   - Orchestrator 可以创建 Task Graph
   - Orchestrator 可以 spawn Worker 并分配任务
   - Worker 可以读取 MCP Resources
   - 验证 Tools 可以被 Orchestrator 调用
   - 验证 screenshot 可以正常工作

## 注意事项

- 必须遵循 Spec-first 规则：先写 Spec，再写代码
- 每个模块一个文件，单一职责
- 模块间通过明确接口通信
- 禁止跨模块访问内部实现
- 保持代码风格一致
