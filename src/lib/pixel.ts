// 像素化处理引擎：降采样、调色板量化、抖动算法

import { MARD_COLORS } from './mard'

export type PaletteId = 'auto' | 'mard' | 'gameboy' | 'nes' | 'gray' | 'sepia' | 'vaporwave' | 'perler'

export interface BeadCount {
  color: RGB
  count: number
  percentage: number
}

export interface PixelResult {
  canvas: HTMLCanvasElement
  colorCounts: BeadCount[]
  gridW: number // 实际格数（宽）
  gridH: number // 实际格数（高）
  cell: number // 输出画布每格像素
  // 单一数据源：长度 gridW*gridH，每格是 palette 下标，-1 = 空（透明/无豆）。
  // 手动编辑、预览、计数、导出全部从 cells 派生，不再各自重算。
  cells: Int16Array
  palette: PaletteColor[] // 本次生成实际用的调色板（auto = medianCut 提取色）
}

export interface PixelOptions {
  pixelSize: number // 像素块大小
  colorCount: number // 自动模式下的颜色数 / 固定调色板时限制用色数
  palette: PaletteId
  dither: boolean // Floyd–Steinberg 抖动
  grid: boolean // 网格线
  maxColors: number // 0=不限制，>0 时只使用出现最多的 N 种颜色
  boardGrid: boolean // 拼豆底板 29×29 网格
  symbols: boolean // 像素块上叠加色号标注
  mirror: boolean // 水平镜像（熨烫前翻转，胶带法单面熔化后正面朝外）
  cleanup: boolean // 清理孤立单豆，并入周围主导色
  gridWidth?: number // 拼豆模式目标格宽；给了就精确按此格数（pixelSize 反推会差几格）
}

type RGB = [number, number, number]

export interface PaletteColor {
  name: string
  color: RGB
  code?: string // 拼豆等品牌的色号，如 P18、P80
}

export const PALETTES: Record<Exclude<PaletteId, 'auto'>, { name: string; colors: PaletteColor[] }> = {
  mard: {
    name: '拼豆 MARD',
    colors: MARD_COLORS,
  },
  gameboy: {
    name: 'Game Boy',
    colors: [
      { name: 'Darkest Green', color: [15, 56, 15] },
      { name: 'Dark Green', color: [48, 98, 48] },
      { name: 'Light Green', color: [139, 172, 15] },
      { name: 'Lightest Green', color: [155, 188, 15] },
    ],
  },
  nes: {
    name: '红白机 NES',
    colors: [
      { name: 'Black', color: [0, 0, 0] },
      { name: 'White', color: [252, 252, 252] },
      { name: 'Grey', color: [128, 128, 128] },
      { name: 'Red', color: [248, 56, 0] },
      { name: 'Orange', color: [252, 160, 68] },
      { name: 'Yellow', color: [248, 184, 0] },
      { name: 'Green', color: [0, 168, 0] },
      { name: 'Blue', color: [0, 120, 248] },
      { name: 'Indigo', color: [60, 60, 255] },
      { name: 'Purple', color: [188, 40, 188] },
      { name: 'Pink', color: [248, 120, 136] },
      { name: 'Cyan', color: [0, 232, 216] },
    ],
  },
  gray: {
    name: '黑白灰阶',
    colors: Array.from({ length: 8 }, (_, i) => {
      const v = Math.round((i / 7) * 255)
      return { name: `Gray ${i + 1}`, color: [v, v, v] as RGB }
    }),
  },
  sepia: {
    name: '复古棕褐',
    colors: [
      { name: 'Sepia 1', color: [46, 27, 13] },
      { name: 'Sepia 2', color: [96, 64, 32] },
      { name: 'Sepia 3', color: [150, 108, 60] },
      { name: 'Sepia 4', color: [200, 160, 104] },
      { name: 'Sepia 5', color: [232, 204, 160] },
      { name: 'Sepia 6', color: [250, 238, 210] },
    ],
  },
  vaporwave: {
    name: '蒸汽波',
    colors: [
      { name: 'Deep Purple', color: [13, 2, 33] },
      { name: 'Purple', color: [67, 17, 102] },
      { name: 'Magenta', color: [148, 22, 127] },
      { name: 'Pink', color: [255, 113, 206] },
      { name: 'Cyan', color: [1, 205, 254] },
      { name: 'Mint', color: [5, 255, 161] },
      { name: 'Lavender', color: [185, 103, 255] },
      { name: 'Yellow', color: [255, 251, 150] },
    ],
  },
  perler: {
    name: '拼豆 Perler',
    colors: [
      { code: 'P18', name: 'Black 黑色', color: [50, 50, 52] },
      { code: 'P01', name: 'White 白色', color: [234, 239, 238] },
      { code: 'P17', name: 'Grey 灰色', color: [144, 148, 151] },
      { code: 'P92', name: 'Dark Grey 深灰', color: [88, 92, 97] },
      { code: 'P181', name: 'Light Grey 浅灰', color: [179, 186, 184] },
      { code: 'P05', name: 'Red 红色', color: [176, 53, 60] },
      { code: 'P961', name: 'Cherry 深红', color: [157, 43, 58] },
      { code: 'P211', name: 'Tomato 番茄红', color: [209, 67, 55] },
      { code: 'P04', name: 'Orange 橙色', color: [235, 123, 49] },
      { code: 'P57', name: 'Cheddar 芝士黄', color: [251, 177, 70] },
      { code: 'P03', name: 'Yellow 黄色', color: [231, 206, 62] },
      { code: 'P56', name: 'Pastel Yellow 淡黄', color: [233, 226, 144] },
      { code: 'P02', name: 'Creme 奶油', color: [225, 226, 187] },
      { code: 'P80', name: 'Bright Green 亮绿', color: [77, 171, 100] },
      { code: 'P10', name: 'Dark Green 深绿', color: [0, 123, 78] },
      { code: 'P61', name: 'Kiwi Lime 青柠', color: [105, 184, 69] },
      { code: 'P219', name: 'Fern 草绿', color: [127, 151, 26] },
      { code: 'P08', name: 'Dark Blue 深蓝', color: [14, 80, 146] },
      { code: 'P09', name: 'Light Blue 浅蓝', color: [39, 140, 201] },
      { code: 'P52', name: 'Pastel Blue 淡蓝', color: [74, 156, 207] },
      { code: 'P62', name: 'Turquoise 青蓝', color: [0, 152, 197] },
      { code: 'P58', name: 'Toothpaste 牙膏绿', color: [150, 209, 212] },
      { code: 'P07', name: 'Purple 紫色', color: [104, 75, 134] },
      { code: 'P182', name: 'Lavender 淡紫', color: [175, 159, 206] },
      { code: 'P54', name: 'Pastel Lavender 浅紫', color: [147, 127, 191] },
      { code: 'P83', name: 'Pink 粉色', color: [212, 84, 150] },
      { code: 'P06', name: 'Bubblegum 泡泡糖', color: [216, 114, 154] },
      { code: 'P203', name: 'Flamingo 火烈鸟', color: [242, 175, 183] },
      { code: 'P38', name: 'Magenta 品红', color: [224, 66, 132] },
      { code: 'P12', name: 'Brown 棕色', color: [103, 76, 68] },
      { code: 'P21', name: 'Light Brown 浅棕', color: [147, 104, 72] },
      { code: 'P35', name: 'Tan 褐色', color: [197, 172, 144] },
      { code: 'P33', name: 'Peach 肤色', color: [233, 191, 185] },
      { code: 'P208', name: 'Toasted Marshmallow 米白', color: [222, 218, 206] },
    ],
  },
}

