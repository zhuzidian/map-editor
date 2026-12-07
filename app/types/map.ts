export interface MapYaml {
  image: string
  resolution: number
  origin: [number, number, number]
  negate: number
  occupied_thresh: number
  free_thresh: number
  mode?: string
}

export interface PgmImage {
  width: number
  height: number
  maxVal: number
  pixels: Uint8Array
}

export interface LoadedMap {
  pgm: PgmImage
  yaml: MapYaml
}

export interface WorldPoint {
  x: number
  y: number
}

export interface PixelPoint {
  px: number
  py: number
}

export interface Waypoint {
  id: string
  name: string
  /** World X in meters */
  x: number
  /** World Y in meters */
  y: number
  /** World orientation in radians, [-PI, PI] */
  yaw: number
}

export interface VirtualWall {
  id: string
  name: string
  /** Ordered polyline vertices in world coordinates (meters) */
  points: WorldPoint[]
}

export type ToolMode = 'pan' | 'select' | 'pose' | 'wall'

export type Selection =
  | { type: 'waypoint'; id: string }
  | { type: 'wall'; id: string }
  | null

export interface EditorSnapshot {
  waypoints: Waypoint[]
  virtualWalls: VirtualWall[]
}
