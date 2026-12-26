import fs from 'node:fs'
import { MCP_SCRIPT_SPLIT_PATH, renderMcpScriptSplit } from './mcpScriptSplit'

fs.writeFileSync(MCP_SCRIPT_SPLIT_PATH, renderMcpScriptSplit(), 'utf-8')
console.log(`Generated ${MCP_SCRIPT_SPLIT_PATH}`)
