#!/usr/bin/env node
/**
 * Frameiea Stdio MCP Server (Zero dependencies, Node.js >= 18).
 *
 * Usage:
 *   node mcp/server.mjs
 *   npx -y -p frameiea frameiea-mcp
 *
 * Exposes 10 AUF v3 storyboard, local workspace read/write/media-loop, 6-engine AI video
 * compilation, and middleware export/conform tools plus 3 workflow prompts over standard
 * newline-delimited JSON-RPC 2.0 stdio transport.
 */
import readline from 'node:readline'
import { handleJsonRpcRequest } from './lib.mjs'

const rl = readline.createInterface({
  input: process.stdin,
  crlfDelay: Infinity,
})

rl.on('line', (line) => {
  const trimmed = line.trim()
  if (!trimmed) return

  let req
  try {
    req = JSON.parse(trimmed)
  } catch {
    const errRes = {
      jsonrpc: '2.0',
      id: null,
      error: { code: -32700, message: 'Parse error' },
    }
    process.stdout.write(`${JSON.stringify(errRes)}\n`)
    return
  }

  try {
    const res = handleJsonRpcRequest(req)
    if (res !== null) {
      process.stdout.write(`${JSON.stringify(res)}\n`)
    }
  } catch (err) {
    const errRes = {
      jsonrpc: '2.0',
      id: req?.id ?? null,
      error: {
        code: -32603,
        message: err instanceof Error ? err.message : 'Internal error',
      },
    }
    process.stdout.write(`${JSON.stringify(errRes)}\n`)
  }
})
