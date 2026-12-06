import fs from 'node:fs'
import { PATHS } from './paths.mjs'

/**
 * Parses a standard .env file content into a key/value object without external dependencies.
 */
export function parseEnvContent(content) {
  const result = {}
  const lines = String(content || '').replace(/\r\n/g, '\n').split('\n')

  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const eqIndex = line.indexOf('=')
    if (eqIndex <= 0) continue

    const key = line.slice(0, eqIndex).trim()
    let value = line.slice(eqIndex + 1).trim()
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }
    result[key] = value
  }
  return result
}

/**
 * Loads `.env.social.local` merged with process.env (process.env wins if explicitly passed).
 */
export function loadSocialEnv(envFile = PATHS.envLocalFile) {
  let fileVars = {}
  if (fs.existsSync(envFile)) {
    fileVars = parseEnvContent(fs.readFileSync(envFile, 'utf8'))
  }

  const merged = { ...fileVars }
  for (const [key, value] of Object.entries(process.env)) {
    if (typeof value === 'string' && value.length > 0 && !(key in merged)) {
      merged[key] = value
    } else if (typeof value === 'string' && value.length > 0 && isSocialEnvKey(key)) {
      merged[key] = value
    }
  }
  return merged
}

export const KNOWN_SOCIAL_ENV_KEYS = [
  'BSKY_IDENTIFIER',
  'BSKY_APP_PASSWORD',
  'X_API_KEY',
  'X_API_SECRET',
  'X_ACCESS_TOKEN',
  'X_ACCESS_SECRET',
  'THREADS_USER_ID',
  'THREADS_ACCESS_TOKEN',
  'INSTAGRAM_USER_ID',
  'INSTAGRAM_ACCESS_TOKEN',
  'LINKEDIN_ACCESS_TOKEN',
  'LINKEDIN_AUTHOR_URN',
  'DISCORD_WEBHOOK_URL',
  'DEVTO_API_KEY',
  'HASHNODE_TOKEN',
  'HASHNODE_PUBLICATION_ID',
  'MASTODON_INSTANCE_URL',
  'MASTODON_ACCESS_TOKEN',
  'REDDIT_CLIENT_ID',
  'REDDIT_CLIENT_SECRET',
  'REDDIT_USERNAME',
  'REDDIT_PASSWORD',
  'REDDIT_USER_AGENT',
]

const KNOWN_KEY_SET = new Set(KNOWN_SOCIAL_ENV_KEYS)

export function isSocialEnvKey(key) {
  return KNOWN_KEY_SET.has(key)
}

/**
 * Masks secret values safely for UI display.
 */
export function maskSecret(value) {
  if (!value) return ''
  const str = String(value)
  if (str.length <= 6) return '••••••'
  return `${str.slice(0, 3)}••••${str.slice(-3)}`
}

/**
 * Updates `.env.social.local` in place, preserving comments/unknown entries and escaping safely.
 */
export function saveSocialEnvUpdates(updates, envFile = PATHS.envLocalFile) {
  const existing = fs.existsSync(envFile)
    ? parseEnvContent(fs.readFileSync(envFile, 'utf8'))
    : {}

  const next = { ...existing }
  for (const [key, rawValue] of Object.entries(updates || {})) {
    if (!isSocialEnvKey(key)) continue
    const val = String(rawValue ?? '').trim()
    if (val === '') {
      delete next[key]
    } else {
      next[key] = val
    }
  }

  const lines = [
    '# Frameiea Social Command Center — Local Secrets (DO NOT COMMIT)',
    `# Updated: ${new Date().toISOString()}`,
    '',
  ]

  for (const key of KNOWN_SOCIAL_ENV_KEYS) {
    if (next[key]) {
      const safe = /[\s#"'$]/.test(next[key])
        ? `"${next[key].replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
        : next[key]
      lines.push(`${key}=${safe}`)
    }
  }

  fs.writeFileSync(envFile, `${lines.join('\n')}\n`, 'utf8')
  return next
}

/**
 * Checks whether a channel has all required env vars configured.
 */
export function getChannelCredentialStatus(channel, env = loadSocialEnv()) {
  if (channel.publishMode !== 'api') {
    return {
      mode: 'manual',
      configured: false,
      missing: [],
      present: [],
    }
  }
  const required = channel.requiredEnv ?? []
  const present = required.filter((k) => Boolean(env[k] && String(env[k]).trim().length > 0))
  const missing = required.filter((k) => !present.includes(k))
  return {
    mode: 'api',
    configured: required.length > 0 && missing.length === 0,
    missing,
    present,
  }
}