const paletteRgbCache = new Map<Exclude<PaletteId, 'auto'>, RGB[]>()
function paletteRgbs(id: Exclude<PaletteId, 'auto'>): RGB[] {
  let v = paletteRgbCache.get(id)
  if (!v) { v = PALETTES[id].colors.map((c) => c.color); paletteRgbCache.set(id, v) }
  return v
}

function colorDist(a: RGB, r: number, g: number, b: number): number {
  // 加权欧氏距离，更接近人眼感知
  const dr = a[0] - r
  const dg = a[1] - g
  const db = a[2] - b
  return dr * dr * 0.299 + dg * dg * 0.587 + db * db * 0.114
}

const nearestCache = new WeakMap<RGB[], Map<number, RGB>>()

function nearestColor(palette: RGB[], r: number, g: number, b: number): RGB {
  let cache = nearestCache.get(palette)
  if (!cache) {
    cache = new Map()
    nearestCache.set(palette, cache)
  }
  const key = (r << 16) | (g << 8) | b
  const hit = cache.get(key)
  if (hit) return hit
  let best = palette[0]
  let bestD = Infinity
  for (const c of palette) {
    const d = colorDist(c, r, g, b)
    if (d < bestD) {
      bestD = d
      best = c
    }
  }
  cache.set(key, best)
  return best
}

/** 估算图片的合理颜色数（用于自动模式的智能默认值），返回 2–32 之间 */
export function estimateColorCount(source: HTMLImageElement | HTMLCanvasElement): number {
  const sw = source instanceof HTMLImageElement ? source.naturalWidth : source.width
  const sh = source instanceof HTMLImageElement ? source.naturalHeight : source.height
  // 缩小到小尺寸再统计
  const c = document.createElement('canvas')
  const scale = Math.min(1, 64 / Math.max(sw, sh))
  c.width = Math.max(1, Math.round(sw * scale))
  c.height = Math.max(1, Math.round(sh * scale))
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(source, 0, 0, c.width, c.height)
  const data = ctx.getImageData(0, 0, c.width, c.height).data
  const colors = new Set<number>()
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue
    // 量化到 4 bit/通道，减少噪声
    const r = (data[i] >> 4) & 0xf
    const g = (data[i + 1] >> 4) & 0xf
    const b = (data[i + 2] >> 4) & 0xf
    colors.add((r << 8) | (g << 4) | b)
  }
  // 直接映射到合理范围：颜色越少给越细，越多给越粗，上限 32
  const n = colors.size
  if (n <= 2) return 2
  if (n <= 4) return n
  if (n <= 8) return 8
  if (n <= 12) return 12
  if (n <= 16) return 16
  if (n <= 24) return 24
  return 32
}

