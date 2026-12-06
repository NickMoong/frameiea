/**
 * Generates the official Draft 2020-12 JSON Schema (`docs/schemas/auf-v3.schema.json`
 * and `public/schemas/auf-v3.schema.json`) directly from the canonical Zod SSOT (`src/core/schema.ts`).
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { generateAufV3JsonSchema } from '@/core/jsonSchema'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const OUTPUT_PATHS = [
  path.resolve(ROOT, 'docs', 'schemas', 'auf-v3.schema.json'),
  path.resolve(ROOT, 'public', 'schemas', 'auf-v3.schema.json'),
]

const content = `${JSON.stringify(generateAufV3JsonSchema(), null, 2)}\n`

for (const outPath of OUTPUT_PATHS) {
  await fs.mkdir(path.dirname(outPath), { recursive: true })
  await fs.writeFile(outPath, content, 'utf-8')
  console.log(`Generated ${outPath}`)
}
