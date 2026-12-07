import type { LoadedMap } from '~/types/map'
import { parsePgmP5 } from './pgm'
import { parseMapYaml } from './yaml'

/**
 * Load map.pgm (P5 binary) and map.yaml directly from public/ (served at /map.pgm and /map.yaml).
 */
export async function loadMapFromUrls(
  pgmUrl = '/map.pgm',
  yamlUrl = '/map.yaml'
): Promise<LoadedMap> {
  const [pgmRes, yamlRes] = await Promise.all([
    fetch(pgmUrl, { cache: 'no-store' }),
    fetch(yamlUrl, { cache: 'no-store' }),
  ])

  if (!pgmRes.ok) {
    throw new Error(`无法加载 ${pgmUrl} (HTTP ${pgmRes.status})，请确认文件已放入 public/ 目录`)
  }
  if (!yamlRes.ok) {
    throw new Error(`无法加载 ${yamlUrl} (HTTP ${yamlRes.status})，请确认文件已放入 public/ 目录`)
  }

  const [pgmBuffer, yamlText] = await Promise.all([
    pgmRes.arrayBuffer(),
    yamlRes.text(),
  ])

  const trimmedYaml = yamlText.trimStart().toLowerCase()
  if (trimmedYaml.startsWith('<!doctype') || trimmedYaml.startsWith('<html')) {
    throw new Error(`未找到 ${yamlUrl}，请将 map.yaml 放入项目的 public/ 目录`)
  }

  const headerProbe = new TextDecoder('ascii')
    .decode(pgmBuffer.slice(0, 16))
    .trimStart()
    .toLowerCase()
  if (headerProbe.startsWith('<!doctype') || headerProbe.startsWith('<html')) {
    throw new Error(`未找到 ${pgmUrl}，请将 map.pgm 放入项目的 public/ 目录`)
  }

  const pgm = parsePgmP5(pgmBuffer)
  const yaml = parseMapYaml(yamlText)

  return { pgm, yaml }
}
