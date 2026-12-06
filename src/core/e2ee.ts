/**
 * Zero-Knowledge Client-Side E2EE Crypto Engine (AES-256-GCM, Web Crypto API).
 *
 * Envelope wire format (`FAUF_E2EE_V1`):
 *   [0..4]   ASCII magic "FAUF" + version byte 0x01 (5 bytes)
 *   [5..16]  Random 96-bit IV (12 bytes)
 *   [17..N]  AES-256-GCM ciphertext + 128-bit authentication tag
 *
 * Security guarantees:
 * - Decryption keys are 256-bit random AES-GCM keys encoded as 43-char URL-safe base64url.
 * - Share links place the key strictly in the URL `#key=<base64url>` fragment, which browsers
 *   never transmit to servers in HTTP requests.
 * - Zero DOM dependencies — runs identically in Node 20+ (Vitest) and all modern browsers.
 */

export const E2EE_ENVELOPE_MAGIC = new Uint8Array([0x46, 0x41, 0x55, 0x46, 0x01]) // "FAUF\x01"
export const E2EE_IV_BYTES = 12
export const E2EE_KEY_BYTES = 32
export const E2EE_SHARE_PATH_PREFIX = '/s/'

function getWebCrypto(): Crypto {
  const c = globalThis.crypto
  if (!c || !c.subtle) {
    throw new Error('Web Crypto API (crypto.subtle) is unavailable in this environment.')
  }
  return c
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function base64UrlToBytes(str: string): Uint8Array {
  const clean = str.trim().replace(/-/g, '+').replace(/_/g, '/')
  const padLen = (4 - (clean.length % 4)) % 4
  const padded = clean + '='.repeat(padLen)
  const binary = atob(padded)
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i)
  }
  return out
}

export function isE2eeEnvelope(bytes: Uint8Array): boolean {
  if (bytes.length < E2EE_ENVELOPE_MAGIC.length + E2EE_IV_BYTES + 16) return false
  for (let i = 0; i < E2EE_ENVELOPE_MAGIC.length; i += 1) {
    if (bytes[i] !== E2EE_ENVELOPE_MAGIC[i]) return false
  }
  return true
}

export async function generateE2eeKey(): Promise<{
  cryptoKey: CryptoKey
  keyBase64Url: string
}> {
  const cryptoApi = getWebCrypto()
  const raw = new Uint8Array(E2EE_KEY_BYTES)
  cryptoApi.getRandomValues(raw)
  const cryptoKey = await cryptoApi.subtle.importKey(
    'raw',
    raw,
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt'],
  )
  return {
    cryptoKey,
    keyBase64Url: bytesToBase64Url(raw),
  }
}

export async function importE2eeKey(keyBase64Url: string): Promise<CryptoKey> {
  const cryptoApi = getWebCrypto()
  let raw: Uint8Array
  try {
    raw = base64UrlToBytes(keyBase64Url)
  } catch {
    throw new Error('Invalid E2EE key format.')
  }
  if (raw.byteLength !== E2EE_KEY_BYTES) {
    throw new Error('Invalid E2EE key length (expected 256-bit AES-GCM key).')
  }
  const keyCopy = new Uint8Array(raw.byteLength)
  keyCopy.set(raw)
  return cryptoApi.subtle.importKey(
    'raw',
    keyCopy,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

export async function encryptBytesE2ee(
  plainBytes: Uint8Array,
  existingKeyBase64Url?: string,
): Promise<{
  envelopeBytes: Uint8Array
  keyBase64Url: string
}> {
  const cryptoApi = getWebCrypto()
  let cryptoKey: CryptoKey
  let keyBase64Url: string
  if (existingKeyBase64Url) {
    cryptoKey = await importE2eeKey(existingKeyBase64Url)
    keyBase64Url = existingKeyBase64Url.trim()
  } else {
    const generated = await generateE2eeKey()
    cryptoKey = generated.cryptoKey
    keyBase64Url = generated.keyBase64Url
  }

  const iv = new Uint8Array(E2EE_IV_BYTES)
  cryptoApi.getRandomValues(iv)

  const plainCopy = new Uint8Array(plainBytes.byteLength)
  plainCopy.set(plainBytes)

  const cipherBuf = await cryptoApi.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv,
      additionalData: E2EE_ENVELOPE_MAGIC,
    },
    cryptoKey,
    plainCopy,
  )
  const cipherBytes = new Uint8Array(cipherBuf)
  const envelopeBytes = new Uint8Array(
    E2EE_ENVELOPE_MAGIC.length + iv.length + cipherBytes.length,
  )
  envelopeBytes.set(E2EE_ENVELOPE_MAGIC, 0)
  envelopeBytes.set(iv, E2EE_ENVELOPE_MAGIC.length)
  envelopeBytes.set(cipherBytes, E2EE_ENVELOPE_MAGIC.length + iv.length)

  return { envelopeBytes, keyBase64Url }
}

