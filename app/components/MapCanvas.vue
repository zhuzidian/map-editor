<script setup lang="ts">
import {
  canvasAngleToWorldYaw,
  pixelToWorld,
  pointToSegmentDistance,
  worldYawToCanvasAngle,
} from '~/core/coords'
import { isFreeSpace, pgmToImageData } from '~/core/pgm'
import {
  getGridMajorStepMeters,
  POSE_ARROW_LEN_PX,
  renderScene,
  worldToScreen,
  type PoseDraft,
  type Viewport,
} from '~/core/renderer'
import type { WorldPoint } from '~/types/map'

const store = useEditorStore()
const toast = useToast()

const containerRef = ref<HTMLDivElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)

let mapOffscreen: HTMLCanvasElement | null = null
let rafId: number | null = null
let resizeObserver: ResizeObserver | null = null

const viewport: Viewport = {
  offsetX: 0,
  offsetY: 0,
  scale: 1,
}

const isPanning = ref(false)
const poseDraft = ref<PoseDraft | null>(null)
const wallDraft = ref<WorldPoint[]>([])
const wallCursor = ref<WorldPoint | null>(null)

type DragState =
  | { type: 'pan'; startX: number; startY: number; origOffsetX: number; origOffsetY: number }
  | { type: 'pose'; startScreenX: number; startScreenY: number }
  | { type: 'move-waypoint'; id: string; historyPushed: boolean }
  | { type: 'rotate-waypoint'; id: string; historyPushed: boolean }
  | { type: 'move-wall-vertex'; id: string; vertexIndex: number; historyPushed: boolean }
  | null

let dragState: DragState = null

function scheduleRender(): void {
  if (rafId !== null) return
  rafId = requestAnimationFrame(() => {
    rafId = null
    draw()
  })
}

function draw(): void {
  const canvas = canvasRef.value
  const loadedMap = store.map.value
  if (!canvas || !loadedMap || !mapOffscreen) return

  const dpr = window.devicePixelRatio || 1
  const width = canvas.clientWidth
  const height = canvas.clientHeight
  if (width === 0 || height === 0) return

  if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
  }

  const ctx = canvas.getContext('2d')
  if (!ctx) return

  ctx.save()
  ctx.scale(dpr, dpr)
  renderScene(ctx, width, height, {
    map: loadedMap,
    mapCanvas: mapOffscreen,
    viewport,
    waypoints: store.waypoints.value,
    virtualWalls: store.virtualWalls.value,
    selection: store.selection.value,
    showLabels: store.showLabels.value,
    showGrid: store.showGrid.value,
    poseDraft: poseDraft.value,
    wallDraft: wallDraft.value,
    wallCursor: wallCursor.value,
  })
  ctx.restore()
}

function fitToViewport(): void {
  const canvas = canvasRef.value
  const loadedMap = store.map.value
  if (!canvas || !loadedMap) return

  const cw = canvas.clientWidth
  const ch = canvas.clientHeight
  if (cw === 0 || ch === 0) return

  const padTop = 112
  const padBottom = 20
  const padX = 36
  const availW = Math.max(100, cw - padX * 2)
  const availH = Math.max(100, ch - padTop - padBottom)
  const scale = Math.max(
    0.1,
    Math.min(availW / loadedMap.pgm.width, availH / loadedMap.pgm.height, 16)
  )

  viewport.scale = scale
  viewport.offsetX = padX + (availW - loadedMap.pgm.width * scale) / 2
  viewport.offsetY = padTop + (availH - loadedMap.pgm.height * scale) / 2
  store.zoom.value = scale
  scheduleRender()
}

function setZoomAtCenter(nextScale: number): void {
  const canvas = canvasRef.value
  if (!canvas || !store.map.value) return
  const clamped = Math.max(0.1, Math.min(40, Math.round(nextScale * 100) / 100))
  const cx = canvas.clientWidth / 2
  const cy = canvas.clientHeight / 2
  const ratio = clamped / viewport.scale
  viewport.offsetX = cx - (cx - viewport.offsetX) * ratio
  viewport.offsetY = cy - (cy - viewport.offsetY) * ratio
  viewport.scale = clamped
  store.zoom.value = clamped
  scheduleRender()
}

function zoomStep(delta: number): void {
  setZoomAtCenter(viewport.scale + delta)
}

function resetZoomTo100(): void {
  setZoomAtCenter(1)
}

function getScreenPoint(e: MouseEvent | WheelEvent): { sx: number; sy: number } {
  const rect = canvasRef.value!.getBoundingClientRect()
  return {
    sx: e.clientX - rect.left,
    sy: e.clientY - rect.top,
  }
}

