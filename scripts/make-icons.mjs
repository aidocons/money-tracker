// Generates placeholder PWA icons (green rounded square, white "G") with no dependencies.
import { deflateSync } from 'node:zlib'
import { writeFileSync } from 'node:fs'

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
const crc = (buf) => {
  let c = 0xffffffff
  for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
const chunk = (type, data) => {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type), data])
  const c = Buffer.alloc(4)
  c.writeUInt32BE(crc(body))
  return Buffer.concat([len, body, c])
}

// coverage of the shape at unit coords (u,v in 0..1)
const inRoundRect = (u, v, r) => {
  const x = Math.min(u, 1 - u), y = Math.min(v, 1 - v)
  if (x >= r || y >= r) return true
  return (r - x) ** 2 + (r - y) ** 2 <= r * r
}
const inG = (u, v) => {
  const dx = u - 0.5, dy = v - 0.5
  const d = Math.hypot(dx, dy)
  const ang = Math.atan2(dy, dx) // -pi..pi, 0 = right
  const ring = d >= 0.2 && d <= 0.32
  // opening on the right, between about -40deg and 0deg (upper right)
  const gap = ang > -0.75 && ang < -0.05
  if (ring && !gap) return true
  // horizontal bar of the G
  return u >= 0.5 && u <= 0.82 && v >= 0.485 && v <= 0.555 && d <= 0.33
}

function png(size, fullBleed) {
  const raw = Buffer.alloc((size * 4 + 1) * size)
  const SS = 3
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0
    for (let x = 0; x < size; x++) {
      let bg = 0, fg = 0
      for (let sy = 0; sy < SS; sy++)
        for (let sx = 0; sx < SS; sx++) {
          const u = (x + (sx + 0.5) / SS) / size, v = (y + (sy + 0.5) / SS) / size
          if (fullBleed || inRoundRect(u, v, 0.22)) {
            bg++
            if (inG(u, v)) fg++
          }
        }
      const n = SS * SS
      const a = bg / n, w = bg ? fg / bg : 0
      const o = y * (size * 4 + 1) + 1 + x * 4
      raw[o] = Math.round(16 + (255 - 16) * w)
      raw[o + 1] = Math.round(185 + (255 - 185) * w)
      raw[o + 2] = Math.round(129 + (255 - 129) * w)
      raw[o + 3] = Math.round(a * 255)
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

writeFileSync('public/icon-192.png', png(192, false))
writeFileSync('public/icon-512.png', png(512, false))
// iOS applies its own rounding, so the apple-touch icon is full bleed
writeFileSync('public/apple-touch-icon.png', png(180, true))