/** 中位切分法颜色量化：从图像中提取 n 个代表色 */
export function medianCut(data: Uint8ClampedArray, n: number): RGB[] {
  const pixels: RGB[] = []
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue
    pixels.push([data[i], data[i + 1], data[i + 2]])
  }
  if (pixels.length === 0) return [[0, 0, 0]]

  let boxes: RGB[][] = [pixels]
  while (boxes.length < n) {
    // 找最大箱体，沿最长通道切分
    let idx = -1
    let maxRange = -1
    for (let i = 0; i < boxes.length; i++) {
      const box = boxes[i]
      if (box.length < 2) continue
      let minR = 255, maxR = 0, minG = 255, maxG = 0, minB = 255, maxB = 0
      for (const p of box) {
        if (p[0] < minR) minR = p[0]
        if (p[0] > maxR) maxR = p[0]
        if (p[1] < minG) minG = p[1]
        if (p[1] > maxG) maxG = p[1]
        if (p[2] < minB) minB = p[2]
        if (p[2] > maxB) maxB = p[2]
      }
      const range = Math.max(maxR - minR, maxG - minG, maxB - minB)
      if (range > maxRange) {
        maxRange = range
        idx = i
      }
    }
    if (idx === -1) break

    const box = boxes[idx]
    let minR = 255, maxR = 0, minG = 255, maxG = 0, minB = 255, maxB = 0
    for (const p of box) {
      if (p[0] < minR) minR = p[0]
      if (p[0] > maxR) maxR = p[0]
      if (p[1] < minG) minG = p[1]
      if (p[1] > maxG) maxG = p[1]
      if (p[2] < minB) minB = p[2]
      if (p[2] > maxB) maxB = p[2]
    }
    const ranges = [maxR - minR, maxG - minG, maxB - minB]
    const channel = ranges.indexOf(Math.max(...ranges)) as 0 | 1 | 2
    box.sort((a, b) => a[channel] - b[channel])
    const mid = box.length >> 1
    boxes = [...boxes.slice(0, idx), box.slice(0, mid), box.slice(mid), ...boxes.slice(idx + 1)]
  }

  return boxes
    .filter((b) => b.length > 0)
    .map((box) => {
      let r = 0, g = 0, b = 0
      for (const p of box) {
        r += p[0]
        g += p[1]
        b += p[2]
      }
      const len = box.length
      return [Math.round(r / len), Math.round(g / len), Math.round(b / len)] as RGB
    })
}

/** 将图像映射到调色板，可选 Floyd–Steinberg 抖动 */
export function applyPalette(img: ImageData, palette: RGB[], dither: boolean): void {
  const { data, width, height } = img
  if (!dither) {
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 128) continue
      const c = nearestColor(palette, data[i], data[i + 1], data[i + 2])
      data[i] = c[0]
      data[i + 1] = c[1]
      data[i + 2] = c[2]
    }
    return
  }
  // Floyd–Steinberg 误差扩散
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      if (data[i + 3] < 128) continue
      const oldR = data[i], oldG = data[i + 1], oldB = data[i + 2]
      const c = nearestColor(palette, oldR, oldG, oldB)
      data[i] = c[0]
      data[i + 1] = c[1]
      data[i + 2] = c[2]
      const er = oldR - c[0], eg = oldG - c[1], eb = oldB - c[2]
      const spread = (dx: number, dy: number, f: number) => {
        const nx = x + dx, ny = y + dy
        if (nx < 0 || nx >= width || ny >= height) return
        const j = (ny * width + nx) * 4
        data[j] = Math.max(0, Math.min(255, data[j] + er * f))
        data[j + 1] = Math.max(0, Math.min(255, data[j + 1] + eg * f))
        data[j + 2] = Math.max(0, Math.min(255, data[j + 2] + eb * f))
      }
      spread(1, 0, 7 / 16)
      spread(-1, 1, 3 / 16)
      spread(0, 1, 5 / 16)
      spread(1, 1, 1 / 16)
    }
  }
}

/**
 * 像素化主流程：
 * 1. 把原图缩小到 宽/pixelSize × 高/pixelSize（平滑降采样取平均色）
 * 2. 对小图做调色板量化（+ 可选抖动）
 * 3. 用最近邻放大回原尺寸，得到锐利像素块
 * 4. 可选叠加网格线
 */
