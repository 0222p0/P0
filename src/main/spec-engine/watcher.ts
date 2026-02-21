import chokidar, { FSWatcher } from 'chokidar'
import path from 'path'

export function startSpecWatcher(
  specsDir: string,
  onChange: (moduleName: string) => void
): FSWatcher {
  const watcher = chokidar.watch(path.join(specsDir, '*.md'), {
    persistent: true,
    ignoreInitial: true
  })

  const handleChange = (filePath: string): void => {
    const moduleName = path.basename(filePath, '.md')
    onChange(moduleName)
  }

  watcher.on('add', handleChange)
  watcher.on('change', handleChange)
  watcher.on('unlink', handleChange)

  console.log('[spec-engine] Watching', specsDir)
  return watcher
}
