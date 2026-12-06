const OUTER_QUOTES_RE = /^[\s"'“”‘’]+|[\s"'“”‘’]+$/g

/**
 * Strip leading/trailing whitespace and outer quote characters (", ', “, ”, ‘, ’)
 * without mutating inner punctuation or apostrophes.
 */
export function stripOuterDialogueQuotes(raw?: string | null): string {
  if (!raw) return ''
  return raw.trim().replace(OUTER_QUOTES_RE, '')
}

/**
 * Format storyboard dialogue wrapped in curly quotes once, or '' if empty/quotes-only.
 */
export function formatStoryboardDialogue(raw?: string | null): string {
  const clean = stripOuterDialogueQuotes(raw)
  return clean ? `“${clean}”` : ''
}