export function pixelate(source: HTMLImageElement | HTMLCanvasElement, opts: PixelOptions): PixelResult {
  const sw = source instanceof HTMLImageElement ? source.naturalWidth : source.width
  const sh = source instanceof HTMLImageElement ? source.naturalHeight : source.height
  // 大图保护：像素网格上限 1024，超大图自动加大像素块，避免量化卡死浏览器
  const ps = Math.max(opts.pixelSize, Math.ceil(Math.max(sw, sh) / 1024))
  let pw = Math.max(1, Math.round(sw / ps))
  let ph = Math.max(1, Math.round(sh / ps))
  if (opts.gridWidth && sw > 0 && sh > 0) {
    pw = Math.max(1, Math.min(1024, Math.round(opts.gridWidth)))
    ph = Math.max(1, Math.round((pw * sh) / sw))
    if (ph > 1024) { ph = 1024; pw = Math.max(1, Math.round((ph * sw) / sh)) }
  }

  // 1. 降采样：拼豆调色板用主导色（防黑边），其余用平滑平均
  const small = document.createElement('canvas')
  small.width = pw
  small.height = ph
  const sctx = small.getContext('2d')!
  let img: ImageData
  if (opts.palette === 'mard' || opts.palette === 'perler') {
    img = dominantDownsample(source, pw, ph)
    sctx.putImageData(img, 0, 0)
  } else {
    sctx.imageSmoothingEnabled = true
    sctx.imageSmoothingQuality = 'high'
    sctx.drawImage(source, 0, 0, pw, ph)
    img = sctx.getImageData(0, 0, pw, ph)
  }

  // 2. 量化
  const paletteColors: PaletteColor[] =
    opts.palette === 'auto'
      ? medianCut(img.data, opts.colorCount).map((color, i) => ({ name: `自动色 ${i + 1}`, color }))
      : PALETTES[opts.palette].colors
  // 固定调色板复用缓存的 RGB 数组，让 nearestColor 的 WeakMap 缓存跨次命中
  const palette: RGB[] =
    opts.palette === 'auto' ? paletteColors.map((c) => c.color) : paletteRgbs(opts.palette)
  applyPalette(img, palette, opts.dither)

  // 颜色限制：只保留出现最多的 N 种颜色（remap 后颜色仍在 palette 内）
  if (opts.maxColors > 0 && opts.maxColors < palette.length) {
    const topColors = countColors(img.data)
      .slice(0, opts.maxColors)
      .map(c => c.color)
    remapToColors(img, topColors)
  }

  // 2.5 清理孤立豆：在小图（格子级）上做，之后提取 cells 作为单一数据源。
  // 镜像不在这里翻转小图：Home 传 mirror:false，镜像改成渲染期对 cells 的
  // flipCells 变换，编辑存在未镜像坐标里，开关镜像不丢编辑；
  // 色号标注在渲染时绘制，文字不会被镜像，与旧行为等价。
  // （pixelate 自身仍支持 mirror:true：返回的 cells/canvas/counts 一并镜像。）
  if (opts.cleanup) cleanupStrayBeads(img)

  const extracted = extractCells(img, paletteColors)
  const cells = opts.mirror ? flipCells(extracted, pw, ph) : extracted

  // 3. 渲染。开色号标注时把格子放大到至少 24px，
  // 否则 P181 这类色号塞不进小格子，标注等于没标。
  const cell = opts.symbols ? Math.max(ps, 24) : ps
  const canvas = renderCells(cells, pw, ph, paletteColors, {
    cell,
    grid: opts.grid,
    boardGrid: opts.boardGrid,
    symbols: opts.symbols,
    beadPalette: opts.palette === 'perler' || opts.palette === 'mard',
  })

  return { canvas, colorCounts: countCells(cells, paletteColors), gridW: pw, gridH: ph, cell, cells, palette: paletteColors }
}

/** 量化后的小图 → cells：按 RGB 查 palette 下标，alpha<128 为 -1（空） */
function extractCells(img: ImageData, palette: PaletteColor[]): Int16Array {
  const indexByKey = new Map<number, number>()
  palette.forEach((c, i) => {
    const key = (c.color[0] << 16) | (c.color[1] << 8) | c.color[2]
    if (!indexByKey.has(key)) indexByKey.set(key, i)
  })
  const { data, width, height } = img
  const cells = new Int16Array(width * height)
  for (let p = 0; p < width * height; p++) {
    const i = p * 4
    if (data[i + 3] < 128) {
      cells[p] = -1
      continue
    }
    const key = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2]
    const idx = indexByKey.get(key)
    // 量化/remap/cleanup 后的颜色必在 palette 内；查不到时兜底取最近色，
    // 保证 cells 永远是合法下标，不把 -1 误当空豆丢掉。
    cells[p] = idx ?? palette.indexOf(
      palette.reduce((best, c) =>
        colorDist(c.color, data[i], data[i + 1], data[i + 2]) <
        colorDist(best.color, data[i], data[i + 1], data[i + 2]) ? c : best),
    )
  }
  return cells
}

export interface RenderCellsOptions {
  cell: number // 每格像素
  grid: boolean // 网格线
  boardGrid: boolean // 拼豆底板网格（仅 beadPalette 时画）
  symbols: boolean // 每格叠加色号标注
  beadPalette: boolean // 是否拼豆调色板（决定底板线）
  boardSize?: number // 一块底板的格数：5mm 豆 29，2.6mm mini 豆 52
}

/**
 * cells → 画布：放大 + 网格 + 底板 + 色号标注。
 * 预览、图片下载、完整图纸、PDF 全部走这里，所见与所导出必然一致。
 */