function screenToPixel(sx: number, sy: number): { px: number; py: number } {
  return {
    px: (sx - viewport.offsetX) / viewport.scale,
    py: (sy - viewport.offsetY) / viewport.scale,
  }
}

function screenToWorld(sx: number, sy: number): WorldPoint | null {
  const loadedMap = store.map.value
  if (!loadedMap) return null
  const { px, py } = screenToPixel(sx, sy)
  return pixelToWorld(px, py, loadedMap.pgm.height, loadedMap.yaml)
}

function hitTest(sx: number, sy: number) {
  const loadedMap = store.map.value
  if (!loadedMap) return null

  const originYaw = loadedMap.yaml.origin[2]

  if (store.selection.value?.type === 'waypoint') {
    const wp = store.waypoints.value.find((w) => w.id === store.selection.value?.id)
    if (wp) {
      const base = worldToScreen(wp.x, wp.y, loadedMap, viewport)
      const angle = worldYawToCanvasAngle(wp.yaw, originYaw)
      const tipX = base.sx + Math.cos(angle) * POSE_ARROW_LEN_PX
      const tipY = base.sy + Math.sin(angle) * POSE_ARROW_LEN_PX
      if (Math.hypot(sx - tipX, sy - tipY) <= 10) {
        return { kind: 'waypoint-rotate' as const, id: wp.id }
      }
    }
  }

  if (store.selection.value?.type === 'wall') {
    const wall = store.virtualWalls.value.find((w) => w.id === store.selection.value?.id)
    if (wall) {
      for (let i = 0; i < wall.points.length; i++) {
        const pt = worldToScreen(wall.points[i]!.x, wall.points[i]!.y, loadedMap, viewport)
        if (Math.hypot(sx - pt.sx, sy - pt.sy) <= 10) {
          return { kind: 'wall-vertex' as const, id: wall.id, vertexIndex: i }
        }
      }
    }
  }

  for (let i = store.waypoints.value.length - 1; i >= 0; i--) {
    const wp = store.waypoints.value[i]!
    const base = worldToScreen(wp.x, wp.y, loadedMap, viewport)
    const angle = worldYawToCanvasAngle(wp.yaw, originYaw)
    const tipX = base.sx + Math.cos(angle) * POSE_ARROW_LEN_PX
    const tipY = base.sy + Math.sin(angle) * POSE_ARROW_LEN_PX
    const distBase = Math.hypot(sx - base.sx, sy - base.sy)
    const distShaft = pointToSegmentDistance(sx, sy, base.sx, base.sy, tipX, tipY)
    if (distBase <= 12 || distShaft <= 8) {
      return { kind: 'waypoint' as const, id: wp.id }
    }
  }

  for (let i = store.virtualWalls.value.length - 1; i >= 0; i--) {
    const wall = store.virtualWalls.value[i]!
    for (let j = 0; j < wall.points.length - 1; j++) {
      const a = worldToScreen(wall.points[j]!.x, wall.points[j]!.y, loadedMap, viewport)
      const b = worldToScreen(wall.points[j + 1]!.x, wall.points[j + 1]!.y, loadedMap, viewport)
      if (pointToSegmentDistance(sx, sy, a.sx, a.sy, b.sx, b.sy) <= 8) {
        return { kind: 'wall' as const, id: wall.id }
      }
    }
  }

  return null
}

function finishWallDraft(): void {
  if (wallDraft.value.length >= 2) {
    store.addVirtualWall(wallDraft.value)
  }
  wallDraft.value = []
  wallCursor.value = null
  scheduleRender()
}

function cancelDrafts(): void {
  poseDraft.value = null
  wallDraft.value = []
  wallCursor.value = null
  dragState = null
  isPanning.value = false
  scheduleRender()
}

