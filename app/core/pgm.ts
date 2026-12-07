import type { LoadedMap, PgmImage } from '~/types/map'

function isWhitespace(byte: number): boolean {
  return byte === 0x20 || byte === 0x09 || byte === 0x0a || byte === 0x0d
}

/**
 * Parse a binary PGM (P5) ArrayBuffer.
 * Follows Netpbm P5 specification: supports '#' comments in header and
 * consumes exactly one whitespace byte after maxVal before raw raster data.
 */
export function parsePgmP5(buffer: ArrayBuffer): PgmImage {
  const bytes = new Uint8Array(buffer)
  const len = bytes.length
  let offset = 0

  function readToken(): string {
    while (offset < len) {
      const b = bytes[offset]!
      if (b === 0x23) {
        while (offset < len && bytes[offset] !== 0x0a) {
          offset++
        }
        if (offset < len) offset++
      } else if (isWhitespace(b)) {
        offset++
      } else {
        break
      }
    }

    const start = offset
    while (offset < len && !isWhitespace(bytes[offset]!) && bytes[offset] !== 0x23) {
      offset++
    }
    if (start === offset) {
      throw new Error('PGM 文件头解析失败：意外的文件结尾')
    }
    let token = ''
    for (let i = start; i < offset; i++) {
      token += String.fromCharCode(bytes[i]!)
    }
    return token
  }

  const magic = readToken()
  if (magic !== 'P5') {
    throw new Error(`不支持的 PGM 格式 "${magic}"，当前仅支持二进制 P5 格式`)
  }

  const width = Number.parseInt(readToken(), 10)
  const height = Number.parseInt(readToken(), 10)
  const maxVal = Number.parseInt(readToken(), 10)

  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new Error(`无效的 PGM 图像尺寸: ${width} x ${height}`)
  }
  if (!Number.isFinite(maxVal) || maxVal <= 0 || maxVal > 65535) {
    throw new Error(`无效的 PGM 最大灰度值: ${maxVal}`)
  }

  if (offset < len && isWhitespace(bytes[offset]!)) {
    if (bytes[offset] === 0x0d && offset + 1 < len && bytes[offset + 1] === 0x0a) {
      offset += 2
    } else {
      offset += 1
    }
  }

  const pixelCount = width * height
  const bytesPerSample = maxVal < 256 ? 1 : 2
  const expectedBytes = pixelCount * bytesPerSample

  if (len - offset < expectedBytes) {
    throw new Error(
      `PGM 像素数据不完整：需要 ${expectedBytes} 字节，实际剩余 ${len - offset} 字节`
    )
  }

  const pixels = new Uint8Array(pixelCount)
  if (bytesPerSample === 1) {
    const raw = bytes.subarray(offset, offset + pixelCount)
    if (maxVal === 255) {
      pixels.set(raw)
    } else {
      const scale = 255 / maxVal
      for (let i = 0; i < pixelCount; i++) {
        pixels[i] = Math.round(raw[i]! * scale)
      }
    }
  } else {
    const scale = 255 / maxVal
    for (let i = 0; i < pixelCount; i++) {
      const hi = bytes[offset + i * 2]!
      const lo = bytes[offset + i * 2 + 1]!
      const val = (hi << 8) | lo
      pixels[i] = Math.round(val * scale)
    }
  }

  return { width, height, maxVal, pixels }
}

/**
 * Convert parsed P5 PGM grayscale pixels into RGBA ImageData for Canvas 2D.
 */
export function pgmToImageData(pgm: PgmImage, negate = 0): ImageData {
  const { width, height, pixels } = pgm
  const imageData = new ImageData(width, height)
  const data = imageData.data
  const invert = negate !== 0

  for (let i = 0; i < pixels.length; i++) {
    const v = invert ? 255 - pixels[i]! : pixels[i]!
    const idx = i * 4
    data[idx] = v
    data[idx + 1] = v
    data[idx + 2] = v
    data[idx + 3] = 255
  }

  return imageData
}

/**
 * Check whether a pixel coordinate lies in the map's free (white) navigable area,
 * following ROS map_server's free_thresh & negate rules.
 */
export function isFreeSpace(px: number, py: number, map: LoadedMap): boolean {
  const ix = Math.floor(px)
  const iy = Math.floor(py)
  const { width, height, pixels } = map.pgm
  if (ix < 0 || iy < 0 || ix >= width || iy >= height) {
    return false
  }
  const raw = pixels[iy * width + ix]!
  const v = map.yaml.negate !== 0 ? 255 - raw : raw
  const occ = (255 - v) / 255
  return occ < map.yaml.free_thresh
}