export function renderCells(
  cells: Int16Array,
  gridW: number,
  gridH: number,
  palette: PaletteColor[],
  opts: RenderCellsOptions,
): HTMLCanvasElement {
  const { cell } = opts
  const small = document.createElement('canvas')
  small.width = gridW
  small.height = gridH
  const sctx = small.getContext('2d')!
  const img = sctx.createImageData(gridW, gridH)
  for (let p = 0; p < gridW * gridH; p++) {
    const idx = cells[p]
    if (!(idx >= 0 && idx < palette.length)) continue // 空格/越界保持透明
    const c = palette[idx].color
    const i = p * 4
    img.data[i] = c[0]
    img.data[i + 1] = c[1]
    img.data[i + 2] = c[2]
    img.data[i + 3] = 255
  }
  sctx.putImageData(img, 0, 0)

  const out = document.createElement('canvas')
  out.width = gridW * cell
  out.height = gridH * cell
  const octx = out.getContext('2d')!
  octx.imageSmoothingEnabled = false
  octx.drawImage(small, 0, 0, out.width, out.height)

  // 网格线
  if (opts.grid && cell >= 6) {
    octx.strokeStyle = 'rgba(0,0,0,0.18)'
    octx.lineWidth = 1
    octx.beginPath()
    for (let x = 0; x <= gridW; x++) {
      octx.moveTo(x * cell + 0.5, 0)
      octx.lineTo(x * cell + 0.5, out.height)
    }
    for (let y = 0; y <= gridH; y++) {
      octx.moveTo(0, y * cell + 0.5)
      octx.lineTo(out.width, y * cell + 0.5)
    }
    octx.stroke()
  }

  // 拼豆底板网格（5mm 豆 29×29，2.6mm mini 豆 52×52）
  if (opts.boardGrid && opts.beadPalette) {
    const boardSize = (opts.boardSize ?? 29) * cell
    // 底板边界
    octx.strokeStyle = 'rgba(255,140,0,0.5)'
    octx.lineWidth = 2
    for (let bx = 0; bx <= out.width; bx += boardSize) {
      octx.beginPath()
      octx.moveTo(bx + 0.5, 0)
      octx.lineTo(bx + 0.5, out.height)
      octx.stroke()
    }
    for (let by = 0; by <= out.height; by += boardSize) {
      octx.beginPath()
      octx.moveTo(0, by + 0.5)
      octx.lineTo(out.width, by + 0.5)
      octx.stroke()
    }
    // 底板数量标注
    const bxCount = Math.ceil(out.width / boardSize)
    const byCount = Math.ceil(out.height / boardSize)
    octx.font = `${Math.max(10, cell * 0.8)}px monospace`
    octx.fillStyle = 'rgba(255,140,0,0.8)'
    octx.textAlign = 'center'
    for (let bx = 0; bx < bxCount; bx++) {
      for (let by = 0; by < byCount; by++) {
        octx.fillText(
          `${bx + 1},${by + 1}`,
          bx * boardSize + boardSize / 2,
          by * boardSize + boardSize / 2 + Math.max(4, cell * 0.3)
        )
      }
    }
  }

  // 色号标注：拼豆调色板显示真色号（如 P18），其他调色板显示序号
  if (opts.symbols) {
    octx.textAlign = 'center'
    octx.textBaseline = 'middle'
    for (let py = 0; py < gridH; py++) {
      for (let px = 0; px < gridW; px++) {
        const idx = cells[py * gridW + px]
        if (!(idx >= 0 && idx < palette.length)) continue
        const c = palette[idx].color
        const label = palette[idx].code ?? String(idx + 1)
        // 字号按标签长度自适应，保证塞进格子
        const fontSize = Math.min(cell * 0.55, (cell * 0.92) / (label.length * 0.62))
        octx.font = `bold ${Math.max(6, fontSize)}px monospace`
        const lum = c[0] * 0.299 + c[1] * 0.587 + c[2] * 0.114
        octx.fillStyle = lum > 128 ? 'rgba(0,0,0,0.75)' : 'rgba(255,255,255,0.85)'
        octx.fillText(label, px * cell + cell / 2, py * cell + cell / 2)
      }
    }
  }

  return out
}

/** 统计 cells 里每种颜色的颗数（空位不计），按颗数降序；同 RGB 的下标合并 */
export function countCells(cells: Int16Array, palette: PaletteColor[]): BeadCount[] {
  const map = new Map<string, { color: RGB; count: number }>()
  let total = 0
  for (let p = 0; p < cells.length; p++) {
    const idx = cells[p]
    if (!(idx >= 0 && idx < palette.length)) continue
    const c = palette[idx].color
    const key = `${c[0]},${c[1]},${c[2]}`
    const e = map.get(key)
    if (e) e.count++
    else map.set(key, { color: c, count: 1 })
    total++
  }
  if (total === 0) return []
  return [...map.values()]
    .map(({ color, count }) => ({
      color,
      count,
      percentage: Math.round((count / total) * 1000) / 10,
    }))
    .sort((a, b) => b.count - a.count)
}

/** 水平镜像 cells，返回新数组（不改原数组）：渲染期变换，编辑坐标不受影响 */
export function flipCells(cells: Int16Array, gridW: number, gridH: number): Int16Array {
  const out = new Int16Array(cells.length)
  for (let y = 0; y < gridH; y++) {
    for (let x = 0; x < gridW; x++) {
      out[y * gridW + (gridW - 1 - x)] = cells[y * gridW + x]
    }
  }
  return out
}

/**
 * 填充：把 (x,y) 所在同色连通区域（含空区域）改成 value。
 * 返回新数组；目标格已是 value 或坐标越界时返回 null（表示无变化，
 * 调用方据此不记撤销历史）。不改原数组。
 */
export function floodFillCells(
  cells: Int16Array,
  gridW: number,
  gridH: number,
  x: number,
  y: number,
  value: number,
): Int16Array | null {
  if (x < 0 || x >= gridW || y < 0 || y >= gridH) return null
  const target = cells[y * gridW + x]
  if (target === value) return null
  const out = new Int16Array(cells)
  const stack = [y * gridW + x]
  out[y * gridW + x] = value
  while (stack.length) {
    const p = stack.pop()!
    const px = p % gridW
    const py = (p / gridW) | 0
    const neighbors: [number, number][] = [[px + 1, py], [px - 1, py], [px, py + 1], [px, py - 1]]
    for (const [nx, ny] of neighbors) {
      if (nx < 0 || nx >= gridW || ny < 0 || ny >= gridH) continue
      const np = ny * gridW + nx
      if (out[np] !== target) continue
      out[np] = value
      stack.push(np)
    }
  }
  return out
}

/** 水平镜像翻转（原地）：熨烫前镜像，胶带法单面熔化后光面朝外、图案方向正确 */
export function flipHorizontal(img: ImageData): void {
  const { data, width, height } = img
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width >> 1; x++) {
      const a = (y * width + x) * 4
      const b = (y * width + (width - 1 - x)) * 4
      for (let k = 0; k < 4; k++) {
        const t = data[a + k]
        data[a + k] = data[b + k]
        data[b + k] = t
      }
    }
  }
}

