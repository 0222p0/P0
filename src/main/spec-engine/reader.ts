import fs from 'fs/promises'
import path from 'path'

let specsDir = ''

export function setSpecsDir(dir: string): void {
  specsDir = dir
}

export async function readSpec(moduleName: string): Promise<string | null> {
  try {
    const filePath = path.join(specsDir, `${moduleName}.md`)
    return await fs.readFile(filePath, 'utf-8')
  } catch {
    return null
  }
}

export async function readAllSpecs(): Promise<Record<string, string>> {
  try {
    const files = await fs.readdir(specsDir)
    const mdFiles = files.filter(f => f.endsWith('.md'))
    const result: Record<string, string> = {}
    await Promise.all(
      mdFiles.map(async (file) => {
        const moduleName = path.basename(file, '.md')
        const content = await fs.readFile(path.join(specsDir, file), 'utf-8')
        result[moduleName] = content
      })
    )
    return result
  } catch {
    return {}
  }
}

export async function listSpecs(): Promise<string[]> {
  try {
    const files = await fs.readdir(specsDir)
    return files.filter(f => f.endsWith('.md')).map(f => path.basename(f, '.md'))
  } catch {
    return []
  }
}
