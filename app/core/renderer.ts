import {
  worldToPixel,
  worldYawToCanvasAngle,
} from './coords'
import type {
  LoadedMap,
  Selection,
  VirtualWall,
  Waypoint,
  WorldPoint,
} from '~/types/map'

export interface Viewport {
  offsetX: number
  offsetY: number
  scale: number
}

export interface PoseDraft {
  x: number
  y: number
  yaw: number
}

export interface RenderOptions {
  map: LoadedMap
  mapCanvas: HTMLCanvasElement
  viewport: Viewport
  waypoints: Waypoint[]
  virtualWalls: VirtualWall[]
  selection: Selection
  showLabels: boolean
  showGrid: boolean
  poseDraft: PoseDraft | null
  wallDraft: WorldPoint[]
  wallCursor: WorldPoint | null
}

/**
 * Choose a clean metric major grid spacing (in meters) based on current zoom & map resolution,
 * keeping major grid lines roughly 60-160 CSS pixels apart.
 */
export function getGridMajorStepMeters(scale: number, resolution: number): number {
  const pxPerMeter = scale / resolution
  const candidates = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50]
  for (const step of candidates) {
    if (step * pxPerMeter >= 64) {
      return step
    }
  }
  return 50
}

function drawGrid(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  map: LoadedMap,
  viewport: Viewport
): void {
  const pxPerMeter = viewport.scale / map.yaml.resolution
  if (pxPerMeter <= 0) return

  const majorStep = getGridMajorStepMeters(viewport.scale, map.yaml.resolution)
  const majorPx = majorStep * pxPerMeter
  const originScreen = worldToScreen(0, 0, map, viewport)

  ctx.save()
  ctx.lineWidth = 1

  // Subtle minor subdivisions (half-step) when zoomed in enough
  if (majorPx >= 90) {
    const minorPx = majorPx / 2
    const startMinorX = ((originScreen.sx % minorPx) + minorPx) % minorPx
    const startMinorY = ((originScreen.sy % minorPx) + minorPx) % minorPx

    ctx.strokeStyle = 'rgba(100, 116, 139, 0.11)'
    ctx.beginPath()
    for (let x = startMinorX; x < width; x += minorPx) {
      const rx = Math.round(x) + 0.5
      ctx.moveTo(rx, 0)
      ctx.lineTo(rx, height)
    }
    for (let y = startMinorY; y < height; y += minorPx) {
      const ry = Math.round(y) + 0.5
      ctx.moveTo(0, ry)
      ctx.lineTo(width, ry)
    }
    ctx.stroke()
  }

  // Major metric grid lines aligned to world (0, 0)
  const startMajorX = ((originScreen.sx % majorPx) + majorPx) % majorPx
  const startMajorY = ((originScreen.sy % majorPx) + majorPx) % majorPx

  ctx.strokeStyle = 'rgba(100, 116, 139, 0.24)'
  ctx.beginPath()
  for (let x = startMajorX; x < width; x += majorPx) {
    const rx = Math.round(x) + 0.5
    ctx.moveTo(rx, 0)
    ctx.lineTo(rx, height)
  }
  for (let y = startMajorY; y < height; y += majorPx) {
    const ry = Math.round(y) + 0.5
    ctx.moveTo(0, ry)
    ctx.lineTo(width, ry)
  }
  ctx.stroke()

  ctx.restore()
}

export const POSE_ARROW_LEN_PX = 34
export const POSE_BASE_RADIUS_PX = 6

export function worldToScreen(
  wx: number,
  wy: number,
  map: LoadedMap,
  viewport: Viewport
): { sx: number; sy: number } {
  const { px, py } = worldToPixel(wx, wy, map.pgm.height, map.yaml)
  return {
    sx: viewport.offsetX + px * viewport.scale,
    sy: viewport.offsetY + py * viewport.scale,
  }
}