/**
 * 清理孤立单豆：四邻（上下左右）全是异色的单颗豆并入周围主导色。
 * 这类豆多是量化噪声，留着要多买一包豆、拼出来还显脏。
 * 保护规则：与周围主导色亮度差 > 70 的不清理——深色描边/嘴巴/眼线
 * 和亮色眼高光都是有意细节（与主导色降采样的细线条保护同一阈值）。
 * 基于快照单趟判定，避免连锁吞掉相邻细节。
 */
export function cleanupStrayBeads(img: ImageData): void {
  const { data, width, height } = img
  const src = new Uint8ClampedArray(data)
  const lum = (i: number) => src[i] * 0.299 + src[i + 1] * 0.587 + src[i + 2] * 0.114
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      if (src[i + 3] < 128) continue
      const neighbors: number[] = []
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = x + dx
        const ny = y + dy
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue
        const j = (ny * width + nx) * 4
        if (src[j + 3] < 128) continue
        neighbors.push(j)
      }
      // 边缘/透明邻居太多时不判定，避免啃掉轮廓上的豆
      if (neighbors.length < 3) continue
      const same = neighbors.some(
        (j) => src[j] === src[i] && src[j + 1] === src[i + 1] && src[j + 2] === src[i + 2],
      )
      if (same) continue
      // 周围主导色（出现最多的邻居颜色）
      const tally = new Map<string, { n: number; j: number }>()
      for (const j of neighbors) {
        const key = `${src[j]},${src[j + 1]},${src[j + 2]}`
        const e = tally.get(key)
        if (e) e.n++
        else tally.set(key, { n: 1, j })
      }
      let dom: { n: number; j: number } | null = null
      for (const e of tally.values()) if (!dom || e.n > dom.n) dom = e
      if (!dom) continue
      if (Math.abs(lum(i) - lum(dom.j)) > 70) continue
      data[i] = src[dom.j]
      data[i + 1] = src[dom.j + 1]
      data[i + 2] = src[dom.j + 2]
    }
  }
}

/** 将图像重新映射到指定的颜色列表 */
function remapToColors(img: ImageData, colors: RGB[]): void {
  const { data } = img
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue
    const c = nearestColor(colors, data[i], data[i + 1], data[i + 2])
    data[i] = c[0]
    data[i + 1] = c[1]
    data[i + 2] = c[2]
  }
}

/** 为调色板的每个颜色找最近替代色 */
export function getSubstitutions(palette: RGB[]): Map<string, RGB> {
  const map = new Map<string, RGB>()
  for (const c of palette) {
    let best: RGB | null = null
    let bestD = Infinity
    for (const other of palette) {
      if (other === c) continue
      const d = colorDist(c, other[0], other[1], other[2])
      if (d < bestD) { bestD = d; best = other }
    }
    if (best) map.set(`${c[0]},${c[1]},${c[2]}`, best)
  }
  return map
}

/** 统计每种颜色在像素图中的数量 */
function countColors(data: Uint8ClampedArray): BeadCount[] {
  const map = new Map<string, number>()
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue
    const key = `${data[i]},${data[i + 1]},${data[i + 2]}`
    map.set(key, (map.get(key) ?? 0) + 1)
  }
  const total = [...map.values()].reduce((a, b) => a + b, 0)
  return [...map.entries()]
    .map(([key, count]) => {
      const [r, g, b] = key.split(',').map(Number)
      return { color: [r, g, b] as RGB, count, percentage: Math.round((count / total) * 1000) / 10 }
    })
    .sort((a, b) => b.count - a.count)
}

