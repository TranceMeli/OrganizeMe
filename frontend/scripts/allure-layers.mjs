// The level of a test for the pyramid: the adapters do not set it, so it comes from the framework
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export function addLayers(resultsDir) {
  for (const file of readdirSync(resultsDir).filter((f) => f.endsWith('-result.json'))) {
    const path = join(resultsDir, file)
    const result = JSON.parse(readFileSync(path, 'utf8'))
    const label = (name) => result.labels?.find((l) => l.name === name)?.value
    if (label('layer')) continue
    const layer = label('framework') === 'vitest' ? 'unit' : label('framework') === 'playwright' ? 'e2e' : null
    if (!layer) continue
    result.labels = [...(result.labels ?? []), { name: 'layer', value: layer }]
    writeFileSync(path, JSON.stringify(result))
  }
}