function onMouseDown(e: MouseEvent): void {
  if (!store.map.value) return
  const { sx, sy } = getScreenPoint(e)

  if (e.button === 2) {
    if (store.tool.value === 'wall' && wallDraft.value.length > 0) {
      finishWallDraft()
    } else if (poseDraft.value) {
      cancelDrafts()
    }
    return
  }

  if (e.button === 1 || (e.button === 0 && store.tool.value === 'pan')) {
    e.preventDefault()
    isPanning.value = true
    dragState = {
      type: 'pan',
      startX: sx,
      startY: sy,
      origOffsetX: viewport.offsetX,
      origOffsetY: viewport.offsetY,
    }
    return
  }

  if (e.button !== 0) return

  const world = screenToWorld(sx, sy)
  if (!world) return

  if (store.tool.value === 'pose') {
    const { px, py } = screenToPixel(sx, sy)
    if (!isFreeSpace(px, py, store.map.value)) {
      toast.add({
        title: '无法在此处添加任务点',
        description: '任务点只能放置在地图的白色可行区域内',
        icon: 'i-lucide-ban',
        color: 'warning',
      })
      return
    }
    poseDraft.value = { x: world.x, y: world.y, yaw: 0 }
    dragState = { type: 'pose', startScreenX: sx, startScreenY: sy }
    scheduleRender()
    return
  }

  if (store.tool.value === 'wall') {
    wallDraft.value = [...wallDraft.value, world]
    wallCursor.value = world
    scheduleRender()
    return
  }

  // 'select' mode: select/edit waypoints or virtual walls only
  const hit = hitTest(sx, sy)
  if (!hit) {
    store.selection.value = null
    scheduleRender()
    return
  }

  if (hit.kind === 'waypoint-rotate') {
    dragState = { type: 'rotate-waypoint', id: hit.id, historyPushed: false }
  } else if (hit.kind === 'wall-vertex') {
    dragState = {
      type: 'move-wall-vertex',
      id: hit.id,
      vertexIndex: hit.vertexIndex,
      historyPushed: false,
    }
  } else if (hit.kind === 'waypoint') {
    store.selection.value = { type: 'waypoint', id: hit.id }
    dragState = { type: 'move-waypoint', id: hit.id, historyPushed: false }
  } else if (hit.kind === 'wall') {
    store.selection.value = { type: 'wall', id: hit.id }
  }
  scheduleRender()
}

function onMouseMove(e: MouseEvent): void {
  const loadedMap = store.map.value
  if (!loadedMap) return
  const { sx, sy } = getScreenPoint(e)

  const world = screenToWorld(sx, sy)
  if (!world) return

  if (store.tool.value === 'wall' && wallDraft.value.length > 0) {
    wallCursor.value = world
    scheduleRender()
  }

  if (!dragState) return

  if (dragState.type === 'pan') {
    viewport.offsetX = dragState.origOffsetX + (sx - dragState.startX)
    viewport.offsetY = dragState.origOffsetY + (sy - dragState.startY)
    scheduleRender()
    return
  }

  if (dragState.type === 'pose' && poseDraft.value) {
    const dx = sx - dragState.startScreenX
    const dy = sy - dragState.startScreenY
    if (Math.hypot(dx, dy) > 3) {
      const canvasAngle = Math.atan2(dy, dx)
      poseDraft.value = {
        ...poseDraft.value,
        yaw: canvasAngleToWorldYaw(canvasAngle, loadedMap.yaml.origin[2]),
      }
    }
    scheduleRender()
    return
  }

  if (dragState.type === 'move-waypoint') {
    const { px, py } = screenToPixel(sx, sy)
    if (!isFreeSpace(px, py, loadedMap)) {
      return
    }
    if (!dragState.historyPushed) {
      store.pushHistory()
      dragState.historyPushed = true
    }
    store.updateWaypoint(dragState.id, { x: world.x, y: world.y }, false)
    scheduleRender()
    return
  }

  if (dragState.type === 'rotate-waypoint') {
    const targetId = dragState.id
    const wp = store.waypoints.value.find((w) => w.id === targetId)
    if (wp) {
      if (!dragState.historyPushed) {
        store.pushHistory()
        dragState.historyPushed = true
      }
      const base = worldToScreen(wp.x, wp.y, loadedMap, viewport)
      const canvasAngle = Math.atan2(sy - base.sy, sx - base.sx)
      const yaw = canvasAngleToWorldYaw(canvasAngle, loadedMap.yaml.origin[2])
      store.updateWaypoint(wp.id, { yaw }, false)
      scheduleRender()
    }
    return
  }

  if (dragState.type === 'move-wall-vertex') {
    const targetId = dragState.id
    const targetVertexIndex = dragState.vertexIndex
    const wall = store.virtualWalls.value.find((w) => w.id === targetId)
    if (wall) {
      if (!dragState.historyPushed) {
        store.pushHistory()
        dragState.historyPushed = true
      }
      const nextPts = wall.points.map((pt, idx) =>
        idx === targetVertexIndex ? { x: world.x, y: world.y } : pt
      )
      store.updateVirtualWall(wall.id, { points: nextPts }, false)
      scheduleRender()
    }
  }
}

function onMouseUp(): void {
  if (!dragState) return

  if (dragState.type === 'pose' && poseDraft.value) {
    const { x, y, yaw } = poseDraft.value
    poseDraft.value = null
    store.addWaypoint(x, y, yaw)
  }

  dragState = null
  isPanning.value = false
  scheduleRender()
}

