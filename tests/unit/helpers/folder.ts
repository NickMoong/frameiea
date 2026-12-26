import type { FsDirectoryHandleLike, FsFileHandleLike } from '@/adapters/fileSystemWorkspace'

export interface MockDirNode {
  kind: 'directory'
  name: string
  files: Map<string, Uint8Array>
  dirs: Map<string, MockDirNode>
  writeCounts: Map<string, number>
  /** Files whose writing fails, like on a full disk. A new file is empty at that point. */
  failWrites?: (fileName: string) => boolean
}

function createNotFoundError(name: string): Error {
  const err = new Error(`Not found: ${name}`)
  err.name = 'NotFoundError'
  return err
}

/** In-memory stand-in for a folder picked with the File System Access API. */
export function createMockDirectory(name: string): {
  handle: FsDirectoryHandleLike
  node: MockDirNode
} {
  const makeNode = (dirName: string): MockDirNode => ({
    kind: 'directory',
    name: dirName,
    files: new Map(),
    dirs: new Map(),
    writeCounts: new Map(),
  })

  const wrapDir = (node: MockDirNode): FsDirectoryHandleLike => ({
    kind: 'directory',
    name: node.name,
    async getFileHandle(fileName, options) {
      if (!node.files.has(fileName)) {
        if (!options?.create) throw createNotFoundError(fileName)
        node.files.set(fileName, new Uint8Array())
      }
      const handle: FsFileHandleLike = {
        kind: 'file',
        name: fileName,
        async getFile() {
          const data = node.files.get(fileName) ?? new Uint8Array()
          const blob = new Blob([data as BlobPart])
          return Object.assign(blob, {
            text: async () => new TextDecoder().decode(data),
            arrayBuffer: async () => data.slice().buffer,
          })
        },
        async createWritable() {
          const chunks: Uint8Array[] = []
          return {
            async write(data) {
              if (node.failWrites?.(fileName)) throw new Error('Disk full')
              if (typeof data === 'string') {
                chunks.push(new TextEncoder().encode(data))
              } else if (data instanceof Uint8Array) {
                chunks.push(new Uint8Array(data))
              } else if (data instanceof ArrayBuffer) {
                chunks.push(new Uint8Array(data))
              } else {
                chunks.push(new Uint8Array(await data.arrayBuffer()))
              }
            },
            async close() {
              const total = chunks.reduce((s, c) => s + c.byteLength, 0)
              const merged = new Uint8Array(total)
              let offset = 0
              for (const c of chunks) {
                merged.set(c, offset)
                offset += c.byteLength
              }
              node.files.set(fileName, merged)
              node.writeCounts.set(fileName, (node.writeCounts.get(fileName) ?? 0) + 1)
            },
          }
        },
      }
      return handle
    },
    async getDirectoryHandle(dirName, options) {
      let child = node.dirs.get(dirName)
      if (!child) {
        if (!options?.create) throw createNotFoundError(dirName)
        child = makeNode(dirName)
        node.dirs.set(dirName, child)
      }
      return wrapDir(child)
    },
    async removeEntry(entryName) {
      if (!node.files.delete(entryName)) throw createNotFoundError(entryName)
    },
  })

  const root = makeNode(name)
  return { handle: wrapDir(root), node: root }
}
