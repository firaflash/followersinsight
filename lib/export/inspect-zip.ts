// Reads only the ZIP's file index (central directory) in the browser.
// No file contents are decompressed, parsed or sent anywhere.

export interface ZipInspection {
  entryCount: number
  jsonCount: number
  htmlCount: number
  format: 'json' | 'html' | 'mixed' | 'unknown'
  isInstagram: boolean
  found: {
    followers: boolean
    following: boolean
    likes: boolean
    comments: boolean
    messages: boolean
    saved: boolean
  }
}

const EOCD_SIG = 0x06054b50
const ZIP64_LOCATOR_SIG = 0x07064b50
const ZIP64_EOCD_SIG = 0x06064b50
const CEN_SIG = 0x02014b50
const MAX_DIRECTORY_BYTES = 128 * 1024 * 1024

async function readBytes(file: File, start: number, end: number): Promise<DataView> {
  return new DataView(await file.slice(start, end).arrayBuffer())
}

async function readCentralDirectory(file: File): Promise<{ offset: number; size: number; count: number }> {
  const tailStart = Math.max(0, file.size - (65535 + 22 + 20))
  const tail = await readBytes(file, tailStart, file.size)

  let eocd = -1
  for (let i = tail.byteLength - 22; i >= 0; i--) {
    if (tail.getUint32(i, true) === EOCD_SIG) {
      eocd = i
      break
    }
  }
  if (eocd < 0) throw new Error('Not a readable ZIP archive.')

  let count = tail.getUint16(eocd + 10, true)
  let size = tail.getUint32(eocd + 12, true)
  let offset = tail.getUint32(eocd + 16, true)

  const needsZip64 = count === 0xffff || size === 0xffffffff || offset === 0xffffffff
  if (needsZip64) {
    const locator = eocd - 20
    if (locator < 0 || tail.getUint32(locator, true) !== ZIP64_LOCATOR_SIG) {
      throw new Error('Unsupported ZIP layout.')
    }
    const zip64Offset = Number(tail.getBigUint64(locator + 8, true))
    const zip64 = await readBytes(file, zip64Offset, zip64Offset + 56)
    if (zip64.getUint32(0, true) !== ZIP64_EOCD_SIG) throw new Error('Unsupported ZIP layout.')
    count = Number(zip64.getBigUint64(32, true))
    size = Number(zip64.getBigUint64(40, true))
    offset = Number(zip64.getBigUint64(48, true))
  }

  if (size > MAX_DIRECTORY_BYTES) throw new Error('This archive has an unusually large file index.')
  return { offset, size, count }
}

export async function listZipEntries(file: File): Promise<string[]> {
  const { offset, size } = await readCentralDirectory(file)
  const view = await readBytes(file, offset, offset + size)
  const decoder = new TextDecoder('utf-8')
  const names: string[] = []

  let pos = 0
  while (pos + 46 <= view.byteLength && view.getUint32(pos, true) === CEN_SIG) {
    const nameLen = view.getUint16(pos + 28, true)
    const extraLen = view.getUint16(pos + 30, true)
    const commentLen = view.getUint16(pos + 32, true)
    const nameBytes = new Uint8Array(view.buffer, view.byteOffset + pos + 46, nameLen)
    names.push(decoder.decode(nameBytes))
    pos += 46 + nameLen + extraLen + commentLen
  }
  return names
}

export async function inspectZip(file: File): Promise<ZipInspection> {
  const names = (await listZipEntries(file)).filter((n) => !n.endsWith('/'))
  const lower = names.map((n) => n.toLowerCase())
  const has = (...needles: string[]) => lower.some((n) => needles.some((needle) => n.includes(needle)))

  const jsonCount = lower.filter((n) => n.endsWith('.json')).length
  const htmlCount = lower.filter((n) => n.endsWith('.html')).length

  const found = {
    followers: has('followers_1.json', 'followers_and_following/followers', 'followers.html'),
    following: has('following.json', 'followers_and_following/following', 'following.html'),
    likes: has('liked_posts', 'post_likes', 'story_likes'),
    comments: has('post_comments', 'reel_comments', 'liked_comments'),
    messages: has('messages/inbox', 'your_instagram_activity/messages'),
    saved: has('saved_posts', 'saved_collections'),
  }

  const format: ZipInspection['format'] =
    jsonCount > 0 && htmlCount > 0 ? 'mixed' : jsonCount > 0 ? 'json' : htmlCount > 0 ? 'html' : 'unknown'

  return {
    entryCount: names.length,
    jsonCount,
    htmlCount,
    format,
    isInstagram:
      found.followers ||
      found.following ||
      has('your_instagram_activity', 'connections/', 'personal_information', 'instagram_activity'),
    found,
  }
}
