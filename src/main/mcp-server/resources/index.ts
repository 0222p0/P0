/**
 * mcp-server/resources/index.ts
 * Aggregates all resource handlers.
 */

import { getSpecResource } from './specs'
import { getProjectContextResource, getTasksResource } from './project'
import { getConsoleLogs } from '../../playwright/console-listener'
import { getNetworkLogs } from '../../playwright/network-listener'

export interface ResourceContent {
  uri: string
  mimeType: string
  text: string
}

export async function getResource(uri: string): Promise<ResourceContent | null> {
  if (uri.startsWith('project://specs')) {
    return { uri, mimeType: 'text/markdown', text: await getSpecResource(uri) }
  }

  if (uri === 'project://context') {
    return { uri, mimeType: 'text/plain', text: await getProjectContextResource() }
  }

  if (uri === 'project://tasks') {
    return { uri, mimeType: 'application/json', text: await getTasksResource() }
  }

  if (uri === 'network://recent') {
    return { uri, mimeType: 'application/json', text: JSON.stringify(getNetworkLogs(50), null, 2) }
  }

  if (uri === 'visual://errors') {
    const errors = getConsoleLogs(50).filter(l => l.level === 'error')
    return { uri, mimeType: 'application/json', text: JSON.stringify(errors, null, 2) }
  }

  return null
}

export const RESOURCE_LIST = [
  { uri: 'project://context', name: '项目上下文', mimeType: 'text/plain' },
  { uri: 'project://tasks', name: '任务图', mimeType: 'application/json' },
  { uri: 'project://specs', name: 'Spec 文档列表', mimeType: 'text/markdown' },
  { uri: 'network://recent', name: '最近网络请求', mimeType: 'application/json' },
  { uri: 'visual://errors', name: '最近 JS 错误', mimeType: 'application/json' }
]