function drawBadge(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  bgColor: string,
  textColor = '#ffffff'
): void {
  ctx.save()
  ctx.font = '500 11px Inter, system-ui, sans-serif'
  const metrics = ctx.measureText(text)
  const padX = 7
  const height = 20
  const width = metrics.width + padX * 2
  const left = x - width / 2
  const top = y - height / 2

  ctx.shadowColor = 'rgba(15, 23, 42, 0.14)'
  ctx.shadowBlur = 4
  ctx.shadowOffsetY = 1
  ctx.fillStyle = bgColor
  ctx.beginPath()
  ctx.roundRect(left, top, width, height, 6)
  ctx.fill()

  ctx.shadowColor = 'transparent'
  ctx.fillStyle = textColor
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x, y + 0.5)
  ctx.restore()
}

function drawPoseArrow(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  canvasAngle: number,
  color: string,
  isSelected: boolean,
  label?: string
): void {
  const len = POSE_ARROW_LEN_PX
  const tipX = sx + Math.cos(canvasAngle) * len
  const tipY = sy + Math.sin(canvasAngle) * len
  const headLen = 10
  const headSpread = Math.PI / 6

  ctx.save()

  if (isSelected) {
    ctx.beginPath()
    ctx.arc(sx, sy, POSE_BASE_RADIUS_PX + 6, 0, Math.PI * 2)
    ctx.fillStyle = 'rgba(34, 197, 94, 0.22)'
    ctx.fill()
    ctx.strokeStyle = 'rgba(34, 197, 94, 0.8)'
    ctx.lineWidth = 1.5
    ctx.stroke()
  }

  // Arrow shaft (no white border)
  ctx.beginPath()
  ctx.moveTo(sx, sy)
  ctx.lineTo(tipX, tipY)
  ctx.strokeStyle = color
  ctx.lineWidth = 2.8
  ctx.lineCap = 'round'
  ctx.stroke()

  // Arrow head (no white border)
  ctx.beginPath()
  ctx.moveTo(tipX, tipY)
  ctx.lineTo(
    tipX - headLen * Math.cos(canvasAngle - headSpread),
    tipY - headLen * Math.sin(canvasAngle - headSpread)
  )
  ctx.lineTo(
    tipX - headLen * Math.cos(canvasAngle + headSpread),
    tipY - headLen * Math.sin(canvasAngle + headSpread)
  )
  ctx.closePath()
  ctx.fillStyle = color
  ctx.fill()

  // Base circle (no white border)
  ctx.beginPath()
  ctx.arc(sx, sy, POSE_BASE_RADIUS_PX, 0, Math.PI * 2)
  ctx.fillStyle = color
  ctx.fill()

  if (isSelected) {
    ctx.beginPath()
    ctx.arc(tipX, tipY, 4.5, 0, Math.PI * 2)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    ctx.strokeStyle = '#16a34a'
    ctx.lineWidth = 2
    ctx.stroke()
  }

  if (label) {
    drawBadge(ctx, label, sx, sy - 20, 'rgba(34, 197, 94, 0.8)')
  }

  ctx.restore()
}

