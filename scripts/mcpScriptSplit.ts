/**
 * Renders `mcp/scriptSplit.mjs` from `src/core/scriptSplit.ts`, so the app and the MCP server
 * split scripts by the same rules. The MCP server runs straight from the repository without a
 * build step, so the plain JavaScript copy is committed; `tests/unit/mcpScript.test.ts` keeps it in sync.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const MCP_SCRIPT_SPLIT_PATH = path.join(ROOT, 'mcp', 'scriptSplit.mjs')

export function renderMcpScriptSplit(): string {
  const source = fs.readFileSync(path.join(ROOT, 'src', 'core', 'scriptSplit.ts'), 'utf-8')
  const { outputText } = ts.transpileModule(source.replace(/\r\n/g, '\n'), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      newLine: ts.NewLineKind.LineFeed,
    },
  })
  return `// Generated from src/core/scriptSplit.ts by \`npm run mcp:generate\`. Do not edit.\n${outputText}`
}
