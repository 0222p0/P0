import fs from 'fs/promises'
import path from 'path'
import { generateSpecTemplate } from './template'

let specsDir = ''

export function setSpecsWriteDir(dir: string): void {
  specsDir = dir
}

export async function writeSpec(moduleName: string, content: string): Promise<void> {
  await fs.mkdir(specsDir, { recursive: true })
  await fs.writeFile(path.join(specsDir, `${moduleName}.md`), content, 'utf-8')
}

export async function createSpecIfNotExists(moduleName: string): Promise<void> {
  const filePath = path.join(specsDir, `${moduleName}.md`)
  try {
    await fs.access(filePath)
    // File exists, do nothing
  } catch {
    await writeSpec(moduleName, generateSpecTemplate(moduleName))
  }
}
