import yaml from 'js-yaml'
import type { MapYaml } from '~/types/map'

export function parseMapYaml(content: string): MapYaml {
  const parsed = yaml.load(content) as Record<string, unknown> | null
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('YAML 文件解析失败：内容为空或格式无效')
  }

  const resolution = Number(parsed.resolution)
  if (!Number.isFinite(resolution) || resolution <= 0) {
    throw new Error(`YAML 缺少有效的 resolution 字段: ${String(parsed.resolution)}`)
  }

  const rawOrigin = parsed.origin
  if (!Array.isArray(rawOrigin) || rawOrigin.length < 2) {
    throw new Error('YAML 缺少有效的 origin 字段（需要 [x, y, yaw] 数组）')
  }

  const ox = Number(rawOrigin[0])
  const oy = Number(rawOrigin[1])
  const oyaw = rawOrigin.length >= 3 ? Number(rawOrigin[2]) : 0
  if (!Number.isFinite(ox) || !Number.isFinite(oy) || !Number.isFinite(oyaw)) {
    throw new Error('YAML origin 坐标包含非数字值')
  }

  return {
    image: typeof parsed.image === 'string' ? parsed.image : 'map.pgm',
    resolution,
    origin: [ox, oy, oyaw],
    negate: Number.isFinite(Number(parsed.negate)) ? Number(parsed.negate) : 0,
    occupied_thresh: Number.isFinite(Number(parsed.occupied_thresh))
      ? Number(parsed.occupied_thresh)
      : 0.65,
    free_thresh: Number.isFinite(Number(parsed.free_thresh))
      ? Number(parsed.free_thresh)
      : 0.196,
    mode: typeof parsed.mode === 'string' ? parsed.mode : undefined,
  }
}
