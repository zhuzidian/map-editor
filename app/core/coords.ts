import type { MapYaml, PixelPoint, WorldPoint } from '~/types/map'

export function normalizeAngle(rad: number): number {
  let a = rad % (2 * Math.PI)
  if (a > Math.PI) a -= 2 * Math.PI
  if (a <= -Math.PI) a += 2 * Math.PI
  return a
}

export function radToDeg(rad: number): number {
  return (rad * 180) / Math.PI
}

export function degToRad(deg: number): number {
  return (deg * Math.PI) / 180
}

export function pixelToWorld(
  px: number,
  py: number,
  imageHeight: number,
  meta: MapYaml
): WorldPoint {
  const [ox, oy, oyaw] = meta.origin
  const mx = px * meta.resolution
  const my = (imageHeight - py) * meta.resolution

  if (oyaw === 0) {
    return { x: ox + mx, y: oy + my }
  }
  const c = Math.cos(oyaw)
  const s = Math.sin(oyaw)
  return {
    x: ox + mx * c - my * s,
    y: oy + mx * s + my * c,
  }
}

export function worldToPixel(
  wx: number,
  wy: number,
  imageHeight: number,
  meta: MapYaml
): PixelPoint {
  const [ox, oy, oyaw] = meta.origin
  const dx = wx - ox
  const dy = wy - oy

  let mx = dx
  let my = dy
  if (oyaw !== 0) {
    const c = Math.cos(-oyaw)
    const s = Math.sin(-oyaw)
    mx = dx * c - dy * s
    my = dx * s + dy * c
  }

  return {
    px: mx / meta.resolution,
    py: imageHeight - my / meta.resolution,
  }
}

export function worldYawToCanvasAngle(worldYaw: number, originYaw = 0): number {
  return -(worldYaw - originYaw)
}

export function canvasAngleToWorldYaw(canvasAngle: number, originYaw = 0): number {
  return normalizeAngle(-canvasAngle + originYaw)
}

export function pointToSegmentDistance(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const dx = x2 - x1
  const dy = y2 - y1
  const lenSq = dx * dx + dy * dy
  if (lenSq === 0) {
    return Math.hypot(px - x1, py - y1)
  }
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq
  t = Math.max(0, Math.min(1, t))
  const projX = x1 + t * dx
  const projY = y1 + t * dy
  return Math.hypot(px - projX, py - projY)
}
