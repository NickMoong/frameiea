/**
 * Pure PNG binary metadata injector & extractor for Frameiea (ComfyUI-style Remix PNGs).
 *
 * Embeds a compressed AUF v2 storyboard payload into a standard PNG `tEXt` chunk
 * (`frameiea_auf_v2`) right before the `IEND` chunk with valid IEEE 802.3 CRC-32.
 * Zero DOM or Node dependencies — runs identically in browsers and Node tests.
 */
import { decodeDocumentPayload, encodeDocumentPayload } from '@/core/shareLink'
import type { StoryboardDocument } from '@/types/storyboard'

export const PNG_META_KEYWORD = 'frameiea_auf_v2'

const PNG_SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n += 1) {
    let c = n
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    table[n] = c >>> 0
  }
  return table
})()

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < bytes.length; i += 1) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8)
  }
  return (c ^ 0xffffffff) >>> 0
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) |
      (bytes[offset + 1] << 16) |
      (bytes[offset + 2] << 8) |
      bytes[offset + 3]) >>>
    0
  )
}

function writeUint32BE(target: Uint8Array, offset: number, value: number): void {
  target[offset] = (value >>> 24) & 0xff
  target[offset + 1] = (value >>> 16) & 0xff
  target[offset + 2] = (value >>> 8) & 0xff
  target[offset + 3] = value & 0xff
}

function asciiToBytes(str: string): Uint8Array {
  const out = new Uint8Array(str.length)
  for (let i = 0; i < str.length; i += 1) {
    out[i] = str.charCodeAt(i) & 0xff
  }
  return out
}

function bytesToAscii(bytes: Uint8Array, start: number, end: number): string {
  let out = ''
  for (let i = start; i < end; i += 1) {
    out += String.fromCharCode(bytes[i])
  }
  return out
}

export function isPngBytes(bytes: Uint8Array): boolean {
  if (bytes.length < PNG_SIGNATURE.length) return false
  for (let i = 0; i < PNG_SIGNATURE.length; i += 1) {
    if (bytes[i] !== PNG_SIGNATURE[i]) return false
  }
  return true
}

function buildTextChunk(keyword: string, text: string): Uint8Array {
  const keyBytes = asciiToBytes(keyword)
  const textBytes = asciiToBytes(text)
  const dataLen = keyBytes.length + 1 + textBytes.length
  const chunk = new Uint8Array(12 + dataLen)

  writeUint32BE(chunk, 0, dataLen)
  // Chunk type: 'tEXt'
  chunk[4] = 0x74
  chunk[5] = 0x45
  chunk[6] = 0x58
  chunk[7] = 0x74

  chunk.set(keyBytes, 8)
  chunk[8 + keyBytes.length] = 0 // null separator
  chunk.set(textBytes, 8 + keyBytes.length + 1)

  const checksum = crc32(chunk.subarray(4, 8 + dataLen))
  writeUint32BE(chunk, 8 + dataLen, checksum)
  return chunk
}

/**
 * Injects (or replaces) a PNG `tEXt` chunk right before `IEND`.
 * Returns original bytes untouched if input is not a valid PNG.
 */
export function injectPngTextChunk(
  pngBytes: Uint8Array,
  keyword: string,
  text: string,
): Uint8Array {
  if (!isPngBytes(pngBytes)) return pngBytes

  const chunks: Uint8Array[] = [pngBytes.subarray(0, 8)]
  const newChunk = buildTextChunk(keyword, text)
  let inserted = false
  let offset = 8

  while (offset + 12 <= pngBytes.length) {
    const length = readUint32BE(pngBytes, offset)
    const totalChunkLen = 12 + length
    if (offset + totalChunkLen > pngBytes.length) {
      return pngBytes
    }

    const type = bytesToAscii(pngBytes, offset + 4, offset + 8)
    const chunkSlice = pngBytes.subarray(offset, offset + totalChunkLen)

    if (type === 'tEXt') {
      const dataStart = offset + 8
      const dataEnd = dataStart + length
      let nullIdx = -1
      for (let i = dataStart; i < dataEnd; i += 1) {
        if (pngBytes[i] === 0) {
          nullIdx = i
          break
        }
      }
      if (nullIdx > dataStart) {
        const existingKey = bytesToAscii(pngBytes, dataStart, nullIdx)
        if (existingKey === keyword) {
          offset += totalChunkLen
          continue
        }
      }
    }

    if (type === 'IEND' && !inserted) {
      chunks.push(newChunk)
      inserted = true
    }

    chunks.push(chunkSlice)
    offset += totalChunkLen

    if (type === 'IEND') break
  }

  if (!inserted) {
    chunks.push(newChunk)
  }

  const totalSize = chunks.reduce((sum, part) => sum + part.length, 0)
  const result = new Uint8Array(totalSize)
  let pos = 0
  for (const part of chunks) {
    result.set(part, pos)
    pos += part.length
  }
  return result
}

/**
 * Extracts a PNG `tEXt` chunk value matching `keyword`, or `null` if absent/invalid.
 */
export function extractPngTextChunk(pngBytes: Uint8Array, keyword: string): string | null {
  if (!isPngBytes(pngBytes)) return null

  let offset = 8
  while (offset + 12 <= pngBytes.length) {
    const length = readUint32BE(pngBytes, offset)
    const totalChunkLen = 12 + length
    if (offset + totalChunkLen > pngBytes.length) return null

    const type = bytesToAscii(pngBytes, offset + 4, offset + 8)
    if (type === 'tEXt') {
      const dataStart = offset + 8
      const dataEnd = dataStart + length
      let nullIdx = -1
      for (let i = dataStart; i < dataEnd; i += 1) {
        if (pngBytes[i] === 0) {
          nullIdx = i
          break
        }
      }
      if (nullIdx > dataStart) {
        const chunkKey = bytesToAscii(pngBytes, dataStart, nullIdx)
        if (chunkKey === keyword) {
          return bytesToAscii(pngBytes, nullIdx + 1, dataEnd)
        }
      }
    }

    offset += totalChunkLen
    if (type === 'IEND') break
  }

  return null
}

/**
 * Embeds a compressed, image-sanitized AUF v2 StoryboardDocument inside a PNG buffer.
 */
export async function embedStoryboardInPngBytes(
  pngBytes: Uint8Array,
  doc: StoryboardDocument,
): Promise<Uint8Array> {
  if (!isPngBytes(pngBytes)) return pngBytes
  const { payload } = await encodeDocumentPayload(doc)
  return injectPngTextChunk(pngBytes, PNG_META_KEYWORD, payload)
}

/**
 * Extracts and validates an embedded Frameiea StoryboardDocument from a PNG buffer.
 */
export async function extractStoryboardFromPngBytes(
  pngBytes: Uint8Array,
): Promise<StoryboardDocument | null> {
  const payload = extractPngTextChunk(pngBytes, PNG_META_KEYWORD)
  if (!payload) return null
  return decodeDocumentPayload(payload)
}