/** 生成一张内置示例图（黄昏山谷），让用户不上传也能立即体验 */
export function createSampleImage(): HTMLCanvasElement {
  const w = 800
  const h = 600
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!

  // 天空渐变
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.75)
  sky.addColorStop(0, '#2b1055')
  sky.addColorStop(0.45, '#7597de')
  sky.addColorStop(0.75, '#ff9a76')
  sky.addColorStop(1, '#ffd0a0')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, w, h * 0.75)

  // 太阳 + 光晕
  const sun = ctx.createRadialGradient(w * 0.68, h * 0.52, 10, w * 0.68, h * 0.52, 160)
  sun.addColorStop(0, '#fff7d6')
  sun.addColorStop(0.25, '#ffd76e')
  sun.addColorStop(1, 'rgba(255,180,80,0)')
  ctx.fillStyle = sun
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = '#ffdf8e'
  ctx.beginPath()
  ctx.arc(w * 0.68, h * 0.52, 52, 0, Math.PI * 2)
  ctx.fill()

  // 云朵
  ctx.fillStyle = 'rgba(255,235,220,0.85)'
  const cloud = (cx: number, cy: number, s: number) => {
    ctx.beginPath()
    ctx.ellipse(cx, cy, 60 * s, 18 * s, 0, 0, Math.PI * 2)
    ctx.ellipse(cx + 40 * s, cy + 6 * s, 45 * s, 14 * s, 0, 0, Math.PI * 2)
    ctx.ellipse(cx - 45 * s, cy + 8 * s, 40 * s, 13 * s, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  cloud(w * 0.2, h * 0.2, 1)
  cloud(w * 0.5, h * 0.33, 0.7)
  cloud(w * 0.85, h * 0.14, 0.55)

  // 远山
  ctx.fillStyle = '#6b5b95'
  ctx.beginPath()
  ctx.moveTo(0, h * 0.75)
  ctx.lineTo(w * 0.15, h * 0.5)
  ctx.lineTo(w * 0.32, h * 0.7)
  ctx.lineTo(w * 0.5, h * 0.46)
  ctx.lineTo(w * 0.7, h * 0.72)
  ctx.lineTo(w * 0.88, h * 0.55)
  ctx.lineTo(w, h * 0.75)
  ctx.lineTo(w, h)
  ctx.lineTo(0, h)
  ctx.closePath()
  ctx.fill()

  // 近山
  ctx.fillStyle = '#3d3b6e'
  ctx.beginPath()
  ctx.moveTo(0, h * 0.78)
  ctx.lineTo(w * 0.25, h * 0.6)
  ctx.lineTo(w * 0.45, h * 0.8)
  ctx.lineTo(w * 0.65, h * 0.62)
  ctx.lineTo(w * 0.85, h * 0.82)
  ctx.lineTo(w, h * 0.72)
  ctx.lineTo(w, h)
  ctx.lineTo(0, h)
  ctx.closePath()
  ctx.fill()

  // 地面与水面
  ctx.fillStyle = '#1f2b52'
  ctx.fillRect(0, h * 0.82, w, h * 0.18)
  ctx.fillStyle = 'rgba(255,190,120,0.5)'
  for (let i = 0; i < 14; i++) {
    const y = h * 0.84 + i * 6
    const half = 30 + (14 - i) * 7
    ctx.fillRect(w * 0.68 - half, y, half * 2, 3)
  }

  // 飞鸟
  ctx.strokeStyle = '#2a1a44'
  ctx.lineWidth = 3
  const bird = (bx: number, by: number, s: number) => {
    ctx.beginPath()
    ctx.arc(bx - 8 * s, by, 8 * s, Math.PI * 1.15, Math.PI * 1.9)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(bx + 8 * s, by, 8 * s, Math.PI * 1.1, Math.PI * 1.85)
    ctx.stroke()
  }
  bird(w * 0.3, h * 0.28, 1)
  bird(w * 0.38, h * 0.22, 0.7)
  bird(w * 0.56, h * 0.18, 0.85)

  return c
}

/** 主导色降采样：每格取出现最多的量化色，而不是平均色，避免边缘混出黑边/灰边 */
export function dominantDownsample(
  source: HTMLImageElement | HTMLCanvasElement,
  pw: number,
  ph: number,
): ImageData {
  const sw = source instanceof HTMLImageElement ? source.naturalWidth : source.width
  const sh = source instanceof HTMLImageElement ? source.naturalHeight : source.height
  const cap = 1600
  const scale = Math.min(1, cap / Math.max(sw, sh))
  const w = Math.max(pw, Math.round(sw * scale))
  const h = Math.max(ph, Math.round(sh * scale))
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(source, 0, 0, w, h)
  const data = ctx.getImageData(0, 0, w, h).data
  const out = new ImageData(pw, ph)
  for (let gy = 0; gy < ph; gy++) {
    for (let gx = 0; gx < pw; gx++) {
      const x0 = Math.floor((gx * w) / pw)
      const x1 = Math.max(x0 + 1, Math.floor(((gx + 1) * w) / pw))
      const y0 = Math.floor((gy * h) / ph)
      const y1 = Math.max(y0 + 1, Math.floor(((gy + 1) * h) / ph))
      const hist = new Map<number, { n: number; r: number; g: number; b: number }>()
      let transparent = 0
      let total = 0
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = (y * w + x) * 4
          total++
          if (data[i + 3] < 128) {
            transparent++
            continue
          }
          const key = ((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4)
          const e = hist.get(key)
          if (e) {
            e.n++
            e.r += data[i]
            e.g += data[i + 1]
            e.b += data[i + 2]
          } else {
            hist.set(key, { n: 1, r: data[i], g: data[i + 1], b: data[i + 2] })
          }
        }
      }
      const oi = (gy * pw + gx) * 4
      if (transparent > total / 2 || hist.size === 0) {
        out.data[oi + 3] = 0
        continue
      }
      let best: { n: number; r: number; g: number; b: number } | null = null
      for (const e of hist.values()) if (!best || e.n > best.n) best = e
      // 细线条保护：嘴巴、眼线这类深色细线在格子里占少数，主导色会把它们投票投没。
      // 若格内有相当比例的深色像素且与主导色亮度差明显，优先保留深色。
      const lum = (e: { r: number; g: number; b: number; n: number }) =>
        (e.r / e.n) * 0.299 + (e.g / e.n) * 0.587 + (e.b / e.n) * 0.114
      let darkest: { n: number; r: number; g: number; b: number } | null = null
      for (const e of hist.values()) {
        if (e.n / total < 0.12) continue
        if (!darkest || lum(e) < lum(darkest)) darkest = e
      }
      if (darkest && best && lum(best) - lum(darkest) > 70) best = darkest
      out.data[oi] = Math.round(best!.r / best!.n)
      out.data[oi + 1] = Math.round(best!.g / best!.n)
      out.data[oi + 2] = Math.round(best!.b / best!.n)
      out.data[oi + 3] = 255
    }
  }
  return out
}