function onDoubleClick(): void {
  if (store.tool.value === 'wall' && wallDraft.value.length >= 2) {
    const pts = wallDraft.value
    if (pts.length >= 3) {
      const a = pts[pts.length - 1]!
      const b = pts[pts.length - 2]!
      if (Math.hypot(a.x - b.x, a.y - b.y) < 1e-4) {
        wallDraft.value = pts.slice(0, -1)
      }
    }
    finishWallDraft()
  }
}

function onWheel(e: WheelEvent): void {
  if (!store.map.value) return
  e.preventDefault()
  const { sx, sy } = getScreenPoint(e)

  const zoomFactor = e.deltaY < 0 ? 1.15 : 1 / 1.15
  const nextScale = Math.max(0.1, Math.min(40, viewport.scale * zoomFactor))
  const ratio = nextScale / viewport.scale

  viewport.offsetX = sx - (sx - viewport.offsetX) * ratio
  viewport.offsetY = sy - (sy - viewport.offsetY) * ratio
  viewport.scale = nextScale
  store.zoom.value = nextScale
  scheduleRender()
}

function onKeyDown(e: KeyboardEvent): void {
  const target = e.target as HTMLElement | null
  if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
    return
  }

  if (e.key === 'Escape') {
    cancelDrafts()
  } else if (e.key === 'Enter' && store.tool.value === 'wall' && wallDraft.value.length >= 2) {
    finishWallDraft()
  } else if (e.key === 'Backspace' && store.tool.value === 'wall' && wallDraft.value.length > 0) {
    e.preventDefault()
    wallDraft.value = wallDraft.value.slice(0, -1)
    scheduleRender()
  }
}

watch(
  () => store.map.value,
  (loadedMap) => {
    cancelDrafts()
    if (!loadedMap) {
      mapOffscreen = null
      return
    }
    const offscreen = document.createElement('canvas')
    offscreen.width = loadedMap.pgm.width
    offscreen.height = loadedMap.pgm.height
    const octx = offscreen.getContext('2d')
    if (octx) {
      const imgData = pgmToImageData(loadedMap.pgm, loadedMap.yaml.negate)
      octx.putImageData(imgData, 0, 0)
    }
    mapOffscreen = offscreen
    requestAnimationFrame(() => fitToViewport())
  },
  { immediate: true }
)

watch(
  () => store.tool.value,
  () => {
    cancelDrafts()
  }
)

watch(
  () => store.fitViewTrigger.value,
  () => {
    fitToViewport()
  }
)

watch(
  [
    () => store.waypoints.value,
    () => store.virtualWalls.value,
    () => store.selection.value,
    () => store.showLabels.value,
    () => store.showGrid.value,
  ],
  () => scheduleRender(),
  { deep: true }
)

onMounted(() => {
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('mouseup', onMouseUp)

  if (containerRef.value) {
    resizeObserver = new ResizeObserver(() => scheduleRender())
    resizeObserver.observe(containerRef.value)
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeyDown)
  window.removeEventListener('mouseup', onMouseUp)
  resizeObserver?.disconnect()
  if (rafId !== null) cancelAnimationFrame(rafId)
})

const gridStepLabel = computed(() => {
  const loadedMap = store.map.value
  if (!loadedMap) return ''
  const step = getGridMajorStepMeters(store.zoom.value, loadedMap.yaml.resolution)
  return step < 1 ? `${Math.round(step * 100)} cm` : `${step} m`
})

const cursorClass = computed(() => {
  if (isPanning.value) return 'cursor-grabbing'
  if (store.tool.value === 'pan') return 'cursor-grab'
  if (store.tool.value === 'pose' || store.tool.value === 'wall') {
    return 'cursor-crosshair'
  }
  return 'cursor-default'
})

const toolHint = computed(() => {
  switch (store.tool.value) {
    case 'pan':
      return '按住左键拖拽可移动地图 · 滚轮可缩放地图'
    case 'select':
      if (store.selection.value?.type === 'waypoint') {
        return '拖动圆点可移动任务点位置 · 拖动箭头白色端点可旋转朝向 · 按 Delete 删除'
      }
      if (store.selection.value?.type === 'wall') {
        return '拖动白色顶点可调整虚拟墙位置 · 按 Delete 删除'
      }
      return '点击任务点或虚拟墙可选中并编辑'
    case 'pose':
      return '在地图白色可行区域按下左键确定位置，拖动设置朝向，松开完成添加'
    case 'wall':
      return '依次点击绘制虚拟墙 · 按 Enter 结束绘制 · 按 Esc 取消绘制'
  }
})
</script>

