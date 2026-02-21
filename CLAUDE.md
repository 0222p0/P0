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
