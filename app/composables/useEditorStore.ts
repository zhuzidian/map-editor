import { HistoryStack } from '~/core/history'
import { loadMapFromUrls } from '~/core/loader'
import { normalizeAngle } from '~/core/coords'
import type {
  EditorSnapshot,
  LoadedMap,
  Selection,
  ToolMode,
  VirtualWall,
  Waypoint,
  WorldPoint,
} from '~/types/map'

const map = ref<LoadedMap | null>(null)
const loading = ref(false)
const error = ref<string | null>(null)

const tool = ref<ToolMode>('pan')
const waypoints = ref<Waypoint[]>([])
const virtualWalls = ref<VirtualWall[]>([])
const selection = ref<Selection>(null)

const zoom = ref(1)
const fitViewTrigger = ref(0)
const showLabels = ref(true)
const showGrid = ref(false)

const history = new HistoryStack(50)
const historyVersion = ref(0)

let wpCounter = 1
let wallCounter = 1

function round(n: number, digits = 4): number {
  const factor = 10 ** digits
  return Math.round(n * factor) / factor
}

function getSnapshot(): EditorSnapshot {
  return {
    waypoints: waypoints.value,
    virtualWalls: virtualWalls.value,
  }
}

function applySnapshot(snapshot: EditorSnapshot): void {
  waypoints.value = snapshot.waypoints
  virtualWalls.value = snapshot.virtualWalls
  if (selection.value) {
    if (
      selection.value.type === 'waypoint' &&
      !waypoints.value.some((w) => w.id === selection.value?.id)
    ) {
      selection.value = null
    } else if (
      selection.value.type === 'wall' &&
      !virtualWalls.value.some((w) => w.id === selection.value?.id)
    ) {
      selection.value = null
    }
  }
}

export function useEditorStore() {
  const canUndo = computed(() => {
    void historyVersion.value
    return history.canUndo
  })

  const canRedo = computed(() => {
    void historyVersion.value
    return history.canRedo
  })

  const selectedWaypoint = computed(() => {
    if (selection.value?.type !== 'waypoint') return null
    return waypoints.value.find((w) => w.id === selection.value?.id) ?? null
  })

  const selectedWall = computed(() => {
    if (selection.value?.type !== 'wall') return null
    return virtualWalls.value.find((w) => w.id === selection.value?.id) ?? null
  })

  function pushHistory(): void {
    history.push(getSnapshot())
    historyVersion.value++
  }

  function undo(): void {
    const prev = history.undo(getSnapshot())
    if (prev) {
      applySnapshot(prev)
      historyVersion.value++
    }
  }

  function redo(): void {
    const next = history.redo(getSnapshot())
    if (next) {
      applySnapshot(next)
      historyVersion.value++
    }
  }

  async function loadDefaultMap(): Promise<void> {
    loading.value = true
    error.value = null
    try {
      map.value = await loadMapFromUrls('/map.pgm', '/map.yaml')
      fitViewTrigger.value++
    } catch (err) {
      map.value = null
      error.value = err instanceof Error ? err.message : String(err)
    } finally {
      loading.value = false
    }
  }

  function requestFitView(): void {
    fitViewTrigger.value++
  }

  function setTool(nextTool: ToolMode): void {
    tool.value = nextTool
  }

  function addWaypoint(x: number, y: number, yaw: number): Waypoint {
    pushHistory()
    const wp: Waypoint = {
      id: `wp_${Date.now()}_${wpCounter}`,
      name: `任务点 ${wpCounter++}`,
      x: round(x, 3),
      y: round(y, 3),
      yaw: round(normalizeAngle(yaw), 4),
    }
    waypoints.value = [...waypoints.value, wp]
    selection.value = { type: 'waypoint', id: wp.id }
    return wp
  }

  function updateWaypoint(
    id: string,
    patch: Partial<Pick<Waypoint, 'name' | 'x' | 'y' | 'yaw'>>,
    recordHistory = true
  ): void {
    if (recordHistory) pushHistory()
    waypoints.value = waypoints.value.map((w) => {
      if (w.id !== id) return w
      return {
        ...w,
        ...(patch.name !== undefined ? { name: patch.name } : {}),
        ...(patch.x !== undefined ? { x: round(patch.x, 3) } : {}),
        ...(patch.y !== undefined ? { y: round(patch.y, 3) } : {}),
        ...(patch.yaw !== undefined ? { yaw: round(normalizeAngle(patch.yaw), 4) } : {}),
      }
    })
  }

  function deleteWaypoint(id: string): void {
    pushHistory()
    waypoints.value = waypoints.value.filter((w) => w.id !== id)
    if (selection.value?.type === 'waypoint' && selection.value.id === id) {
      selection.value = null
    }
  }

  function addVirtualWall(points: WorldPoint[]): VirtualWall {
    pushHistory()
    const wall: VirtualWall = {
      id: `wall_${Date.now()}_${wallCounter}`,
      name: `虚拟墙 ${wallCounter++}`,
      points: points.map((p) => ({ x: round(p.x, 3), y: round(p.y, 3) })),
    }
    virtualWalls.value = [...virtualWalls.value, wall]
    selection.value = { type: 'wall', id: wall.id }
    return wall
  }

  function updateVirtualWall(
    id: string,
    patch: Partial<Pick<VirtualWall, 'name' | 'points'>>,
    recordHistory = true
  ): void {
    if (recordHistory) pushHistory()
    virtualWalls.value = virtualWalls.value.map((w) => {
      if (w.id !== id) return w
      return {
        ...w,
        ...(patch.name !== undefined ? { name: patch.name } : {}),
        ...(patch.points !== undefined
          ? { points: patch.points.map((p) => ({ x: round(p.x, 3), y: round(p.y, 3) })) }
          : {}),
      }
    })
  }

  function deleteVirtualWall(id: string): void {
    pushHistory()
    virtualWalls.value = virtualWalls.value.filter((w) => w.id !== id)
    if (selection.value?.type === 'wall' && selection.value.id === id) {
      selection.value = null
    }
  }

  function deleteSelected(): void {
    if (!selection.value) return
    if (selection.value.type === 'waypoint') {
      deleteWaypoint(selection.value.id)
    } else if (selection.value.type === 'wall') {
      deleteVirtualWall(selection.value.id)
    }
  }

  function clearAllAnnotations(): void {
    if (waypoints.value.length === 0 && virtualWalls.value.length === 0) return
    pushHistory()
    waypoints.value = []
    virtualWalls.value = []
    selection.value = null
  }

  return {
    map,
    loading,
    error,
    tool,
    waypoints,
    virtualWalls,
    selection,
    selectedWaypoint,
    selectedWall,
    zoom,
    fitViewTrigger,
    showLabels,
    showGrid,
    canUndo,
    canRedo,
    loadDefaultMap,
    requestFitView,
    setTool,
    pushHistory,
    undo,
    redo,
    addWaypoint,
    updateWaypoint,
    deleteWaypoint,
    addVirtualWall,
    updateVirtualWall,
    deleteVirtualWall,
    deleteSelected,
    clearAllAnnotations,
  }
}