export function renderScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  opts: RenderOptions
): void {
  const { map, mapCanvas, viewport } = opts

  // 1. Very light gray background
  ctx.fillStyle = '#f4f4f5'
  ctx.fillRect(0, 0, width, height)

  // 2. Map image
  ctx.save()
  const drawW = map.pgm.width * viewport.scale
  const drawH = map.pgm.height * viewport.scale

  ctx.shadowColor = 'rgba(15, 23, 42, 0.10)'
  ctx.shadowBlur = 16
  ctx.shadowOffsetY = 2
  ctx.fillStyle = '#e4e4e7'
  ctx.fillRect(viewport.offsetX, viewport.offsetY, drawW, drawH)
  ctx.shadowColor = 'transparent'

  ctx.imageSmoothingEnabled = viewport.scale < 1
  ctx.drawImage(mapCanvas, viewport.offsetX, viewport.offsetY, drawW, drawH)

  ctx.strokeStyle = 'rgba(161, 161, 170, 0.6)'
  ctx.lineWidth = 1
  ctx.strokeRect(viewport.offsetX, viewport.offsetY, drawW, drawH)
  ctx.restore()

  // 2.5 Optional adaptive metric grid
  if (opts.showGrid) {
    drawGrid(ctx, width, height, map, viewport)
  }

  // 3. Virtual Walls (red; selected keeps glow halo, others are plain solid red lines)
  for (const wall of opts.virtualWalls) {
    if (wall.points.length < 2) continue
    const isSelected =
      opts.selection?.type === 'wall' && opts.selection.id === wall.id
    const screenPts = wall.points.map((p) =>
      worldToScreen(p.x, p.y, map, viewport)
    )

    ctx.save()
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'

    ctx.beginPath()
    screenPts.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo(pt.sx, pt.sy)
      else ctx.lineTo(pt.sx, pt.sy)
    })

    // Only selected wall shows the outer glow/shadow
    if (isSelected) {
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.30)'
      ctx.lineWidth = 10
      ctx.stroke()
    }

    ctx.strokeStyle = '#dc2626'
    ctx.lineWidth = isSelected ? 3.2 : 2.5
    ctx.stroke()

    if (isSelected) {
      for (const pt of screenPts) {
        ctx.beginPath()
        ctx.arc(pt.sx, pt.sy, 5, 0, Math.PI * 2)
        ctx.fillStyle = '#ffffff'
        ctx.fill()
        ctx.strokeStyle = '#dc2626'
        ctx.lineWidth = 1.8
        ctx.stroke()
      }
    }

    if (opts.showLabels) {
      const midIdx = Math.floor((screenPts.length - 1) / 2)
      const a = screenPts[midIdx]!
      const b = screenPts[midIdx + 1] ?? a
      drawBadge(
        ctx,
        wall.name,
        (a.sx + b.sx) / 2,
        (a.sy + b.sy) / 2 - 15,
        'rgba(220, 38, 38, 0.8)'
      )
    }

    ctx.restore()
  }

  // 4. Active Virtual Wall draft
  if (opts.wallDraft.length > 0) {
    const pts = opts.wallDraft.map((p) => worldToScreen(p.x, p.y, map, viewport))
    const cursorPt = opts.wallCursor
      ? worldToScreen(opts.wallCursor.x, opts.wallCursor.y, map, viewport)
      : null

    ctx.save()
    ctx.beginPath()
    pts.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo(pt.sx, pt.sy)
      else ctx.lineTo(pt.sx, pt.sy)
    })
    ctx.strokeStyle = '#ef4444'
    ctx.lineWidth = 2.5
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    ctx.stroke()

    if (cursorPt) {
      const last = pts[pts.length - 1]!
      ctx.beginPath()
      ctx.setLineDash([6, 4])
      ctx.moveTo(last.sx, last.sy)
      ctx.lineTo(cursorPt.sx, cursorPt.sy)
      ctx.strokeStyle = '#dc2626'
      ctx.lineWidth = 2
      ctx.stroke()
      ctx.setLineDash([])
    }

    for (const pt of pts) {
      ctx.beginPath()
      ctx.arc(pt.sx, pt.sy, 4.5, 0, Math.PI * 2)
      ctx.fillStyle = '#ffffff'
      ctx.fill()
      ctx.strokeStyle = '#dc2626'
      ctx.lineWidth = 1.8
      ctx.stroke()
    }
    ctx.restore()
  }

  // 5. Waypoints (2D Goal Poses) - bright green even when selected
  const originYaw = map.yaml.origin[2]
  for (const wp of opts.waypoints) {
    const { sx, sy } = worldToScreen(wp.x, wp.y, map, viewport)
    const isSelected =
      opts.selection?.type === 'waypoint' && opts.selection.id === wp.id
    const canvasAngle = worldYawToCanvasAngle(wp.yaw, originYaw)
    drawPoseArrow(
      ctx,
      sx,
      sy,
      canvasAngle,
      '#22c55e',
      isSelected,
      opts.showLabels ? wp.name : undefined
    )
  }

  // 6. Active 2D Goal Pose draft
  if (opts.poseDraft) {
    const { sx, sy } = worldToScreen(
      opts.poseDraft.x,
      opts.poseDraft.y,
      map,
      viewport
    )
    const canvasAngle = worldYawToCanvasAngle(
      opts.poseDraft.yaw,
      map.yaml.origin[2]
    )
    drawPoseArrow(ctx, sx, sy, canvasAngle, '#22c55e', true)
  }
}