export async function decryptBytesE2ee(
  envelopeBytes: Uint8Array,
  keyBase64Url: string,
): Promise<Uint8Array> {
  if (!isE2eeEnvelope(envelopeBytes)) {
    throw new Error('Payload is not a valid Frameiea E2EE encrypted envelope.')
  }
  const cryptoApi = getWebCrypto()
  const cryptoKey = await importE2eeKey(keyBase64Url)
  const ivStart = E2EE_ENVELOPE_MAGIC.length
  const cipherStart = ivStart + E2EE_IV_BYTES
  const iv = new Uint8Array(E2EE_IV_BYTES)
  iv.set(envelopeBytes.subarray(ivStart, cipherStart))
  const cipherCopy = new Uint8Array(envelopeBytes.length - cipherStart)
  cipherCopy.set(envelopeBytes.subarray(cipherStart))

  try {
    const plainBuf = await cryptoApi.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv,
        additionalData: E2EE_ENVELOPE_MAGIC,
      },
      cryptoKey,
      cipherCopy,
    )
    return new Uint8Array(plainBuf)
  } catch {
    throw new Error('Decryption failed — wrong E2EE key or corrupted encrypted payload.')
  }
}

export async function encryptJsonE2ee(
  value: unknown,
  existingKeyBase64Url?: string,
): Promise<{ envelopeBytes: Uint8Array; keyBase64Url: string }> {
  const bytes = new TextEncoder().encode(JSON.stringify(value))
  return encryptBytesE2ee(bytes, existingKeyBase64Url)
}

export async function decryptJsonE2ee<T = unknown>(
  envelopeBytes: Uint8Array,
  keyBase64Url: string,
): Promise<T> {
  const plainBytes = await decryptBytesE2ee(envelopeBytes, keyBase64Url)
  const text = new TextDecoder().decode(plainBytes)
  return JSON.parse(text) as T
}

export function buildE2eeShareUrl(
  origin: string,
  shareId: string,
  keyBase64Url: string,
): string {
  const cleanOrigin = origin.replace(/\/+$/, '')
  return `${cleanOrigin}${E2EE_SHARE_PATH_PREFIX}${encodeURIComponent(shareId)}#key=${encodeURIComponent(keyBase64Url)}`
}

export function parseE2eeShareLocation(
  pathname: string,
  hash: string,
): { shareId: string; keyBase64Url: string } | null {
  let shareId = ''
  const pathMatch = pathname.match(/\/s\/([^/?#]+)\/?$/)
  if (pathMatch) {
    shareId = decodeURIComponent(pathMatch[1])
  }

  const hashBody = hash.startsWith('#') ? hash.slice(1) : hash
  const params = new URLSearchParams(hashBody)
  if (!shareId) {
    const hashId = params.get('s')
    if (hashId) shareId = hashId.trim()
  }
  const keyBase64Url = params.get('key')?.trim() ?? ''
  if (!shareId || !keyBase64Url) return null
  return { shareId, keyBase64Url }
}
