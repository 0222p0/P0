/**
 * Generate a blank Spec document from the standard ViDev Spec template.
 */
export function generateSpecTemplate(moduleName: string): string {
  const date = new Date().toISOString().slice(0, 10)
  return `# ${moduleName} Spec

## 状态
draft

## 职责
本模块负责...（明确不负责什么）

## 对外接口
\`\`\`typescript
// 在此描述公开导出的函数/类
\`\`\`

## 数据结构
\`\`\`typescript
// 在此定义关键接口和类型
\`\`\`

## 依赖模块
- （无）

## 不依赖
- （无）

## MCP Tools/Resources（如适用）
- （无）

## 边界条件与错误处理
- （待补充）

## 变更记录
- ${date} 初始创建
`
}