/** 去背景：从四边洪水填充，把与边缘连通的近似纯色背景变透明 */
export function removeBackground(
  source: HTMLImageElement | HTMLCanvasElement,
  tolerance = 32,
): HTMLCanvasElement {
  const sw = source instanceof HTMLImageElement ? source.naturalWidth : source.width
  const sh = source instanceof HTMLImageElement ? source.naturalHeight : source.height
  const cap = 1600
  const scale = Math.min(1, cap / Math.max(sw, sh))
  const w = Math.max(1, Math.round(sw * scale))
  const h = Math.max(1, Math.round(sh * scale))
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(source, 0, 0, w, h)
  const img = ctx.getImageData(0, 0, w, h)
  const d = img.data
  // 背景参考色 = 四边像素的逐通道中位数。旧版用四角平均，主体贴角时
  // 参考色被主体污染、整片误删；中位数对贴边主体稳健，纯色背景下与平均等价。
  const border: number[] = []
  for (let x = 0; x < w; x++) { border.push(x, (h - 1) * w + x) }
  for (let y = 0; y < h; y++) { border.push(y * w, y * w + w - 1) }
  const bg = [0, 1, 2].map((k) => {
    const vals = border.map((p) => d[p * 4 + k]).sort((a, b) => a - b)
    return vals[vals.length >> 1]
  })
  const seen = new Uint8Array(w * h)
  const stack: number[] = []
  const push = (x: number, y: number) => {
    if (x < 0 || x >= w || y < 0 || y >= h) return
    const p = y * w + x
    if (seen[p]) return
    const i = p * 4
    const dist =
      Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2])
    if (dist > tolerance * 3) return
    seen[p] = 1
    stack.push(p)
  }
  for (let x = 0; x < w; x++) {
    push(x, 0)
    push(x, h - 1)
  }
  for (let y = 0; y < h; y++) {
    push(0, y)
    push(w - 1, y)
  }
  while (stack.length) {
    const p = stack.pop()!
    d[p * 4 + 3] = 0
    const x = p % w
    const y = (p / w) | 0
    push(x + 1, y)
    push(x - 1, y)
    push(x, y + 1)
    push(x, y - 1)
  }
  ctx.putImageData(img, 0, 0)
  return c
}

export interface ImageAdjustments {
  brightness: number // -100..100，0 = 不变
  contrast: number // -100..100，0 = 不变
  saturation: number // -100..100，0 = 不变，-100 = 灰度
}

export const NO_ADJUST: ImageAdjustments = { brightness: 0, contrast: 0, saturation: 0 }

/**
 * 源图调色：亮度/对比度/饱和度，作用于像素化之前。
 * 竞品（拼豆Pro、爱老婆拼豆坊等）都是生成前实时滑杆：照片偏暗/偏灰时
 * 先把源图拉回正常范围，量化匹配到的色号才准。全 0 时原样返回不复制。
 * 透明像素不动，去背景后的 alpha 不受影响。
 */
export function adjustImage(
  source: HTMLImageElement | HTMLCanvasElement,
  adj: ImageAdjustments,
): HTMLImageElement | HTMLCanvasElement {
  if (adj.brightness === 0 && adj.contrast === 0 && adj.saturation === 0) return source
  const sw = source instanceof HTMLImageElement ? source.naturalWidth : source.width
  const sh = source instanceof HTMLImageElement ? source.naturalHeight : source.height
  // 与 dominantDownsample 同上限：再大的源图像素化时也会被压到 1600，
  // 调色没必要在原图全尺寸上逐像素跑，拖滑杆才跟手。
  const cap = 1600
  const scale = Math.min(1, cap / Math.max(sw, sh))
  const w = Math.max(1, Math.round(sw * scale))
  const h = Math.max(1, Math.round(sh * scale))
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(source, 0, 0, w, h)
  const img = ctx.getImageData(0, 0, w, h)
  const d = img.data
  const bAdd = adj.brightness * 1.28 // ±100 → ±128 灰阶
  const cMul = 1 + adj.contrast / 100 // -100 → 0（全灰），+100 → 2 倍
  const sMul = 1 + adj.saturation / 100 // -100 → 0（灰度），+100 → 2 倍
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 128) continue
    let r = d[i], g = d[i + 1], b = d[i + 2]
    if (sMul !== 1) {
      const gray = r * 0.299 + g * 0.587 + b * 0.114
      r = gray + (r - gray) * sMul
      g = gray + (g - gray) * sMul
      b = gray + (b - gray) * sMul
    }
    d[i] = (r - 128) * cMul + 128 + bAdd
    d[i + 1] = (g - 128) * cMul + 128 + bAdd
    d[i + 2] = (b - 128) * cMul + 128 + bAdd
  }
  ctx.putImageData(img, 0, 0)
  return c
}

/** 中心裁剪到指定宽高比（ratio = 宽/高，0 表示不裁） */
export function cropToRatio(
  source: HTMLImageElement | HTMLCanvasElement,
  ratio: number,
): HTMLCanvasElement {
  const sw = source instanceof HTMLImageElement ? source.naturalWidth : source.width
  const sh = source instanceof HTMLImageElement ? source.naturalHeight : source.height
  let cw = sw
  let ch = sh
  if (sw / sh > ratio) cw = Math.round(sh * ratio)
  else ch = Math.round(sw / ratio)
  const c = document.createElement('canvas')
  c.width = cw
  c.height = ch
  const ctx = c.getContext('2d')!
  ctx.drawImage(source, (sw - cw) / 2, (sh - ch) / 2, cw, ch, 0, 0, cw, ch)
  return c
}