<template>
  <div
    ref="containerRef"
    class="relative w-full h-full overflow-hidden bg-zinc-100"
    @contextmenu.prevent
  >
    <canvas
      v-show="store.map.value"
      ref="canvasRef"
      class="block w-full h-full"
      :class="cursorClass"
      @mousedown="onMouseDown"
      @mousemove="onMouseMove"
      @dblclick="onDoubleClick"
      @wheel="onWheel"
    />

    <!-- Centered usage hint right below the floating top toolbar -->
    <div
      v-if="store.map.value"
      class="pointer-events-none absolute top-[68px] left-1/2 -translate-x-1/2 z-10 flex items-center gap-2 whitespace-nowrap rounded-lg bg-white/90 border border-zinc-200/80 shadow-xs px-3 py-1.5 text-xs text-zinc-600 backdrop-blur-sm"
    >
      <UIcon name="i-lucide-info" class="size-3.5 text-sky-600 shrink-0" />
      <span>{{ toolHint }}</span>
    </div>

    <!-- Bottom-left floating zoom controls & grid scale indicator -->
    <div
      v-if="store.map.value"
      class="absolute bottom-4 left-4 z-20 flex items-center gap-2"
    >
      <div
        class="flex items-center gap-1.5 rounded-lg bg-white/95 border border-zinc-200 shadow-sm p-1 backdrop-blur-sm"
      >
        <div class="flex items-center gap-0.5">
          <UTooltip text="缩小 10%">
            <UButton
              icon="i-lucide-minus"
              size="xs"
              color="neutral"
              variant="ghost"
              @click="zoomStep(-0.1)"
            />
          </UTooltip>
          <span class="font-mono text-xs min-w-12 text-center text-zinc-600 select-none">
            {{ Math.round(store.zoom.value * 100) }}%
          </span>
          <UTooltip text="放大 10%">
            <UButton
              icon="i-lucide-plus"
              size="xs"
              color="neutral"
              variant="ghost"
              @click="zoomStep(0.1)"
            />
          </UTooltip>
        </div>

        <USeparator orientation="vertical" class="h-4" />

        <div class="flex items-center gap-0.5">
          <UTooltip text="重置到 100%">
            <UButton
              icon="i-lucide-rotate-ccw"
              size="xs"
              color="neutral"
              variant="ghost"
              @click="resetZoomTo100()"
            />
          </UTooltip>
          <UTooltip text="适应窗口">
            <UButton
              icon="i-lucide-maximize-2"
              size="xs"
              color="neutral"
              variant="ghost"
              @click="fitToViewport()"
            />
          </UTooltip>
        </div>
      </div>

      <div
        v-if="store.showGrid.value"
        class="rounded-lg bg-white/95 border border-zinc-200 shadow-sm px-2.5 py-1.5 text-xs text-zinc-600 backdrop-blur-sm select-none"
      >
        网格：<span class="font-mono font-medium text-zinc-800">{{ gridStepLabel }}/格</span>
      </div>
    </div>

    <!-- Loading state -->
    <div
      v-if="store.loading.value"
      class="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-zinc-100/90 text-zinc-600"
    >
      <UIcon name="i-lucide-loader-circle" class="size-7 animate-spin text-sky-600" />
      <p class="text-sm">正在加载地图...</p>
    </div>

    <!-- Missing map notice -->
    <div
      v-else-if="store.error.value"
      class="absolute inset-0 flex items-center justify-center p-6 bg-zinc-100"
    >
      <UCard class="max-w-md w-full shadow-sm">
        <div class="space-y-4">
          <UAlert
            color="warning"
            variant="soft"
            icon="i-lucide-alert-circle"
            title="未能加载地图文件"
            :description="store.error.value"
          />

          <div class="rounded-lg bg-zinc-50 border border-zinc-200 p-3.5 text-xs text-zinc-600 space-y-2">
            <div class="flex items-center gap-1.5 font-medium text-zinc-800">
              <UIcon name="i-lucide-folder-open" class="size-4 text-sky-600" />
              <span>请将地图文件放入 <code class="text-sky-700 font-semibold">public/</code> 目录，然后按 F5 刷新页面：</span>
            </div>
            <ul class="list-disc list-inside font-mono text-zinc-600 space-y-1 pl-1">
              <li>public/map.pgm</li>
              <li>public/map.yaml</li>
            </ul>
          </div>
        </div>
      </UCard>
    </div>
  </div>
</template>
