import type { EditorSnapshot } from '~/types/map'

function cloneSnapshot(snapshot: EditorSnapshot): EditorSnapshot {
  return {
    waypoints: snapshot.waypoints.map((w) => ({ ...w })),
    virtualWalls: snapshot.virtualWalls.map((wall) => ({
      ...wall,
      points: wall.points.map((p) => ({ ...p })),
    })),
  }
}

export class HistoryStack {
  private past: EditorSnapshot[] = []
  private future: EditorSnapshot[] = []
  private readonly maxSize: number

  constructor(maxSize = 50) {
    this.maxSize = maxSize
  }

  get canUndo(): boolean {
    return this.past.length > 0
  }

  get canRedo(): boolean {
    return this.future.length > 0
  }

  push(current: EditorSnapshot): void {
    this.past.push(cloneSnapshot(current))
    if (this.past.length > this.maxSize) {
      this.past.shift()
    }
    this.future = []
  }

  undo(current: EditorSnapshot): EditorSnapshot | null {
    const prev = this.past.pop()
    if (!prev) return null
    this.future.push(cloneSnapshot(current))
    return cloneSnapshot(prev)
  }

  redo(current: EditorSnapshot): EditorSnapshot | null {
    const next = this.future.pop()
    if (!next) return null
    this.past.push(cloneSnapshot(current))
    return cloneSnapshot(next)
  }

  clear(): void {
    this.past = []
    this.future = []
  }
}
