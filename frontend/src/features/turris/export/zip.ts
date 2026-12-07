/**
 * 纯前端 ZIP 打包（store 模式：不压缩，只装箱）。
 *
 * 为什么自己写而不是装 jszip：整个导出链路是「前端 Blob 直下、不经过后端」，
 * 加一个 200KB 的依赖只为把几个 md 装进一个包不划算；store 模式下 md 本身
 * 已经很小（160 个馆员合计约 1MB），压缩收益可以忽略。
 *
 * 产物：合规的 ZIP（PKZIP 2.0，UTF-8 文件名 flag 0x0800），Windows 资源管理器 /
 * macOS 归档工具 / 7-Zip 均可直接解压。
 */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]!) & 0xff]! ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

const encoder = new TextEncoder()

export interface ZipInput {
  /** 包内路径，可含 `/` 表示目录（父目录不需要单独建条目）。 */
  name: string
  /** UTF-8 文本内容。 */
  content: string
}

interface PreparedEntry {
  nameBytes: Uint8Array
  data: Uint8Array
  crc: number
  offset: number
}

/** DOS 时间戳（zip 用 2 秒精度；用导出时刻即可）。 */
function dosDateTime(d = new Date()): { time: number; date: number } {
  const time = ((d.getHours() & 0x1f) << 11) | ((d.getMinutes() & 0x3f) << 5) | ((d.getSeconds() / 2) & 0x1f)
  const date = (((d.getFullYear() - 1980) & 0x7f) << 9) | (((d.getMonth() + 1) & 0x0f) << 5) | (d.getDate() & 0x1f)
  return { time, date }
}

class ByteWriter {
  private chunks: Uint8Array[] = []
  private length = 0

  u16(v: number): void {
    const b = new Uint8Array(2)
    b[0] = v & 0xff
    b[1] = (v >>> 8) & 0xff
    this.push(b)
  }

  u32(v: number): void {
    const b = new Uint8Array(4)
    b[0] = v & 0xff
    b[1] = (v >>> 8) & 0xff
    b[2] = (v >>> 16) & 0xff
    b[3] = (v >>> 24) & 0xff
    this.push(b)
  }

  bytes(b: Uint8Array): void {
    this.push(b)
  }

  private push(b: Uint8Array): void {
    this.chunks.push(b)
    this.length += b.length
  }

  result(): Uint8Array {
    const out = new Uint8Array(this.length)
    let at = 0
    for (const c of this.chunks) {
      out.set(c, at)
      at += c.length
    }
    return out
  }
}

/** 打一个 store 模式 zip 包。空列表返回空包（EOCD only），不抛错。 */
export function buildZip(files: readonly ZipInput[], stamp = new Date()): Blob {
  const { time, date } = dosDateTime(stamp)
  const parts: Uint8Array[] = []
  const entries: PreparedEntry[] = []
  let offset = 0

  for (const file of files) {
    const nameBytes = encoder.encode(file.name)
    const data = encoder.encode(file.content)
    const crc = crc32(data)
    const w = new ByteWriter()
    // local file header
    w.u32(0x04034b50)
    w.u16(20) // version needed
    w.u16(0x0800) // UTF-8 flag
    w.u16(0) // method = store
    w.u16(time)
    w.u16(date)
    w.u32(crc)
    w.u32(data.length) // compressed size
    w.u32(data.length) // uncompressed size
    w.u16(nameBytes.length)
    w.u16(0) // extra len
    w.bytes(nameBytes)
    w.bytes(data)
    const chunk = w.result()
    parts.push(chunk)
    entries.push({ nameBytes, data, crc, offset })
    offset += chunk.length
  }

  const centralOffset = offset
  let centralSize = 0
  for (const e of entries) {
    const w = new ByteWriter()
    w.u32(0x02014b50)
    w.u16(20) // version made by
    w.u16(20) // version needed
    w.u16(0x0800)
    w.u16(0)
    w.u16(time)
    w.u16(date)
    w.u32(e.crc)
    w.u32(e.data.length)
    w.u32(e.data.length)
    w.u16(e.nameBytes.length)
    w.u16(0) // extra
    w.u16(0) // comment
    w.u16(0) // disk number
    w.u16(0) // internal attrs
    w.u32(0) // external attrs
    w.u32(e.offset)
    w.bytes(e.nameBytes)
    const chunk = w.result()
    parts.push(chunk)
    centralSize += chunk.length
  }

  const end = new ByteWriter()
  end.u32(0x06054b50)
  end.u16(0) // disk
  end.u16(0) // disk with cd
  end.u16(entries.length)
  end.u16(entries.length)
  end.u32(centralSize)
  end.u32(centralOffset)
  end.u16(0) // comment len
  parts.push(end.result())

  return new Blob(parts as BlobPart[], { type: 'application/zip' })
}
