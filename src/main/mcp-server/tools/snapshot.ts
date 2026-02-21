/**
 * mcp-server/tools/snapshot.ts
 * MCP tool handlers for before/after visual snapshots and diff.
 */

import { snapshotBefore, snapshotAfter, getLastBeforeId, getVisualDiff } from '../../playwright/snapshot'

export const snapshotToolDefs = [
  {
    name: 'snapshot_before',
    description: '在修改代码/操作前截图保存为 before 快照。返回 snapshotId。',
    inputSchema: {
      type: 'object' as const,
      properties: {
        description: { type: 'string', description: '当前操作的简要描述' }
      }
    }
  },
  {
    name: 'snapshot_after',
    description: '在修改代码/操作后截图保存为 after 快照，并自动与最近的 before 快照进行 diff。',
    inputSchema: {
      type: 'object' as const,
      properties: {
        description: { type: 'string', description: '当前操作的简要描述' },
        beforeId: { type: 'string', description: '对比的 before 快照 ID（不填则使用最近的）' }
      }
    }
  },
  {
    name: 'get_visual_diff',
    description: '对比两个快照的视觉差异，返回差异百分比和 diff 图片（base64）。',
    inputSchema: {
      type: 'object' as const,
      required: ['beforeId', 'afterId'],
      properties: {
        beforeId: { type: 'string' },
        afterId: { type: 'string' }
      }
    }
  }
]

export async function handleSnapshotTool(name: string, args: Record<string, unknown>) {
  switch (name) {
    case 'snapshot_before': {
      const id = await snapshotBefore(args.description as string | undefined)
      return { content: [{ type: 'text', text: `Before 快照已保存，ID: ${id}` }] }
    }

    case 'snapshot_after': {
      const afterId = await snapshotAfter(args.description as string | undefined)
      const beforeId = (args.beforeId as string | undefined) ?? getLastBeforeId()

      if (beforeId) {
        const diff = await getVisualDiff(beforeId, afterId)
        return {
          content: [
            {
              type: 'text',
              text: `After 快照已保存，ID: ${afterId}\n差异度: ${diff.diffPercent.toFixed(2)}%`
            },
            ...(diff.diffImageBase64
              ? [{ type: 'image', data: diff.diffImageBase64, mimeType: 'image/png' }]
              : [])
          ]
        }
      }

      return { content: [{ type: 'text', text: `After 快照已保存，ID: ${afterId}（无 before 可对比）` }] }
    }

    case 'get_visual_diff': {
      const diff = await getVisualDiff(args.beforeId as string, args.afterId as string)
      return {
        content: [
          { type: 'text', text: `差异度: ${diff.diffPercent.toFixed(2)}%` },
          ...(diff.diffImageBase64
            ? [{ type: 'image', data: diff.diffImageBase64, mimeType: 'image/png' }]
            : [])
        ]
      }
    }

    default:
      return { content: [{ type: 'text', text: `未知工具: ${name}` }], isError: true }
  }
}
