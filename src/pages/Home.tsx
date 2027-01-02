import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Eraser,
  Eye,
  FlipHorizontal2,
  Grid3X3,
  Hash,
  LayoutGrid,
  Moon,
  PaintBucket,
  Paintbrush,
  Palette,
  Pencil,
  Pipette,
  Play,
  Replace,
  Redo2,
  RefreshCw,
  ImageIcon,
  Sparkles,
  Type,
  Sun,
  Undo2,
  Upload,
  Waves,
  X,
} from 'lucide-react'
import { canvasesToPdf } from '@/lib/pdf'
import { applyLangToDocument, detectLang, persistLang, STRINGS, type Lang } from '@/lib/i18n'
import {
  adjustImage,
  countCells,
  createSampleImage,
  cropToRatio,
  estimateColorCount,
  flipCells,
  floodFillCells,
  getSubstitutions,
  pixelate,
  removeBackground,
  renderCells,
  NO_ADJUST,
  PALETTES,
  type ImageAdjustments,
  type PaletteId,
  type PixelOptions,
} from '@/lib/pixel'

const PALETTE_ORDER: PaletteId[] = ['auto', 'mard', 'perler', 'hama', 'artkal', 'gameboy', 'nes', 'gray', 'sepia', 'vaporwave']
const BEAD_PALETTES: PaletteId[] = ['mard', 'perler', 'hama', 'artkal']

const DEFAULTS: PixelOptions = {
  pixelSize: 12,
  colorCount: 16,
  palette: 'mard',
  dither: false,
  grid: true,
  maxColors: 24,
  boardGrid: false,
  symbols: false,
  mirror: false,
  // 默认开：孤立单豆多是量化噪声，留着多买一包豆；深色描边和高光有亮度保护不会被清
  cleanup: true,
}

// 文字模式内部使用的渲染倍率：source 按 textSize * TEXT_SCALE 渲染，
// 再用 pixelSize=TEXT_SCALE 做像素化，使 textSize 直接对应输出字符高度（像素块）。
const TEXT_SCALE = 8

function useDark() {
  const [dark, setDark] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('pixelweb-theme') === 'dark'
    }
    return false
  })

  useEffect(() => {
    const root = document.documentElement
    if (dark) {
      root.classList.add('dark')
    } else {
      root.classList.remove('dark')
    }
    localStorage.setItem('pixelweb-theme', dark ? 'dark' : 'light')
  }, [dark])

  return [dark, () => setDark((d: boolean) => !d)] as const
}

const COLOR_SCHEMES: Record<string, string[]> = {
  bw: ['#000000'],
  rainbow: ['#E74C3C','#E67E22','#F1C40F','#2ECC71','#1ABC9C','#3498DB','#9B59B6','#E91E63'],
  morandi: ['#C2A89E','#A8B5A2','#9B9E8D','#B8A9C9','#D4A5A5','#A5B8D4','#C9B8A8','#B5C9B5'],
  contrast: ['#FF0000','#00FF00','#0000FF','#FF00FF','#FFFF00','#00FFFF','#FF6600','#6600FF'],
  candy: ['#FFB3BA','#FFDFBA','#FFFFBA','#BAFFC9','#BAE1FF','#E8BAFF','#FFB3DE','#B3FFE0'],
  forest: ['#2D5A27','#4A7C3F','#6B8E4E','#8B9E6B','#3D5C3A','#5C7C4A','#7C9C5A','#4A6B3A'],
}

export default function Home() {
  // 状态只存用户真正选的东西：上传的图片。其余（示例图、文字画布、当前 source）
  // 全部派生，避免 effect 里 setState 互相触发的级联渲染。
  const sampleImage = useMemo(() => createSampleImage(), [])
  const [lang, setLang] = useState<Lang>(() => detectLang())
  const t = STRINGS[lang]
  const switchLang = (next: Lang) => {
    setLang(next)
    persistLang(next)
    applyLangToDocument(next)
    // 没手动选过品牌时，默认品牌随语言走：英文 Perler，中文 MARD
    if (!localStorage.getItem('doutugongfang-palette-chosen')) {
      setOpts((o) =>
        o.palette === 'mard' || o.palette === 'perler'
          ? { ...o, palette: next === 'en' ? 'perler' : 'mard' }
          : o,
      )
    }
  }
  useEffect(() => {
    applyLangToDocument(lang)
    // 带 #about / #privacy 等锚点打开时滚到对应段落（静态站无路由）
    const id = window.location.hash.slice(1)
    if (id) document.getElementById(id)?.scrollIntoView()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const [uploaded, setUploaded] = useState<{ img: HTMLImageElement; name: string } | null>(null)
  const [opts, setOpts] = useState<PixelOptions>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('doutugongfang-opts') ?? 'null')
      if (saved && typeof saved === 'object') {
        const merged = { ...DEFAULTS, ...saved }
        const ids: PaletteId[] = PALETTE_ORDER
        if (!ids.includes(merged.palette)) merged.palette = DEFAULTS.palette
        const clamp = (v: unknown, lo: number, hi: number, d: number) =>
          typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d
        merged.pixelSize = clamp(merged.pixelSize, 1, 128, DEFAULTS.pixelSize)
        merged.colorCount = clamp(merged.colorCount, 2, 32, DEFAULTS.colorCount)
        merged.maxColors = clamp(merged.maxColors, 0, 290, DEFAULTS.maxColors)
        for (const k of ['dither', 'grid', 'boardGrid', 'symbols', 'mirror', 'cleanup'] as const)
          if (typeof merged[k] !== 'boolean') merged[k] = DEFAULTS[k]
        // 没手动选过品牌：默认品牌随语言（英文 Perler / 中文 MARD），只动两个默认值之间
        if (!localStorage.getItem('doutugongfang-palette-chosen') &&
            (merged.palette === 'mard' || merged.palette === 'perler'))
          merged.palette = detectLang() === 'en' ? 'perler' : 'mard'
        return merged
      }
    } catch { /* 忽略损坏的本地设置 */ }
    return { ...DEFAULTS, palette: detectLang() === 'en' ? 'perler' : 'mard', colorCount: estimateColorCount(sampleImage) }
  })
  const [showOriginal, setShowOriginal] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const [exportScale, setExportScale] = useState('1')
  const [dark, toggleDark] = useDark()
  const [mode, setMode] = useState<'image' | 'text'>('image')
  const [textShowPixel, setTextShowPixel] = useState(false)
  const [textInput, setTextInput] = useState('HELLO')
  const [textSize, setTextSize] = useState(14)
  const [textColors, setTextColors] = useState<'bw' | 'rainbow' | 'morandi' | 'contrast' | 'candy' | 'forest'>('bw')
  const [gridWidth, setGridWidth] = useState(() => {
    const v = Number(localStorage.getItem('doutugongfang-grid'))
    return v >= 16 && v <= 145 ? v : 58
  })
  const [cropRatio, setCropRatio] = useState('0')
  const [removeBg, setRemoveBg] = useState(false)
  const [bgTolerance, setBgTolerance] = useState(32)
  // 源图调色（生成参数，改动清手动编辑，与改格数一致）
  const [adjust, setAdjust] = useState<ImageAdjustments>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('doutugongfang-adjust') ?? 'null')
      if (saved && typeof saved === 'object') {
        const clamp = (v: unknown) =>
          typeof v === 'number' && Number.isFinite(v) ? Math.min(100, Math.max(-100, Math.round(v))) : 0
        return { brightness: clamp(saved.brightness), contrast: clamp(saved.contrast), saturation: clamp(saved.saturation) }
      }
    } catch { /* 忽略损坏的本地设置 */ }
    return NO_ADJUST
  })
  // 豆子规格：MARD 2.6mm mini 与 5mm 共用同一套色号，差别只在底板格数
  // （52×52 vs 29×29）和成品尺寸，所以规格是视图/换算参数，不清编辑。
  const [beadMm, setBeadMm] = useState<'5' | '2.6'>(() =>
    localStorage.getItem('doutugongfang-beadmm') === '2.6' ? '2.6' : '5')
  const boardCells = beadMm === '5' ? 29 : 52
  const [blank, setBlank] = useState<HTMLCanvasElement | null>(null)
  // 视图层：高亮单色 / 拼豆进行模式。都不改 cells、不进导出。
  const [highlightIdx, setHighlightIdx] = useState<number | null>(null)
  const [building, setBuilding] = useState(false)
  const [buildColorIdx, setBuildColorIdx] = useState<number | null>(null)
  const [buildState, setBuildState] = useState<{ fp: string; done: Uint8Array } | null>(null)
  const buildStrokeRef = useRef<{ value: number; last: { x: number; y: number } } | null>(null)
  const [replaceArmed, setReplaceArmed] = useState(false)
  const [cropRect, setCropRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null)
  const [cropping, setCropping] = useState(false)
  const dragStartRef = useRef<{ x: number; y: number } | null>(null)
  // 手动编辑：editedCells 为 null 表示未编辑，直接用 result.cells；
  // 编辑存在未镜像坐标里，镜像只是渲染期 flipCells，开关镜像不丢编辑。
  const [editing, setEditing] = useState(false)
  const [tool, setTool] = useState<'brush' | 'eraser' | 'fill' | 'picker'>('brush')
  const [currentColorIdx, setCurrentColorIdx] = useState<number | null>(null)
  const [editedCells, setEditedCells] = useState<Int16Array | null>(null)
  const [past, setPast] = useState<Int16Array[]>([])
  const [future, setFuture] = useState<Int16Array[]>([])
  const [hoverCell, setHoverCell] = useState<{ x: number; y: number } | null>(null)
  const [editNotice, setEditNotice] = useState<string | null>(null)
  const strokeRef = useRef<{
    before: Int16Array
    working: Int16Array
    last: { x: number; y: number }
    value: number
    changed: boolean
    baseId: number // stroke 开始时的生成批次，参数变更后作废，不进历史
  } | null>(null)
  useEffect(() => {
    if (!editNotice) return
    const t = setTimeout(() => setEditNotice(null), 3500)
    return () => clearTimeout(t)
  }, [editNotice])


  useEffect(() => {
    localStorage.setItem('doutugongfang-grid', String(gridWidth))
    localStorage.setItem('doutugongfang-opts', JSON.stringify(opts))
  }, [gridWidth, opts])
  useEffect(() => {
    localStorage.setItem('doutugongfang-adjust', JSON.stringify(adjust))
    localStorage.setItem('doutugongfang-beadmm', beadMm)
  }, [adjust, beadMm])
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const renderTextToCanvas = useCallback((text: string, size: number, palette: string[]): HTMLCanvasElement => {
    const c = document.createElement('canvas')
    const ctx = c.getContext('2d', { willReadFrequently: true })!
    ctx.imageSmoothingEnabled = false
    let fontSize = size * TEXT_SCALE
    let charH = fontSize * 1.2
    const lines = (text.trim() === '' ? ' ' : text).split('\n')
    // 用支持中文的系统字体，且先设字体再测量宽度
    ctx.font = `bold ${fontSize}px "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif`
    // 用 measureText 获取实际宽度（中文全角比英文宽，不能按 0.6 估算）
    let maxLineW = Math.max(...lines.map(l => ctx.measureText(l).width), 1)
    // 文字太长时等比缩小文字大小，避免画布过大导致浏览器卡死
    while ((maxLineW > 6000 || lines.length * charH > 8000) && fontSize > 8) {
      fontSize = Math.floor(fontSize * 0.8)
      charH = fontSize * 1.2
      ctx.font = `bold ${fontSize}px "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif`
      maxLineW = Math.max(...lines.map(l => ctx.measureText(l).width), 1)
    }
    // 画布尺寸对齐到 TEXT_SCALE 的整数倍，否则像素化时边缘格子宽度不均、字母被切
    const snap = (v: number) => Math.max(TEXT_SCALE, Math.ceil(v / TEXT_SCALE) * TEXT_SCALE)
    c.width = snap(maxLineW + fontSize * 0.5)
    c.height = snap(lines.length * charH + fontSize * 0.5)
    // 注意：改 canvas 宽高会重置全部 ctx 状态（字体、对齐方式都回到默认），
    // 必须在 resize 之后重新设置字体，否则文字会按默认 10px 画出来。
    ctx.font = `bold ${fontSize}px "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif`
    ctx.imageSmoothingEnabled = false
    // 透明背景，先画文字（避免白底与文字混合产生灰色抗锯齿边）
    ctx.clearRect(0, 0, c.width, c.height)
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'center'
    const centerX = Math.round(c.width / 2 / TEXT_SCALE) * TEXT_SCALE
    const lineH = charH
    // 文本块（lines*charH）在画布内垂直居中：画布高度多出的 0.5*fontSize 上下各分一半
    const topPad = Math.round((fontSize * 0.25) / TEXT_SCALE) * TEXT_SCALE
    if (palette.length > 1) {
      // 用文本哈希决定起始偏移，让彩虹等文字配色结果可复现
      let seed = 0
      for (let i = 0; i < text.length; i++) seed = (seed * 31 + text.charCodeAt(i)) >>> 0
      const nextColor = () => {
        seed = (seed * 9301 + 49297) % 233280
        return palette[Math.floor((seed / 233280) * palette.length)]
      }
      ctx.textAlign = 'left'
      lines.forEach((line, i) => {
        const lineWidth = ctx.measureText(line).width
        let x = centerX - lineWidth / 2
        const y = topPad + i * lineH + lineH / 2
        for (const ch of line) {
          ctx.fillStyle = nextColor()
          ctx.fillText(ch, x, y)
          x += ctx.measureText(ch).width
        }
      })
    } else {
      ctx.fillStyle = palette[0] ?? '#000000'
      lines.forEach((line, i) => {
        ctx.fillText(line, centerX, topPad + i * lineH + lineH / 2)
      })
    }
    // 阈值处理去掉抗锯齿：透明/半透明像素 → 保持透明，否则 → 保留颜色且完全不透明
    const idata = ctx.getImageData(0, 0, c.width, c.height)
    const d = idata.data
    for (let i = 0; i < d.length; i += 4) {
      d[i + 3] = d[i + 3] < 128 ? 0 : 255
    }
    ctx.putImageData(idata, 0, 0)
    return c
  }, [])

  const textCanvas = useMemo(
    () => renderTextToCanvas(textInput, textSize, COLOR_SCHEMES[textColors]),
    [renderTextToCanvas, textInput, textSize, textColors],
  )
  const rawImage = blank ?? uploaded?.img ?? sampleImage
  // 调色滑杆拖动时逐像素重算，预览走 deferred 值只算最新一帧
  const deferredAdjust = useDeferredValue(adjust)
  const processedImage = useMemo(() => {
    let img: HTMLImageElement | HTMLCanvasElement = rawImage
    if (cropRect && cropRect.w > 0.02 && cropRect.h > 0.02) {
      const sw = img instanceof HTMLImageElement ? img.naturalWidth : img.width
      const sh = img instanceof HTMLImageElement ? img.naturalHeight : img.height
      const c = document.createElement('canvas')
      c.width = Math.max(1, Math.round(sw * cropRect.w))
      c.height = Math.max(1, Math.round(sh * cropRect.h))
      c.getContext('2d')!.drawImage(img, sw * cropRect.x, sh * cropRect.y, c.width, c.height, 0, 0, c.width, c.height)
      img = c
    } else {
      const ratio = Number(cropRatio)
      if (ratio > 0) img = cropToRatio(img, ratio)
    }
    if (removeBg && !blank) img = removeBackground(img, bgTolerance)
    if (!blank) img = adjustImage(img, deferredAdjust)
    return img
  }, [rawImage, cropRatio, removeBg, cropRect, bgTolerance, deferredAdjust, blank])
  const source = mode === 'text' ? textCanvas : processedImage
  const isBeadPalette = BEAD_PALETTES.includes(opts.palette)
  const isSample = !uploaded && !blank
  const fileName = mode === 'text' ? t.fileText : blank ? t.fileBlank : (uploaded?.name ?? t.fileSample)

  const pixelOpts = useMemo(() => {
    if (mode === 'text') {
      return { ...opts, lang, pixelSize: TEXT_SCALE, colorCount: Math.min(opts.colorCount, 8) }
    }
    if (isBeadPalette) {
      return { ...opts, lang, gridWidth }
    }
    return { ...opts, lang }
  }, [opts, mode, isBeadPalette, gridWidth, lang])
  // 拖滑杆时 opts/gridWidth 每帧变，pixelate 是全量重算。预览走 deferred 值：
  // 拖动中 React 可丢弃中间帧、只算最新，结果与直接算一致；下载仍用即时 pixelOpts。
  // 生成参数与渲染参数分开：镜像/网格/色号/底板线只是渲染期变换，
  // 不进 pixelate，切换它们不重新生成、也不清手动编辑。
  const genOpts = useMemo(
    () => ({ ...pixelOpts, mirror: false, grid: false, boardGrid: false, symbols: false }),
    [pixelOpts],
  )
  const deferredGenOpts = useDeferredValue(genOpts)
  const deferredSource = useDeferredValue(source)
  const result = useMemo(() => pixelate(deferredSource, deferredGenOpts), [deferredSource, deferredGenOpts])
  const effectiveCells = editedCells ?? result.cells
  const displayCells = useMemo(
    () => (opts.mirror ? flipCells(effectiveCells, result.gridW, result.gridH) : effectiveCells),
    [opts.mirror, effectiveCells, result.gridW, result.gridH],
  )
  const colorCounts = useMemo(() => countCells(displayCells, result.palette), [displayCells, result.palette])
  const previewCell = opts.symbols ? Math.max(result.cell, 24) : result.cell
  const previewCanvas = useMemo(
    () =>
      renderCells(displayCells, result.gridW, result.gridH, result.palette, {
        cell: previewCell,
        grid: opts.grid,
        boardGrid: opts.boardGrid,
        symbols: opts.symbols,
        beadPalette: isBeadPalette,
        boardSize: boardCells,
      }),
    [displayCells, result, previewCell, opts.grid, opts.boardGrid, opts.symbols, isBeadPalette, boardCells],
  )
  // 默认当前色 = 图纸里出现最多的颜色
  const defaultColorIdx = useMemo(() => {
    const freq = new Map<number, number>()
    for (const v of result.cells) if (v >= 0) freq.set(v, (freq.get(v) ?? 0) + 1)
    let best = 0
    let bestN = -1
    for (const [idx, n] of freq) if (n > bestN) { best = idx; bestN = n }
    return best
  }, [result.cells])
  const currentIdx =
    currentColorIdx !== null && currentColorIdx < result.palette.length ? currentColorIdx : defaultColorIdx

  // 拼豆进行模式数据：doneMask 与 effectiveCells 同坐标（未镜像），
  // 按图纸指纹存 localStorage，换图/改参数后旧进度不串到新图纸，
  // 改回原参数还能恢复。指纹 = 格子内容双哈希 + 尺寸 + 调色板。
  const patternFp = useMemo(() => {
    let h1 = 0x811c9dc5
    let h2 = 0x01000193
    for (let i = 0; i < effectiveCells.length; i++) {
      const v = effectiveCells[i] + 1
      h1 = Math.imul(h1 ^ v, 0x01000193)
      h2 = Math.imul(h2 + v, 0x85ebca6b) ^ (h2 >>> 13)
    }
    return `${result.gridW}x${result.gridH}-${opts.palette}-${(h1 >>> 0).toString(36)}${(h2 >>> 0).toString(36)}`
  }, [effectiveCells, result.gridW, result.gridH, opts.palette])
  // 恢复已保存进度：按指纹派生读取（指纹匹配才恢复），不走 effect setState
  const storedBuild = useMemo(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('doutugongfang-build') ?? 'null')
      if (saved && saved.fp === patternFp && typeof saved.done === 'string') {
        const bin = atob(saved.done)
        const done = new Uint8Array(bin.length)
        for (let i = 0; i < bin.length; i++) done[i] = bin.charCodeAt(i)
        return { done, color: typeof saved.color === 'number' ? saved.color : null }
      }
    } catch { /* 忽略损坏的进度 */ }
    return null
  }, [patternFp])
  const doneMask = useMemo(
    () => (buildState && buildState.fp === patternFp && buildState.done.length === effectiveCells.length
      ? buildState.done
      : storedBuild && storedBuild.done.length === effectiveCells.length
        ? storedBuild.done
        : new Uint8Array(effectiveCells.length)),
    [buildState, storedBuild, patternFp, effectiveCells.length],
  )
  const saveBuild = useCallback((done: Uint8Array, color: number | null) => {
    setBuildState({ fp: patternFp, done })
    try {
      let bin = ''
      for (let i = 0; i < done.length; i += 8192)
        bin += String.fromCharCode(...done.subarray(i, i + 8192))
      localStorage.setItem('doutugongfang-build', JSON.stringify({ fp: patternFp, done: btoa(bin), color }))
    } catch { /* 存储满/不可用时进度只留在内存 */ }
  }, [patternFp])
  // 进行队列：图纸里出现的颜色按颗数降序（竞品豆老板/Kivnaro 都是逐色队列）
  const buildQueue = useMemo(() => {
    const freq = new Map<number, number>()
    for (const v of effectiveCells) if (v >= 0) freq.set(v, (freq.get(v) ?? 0) + 1)
    return [...freq.entries()].map(([idx, count]) => ({ idx, count })).sort((a, b) => b.count - a.count)
  }, [effectiveCells])
  const buildStats = useMemo(() => {
    let total = 0
    let done = 0
    const doneByColor = new Map<number, number>()
    for (let i = 0; i < effectiveCells.length; i++) {
      if (effectiveCells[i] < 0) continue
      total++
      if (doneMask[i]) {
        done++
        doneByColor.set(effectiveCells[i], (doneByColor.get(effectiveCells[i]) ?? 0) + 1)
      }
    }
    return { total, done, doneByColor }
  }, [effectiveCells, doneMask])
  const buildIdx =
    buildColorIdx !== null && buildQueue.some((q) => q.idx === buildColorIdx)
      ? buildColorIdx
      : storedBuild?.color !== null && storedBuild?.color !== undefined && buildQueue.some((q) => q.idx === storedBuild.color)
        ? storedBuild.color
        : (buildQueue.find((q) => (buildStats.doneByColor.get(q.idx) ?? 0) < q.count)?.idx ?? buildQueue[0]?.idx ?? null)

  // 重新生成清编辑：生成参数或 source 变化时清空编辑/历史并退出编辑模式。
  // genKey 只含生成参数（格数/调色板/颜色数/抖动/清理），镜像/网格/色号/
  // 底板线/导出倍率不在内，切换不清编辑。source 身份变化覆盖换图、裁剪、
  // 去背景、文字内容/大小/配色、模式切换。拖滑杆时第一帧就清掉并提示一次，
  // 后续帧 editedCells 已为 null，不会重复提示。
  const genKey = JSON.stringify([
    mode, pixelOpts.pixelSize, pixelOpts.gridWidth ?? 0, opts.palette,
    pixelOpts.colorCount, opts.maxColors, opts.dither, opts.cleanup,
  ])
  // 用 React 官方的「渲染期调整 state」模式而不是 effect 里 setState：
  // 参数一变就在提交前清掉编辑，预览不会闪一帧旧编辑套新参数。
  const [prevBase, setPrevBase] = useState<{ source: typeof source; genKey: string } | null>(null)
  const [baseId, setBaseId] = useState(0)
  if (!prevBase || prevBase.source !== source || prevBase.genKey !== genKey) {
    const isFirst = !prevBase
    setPrevBase({ source, genKey })
    if (!isFirst) {
      setBaseId((id) => id + 1)
      if (editedCells) setEditNotice(t.noticeParamsChanged)
      if (editedCells || past.length || future.length || editing || currentColorIdx !== null || hoverCell) {
        setEditedCells(null)
        setPast([])
        setFuture([])
        setEditing(false)
        setCurrentColorIdx(null)
        setHoverCell(null)
      }
      // 图纸变了，高亮色号/进行队列指向旧图纸，一并失效（进度按指纹另存，不丢）
      if (highlightIdx !== null) setHighlightIdx(null)
      if (building) setBuilding(false)
      if (buildColorIdx !== null) setBuildColorIdx(null)
      if (replaceArmed) setReplaceArmed(false)
    }
  }

  // 撤销/重做：存 cells 快照，一次拖动 stroke / 一次填充算一步，保留 50 步
  const pushHistory = useCallback((before: Int16Array) => {
    setPast((p) => [...p.slice(-49), before])
    setFuture([])
  }, [])
  const undo = () => {
    if (!past.length) return false
    const prev = past[past.length - 1]
    setFuture([effectiveCells, ...future])
    setPast(past.slice(0, -1))
    setEditedCells(prev === result.cells ? null : prev)
    return true
  }
  const redo = () => {
    if (!future.length) return false
    const next = future[0]
    setPast([...past.slice(-49), effectiveCells])
    setFuture(future.slice(1))
    setEditedCells(next === result.cells ? null : next)
    return true
  }
  const historyActionsRef = useRef<{ undo: () => boolean; redo: () => boolean }>({
    undo: () => false,
    redo: () => false,
  })
  useEffect(() => { historyActionsRef.current = { undo, redo } })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return
      const t = e.target as HTMLElement | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return
      const k = e.key.toLowerCase()
      if (k === 'z' && !e.shiftKey) {
        if (historyActionsRef.current.undo()) e.preventDefault()
      } else if ((k === 'z' && e.shiftKey) || k === 'y') {
        if (historyActionsRef.current.redo()) e.preventDefault()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const finishStroke = useCallback(() => {
    const st = strokeRef.current
    if (!st) return
    strokeRef.current = null
    if (st.changed && st.baseId === baseId) pushHistory(st.before)
  }, [pushHistory, baseId])
  useEffect(() => {
    if (!editing) return
    window.addEventListener('mouseup', finishStroke)
    window.addEventListener('touchend', finishStroke)
    return () => {
      window.removeEventListener('mouseup', finishStroke)
      window.removeEventListener('touchend', finishStroke)
    }
  }, [editing, finishStroke])
  const toggleBuilding = () => {
    if (building) {
      setBuilding(false)
      setHoverCell(null)
      return
    }
    finishStroke()
    setEditing(false)
    setCropping(false)
    setShowOriginal(false)
    setHighlightIdx(null)
    if (mode === 'text') setTextShowPixel(true)
    if (buildColorIdx === null && buildIdx !== null) setBuildColorIdx(buildIdx)
    setBuilding(true)
  }
  const toggleEditing = () => {
    if (editing) {
      finishStroke()
      setEditing(false)
      setHoverCell(null)
      return
    }
    // 进入编辑关裁剪手势（保留已应用的裁剪框，不动 source，免得误清编辑）
    setBuilding(false)
    setCropping(false)
    setShowOriginal(false)
    if (mode === 'text') setTextShowPixel(true) // 文字模式自动切到图纸预览
    if (currentColorIdx === null) setCurrentColorIdx(defaultColorIdx)
    setEditing(true)
  }
  // 替代色是 290² 量级计算，只随调色板变，别在每次渲染（含拖滑杆）时重算
  const substitutions = useMemo(
    () => (opts.palette === 'auto' ? new Map<string, [number, number, number]>() : getSubstitutions(PALETTES[opts.palette].colors.filter((c) => !c.special).map((c) => c.color))),
    [opts.palette],
  )

  useEffect(() => {
    if (!canvasRef.current) return
    const view = canvasRef.current
    const showingPattern = editing || building || (mode === 'text' ? textShowPixel : !cropping && !showOriginal)
    const outCanvas = editing || building
      ? previewCanvas
      : mode === 'text'
        ? (textShowPixel ? previewCanvas : source)
        : (cropping ? rawImage : showOriginal ? source : previewCanvas)
    const maxW = view.parentElement?.clientWidth ?? 800
    if (mode === 'text') {
      const maxH = 520
      const scale = Math.min(maxW / outCanvas.width, maxH / outCanvas.height)
      view.width = Math.max(1, Math.round(outCanvas.width * scale))
      view.height = Math.max(1, Math.round(outCanvas.height * scale))
    } else {
      const scale = Math.min(1, maxW / outCanvas.width)
      view.width = Math.round(outCanvas.width * scale)
      view.height = Math.round(outCanvas.height * scale)
    }
    const ctx = view.getContext('2d')!
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(outCanvas, 0, 0, view.width, view.height)
    // 视图层叠加（高亮/进行模式）：只画在预览上，导出走 previewCanvas 原图不受影响。
    // 竞品做法：目标色保持原样，其他色淡到约三成。
    const focusIdx = building ? buildIdx : highlightIdx
    if (showingPattern && focusIdx !== null && focusIdx !== undefined) {
      const cw = view.width / result.gridW
      const ch = view.height / result.gridH
      ctx.fillStyle = dark ? 'rgba(13,13,20,0.72)' : 'rgba(250,248,245,0.72)'
      for (let y = 0; y < result.gridH; y++) {
        for (let x = 0; x < result.gridW; x++) {
          const v = displayCells[y * result.gridW + x]
          if (v >= 0 && v !== focusIdx) ctx.fillRect(x * cw, y * ch, cw + 0.5, ch + 0.5)
        }
      }
    }
    if (showingPattern && building) {
      const cw = view.width / result.gridW
      const ch = view.height / result.gridH
      for (let y = 0; y < result.gridH; y++) {
        for (let x = 0; x < result.gridW; x++) {
          const sx = opts.mirror ? result.gridW - 1 - x : x
          if (!doneMask[y * result.gridW + sx]) continue
          ctx.fillStyle = 'rgba(22,163,74,0.45)'
          ctx.fillRect(x * cw, y * ch, cw + 0.5, ch + 0.5)
          if (cw >= 9 && ch >= 9) {
            ctx.strokeStyle = 'rgba(255,255,255,0.95)'
            ctx.lineWidth = Math.max(1.5, cw * 0.14)
            ctx.lineCap = 'round'
            ctx.beginPath()
            ctx.moveTo(x * cw + cw * 0.24, y * ch + ch * 0.52)
            ctx.lineTo(x * cw + cw * 0.43, y * ch + ch * 0.72)
            ctx.lineTo(x * cw + cw * 0.78, y * ch + ch * 0.28)
            ctx.stroke()
          }
        }
      }
    }
    if ((editing || building) && hoverCell) {
      const cw = view.width / result.gridW
      const ch = view.height / result.gridH
      ctx.lineWidth = 2
      ctx.strokeStyle = dark ? '#e879f9' : '#d97706'
      ctx.strokeRect(hoverCell.x * cw + 1, hoverCell.y * ch + 1, Math.max(1, cw - 2), Math.max(1, ch - 2))
      ctx.lineWidth = 1
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'
      ctx.strokeRect(hoverCell.x * cw + 2.5, hoverCell.y * ch + 2.5, Math.max(1, cw - 5), Math.max(1, ch - 5))
    }
  }, [source, previewCanvas, showOriginal, mode, textShowPixel, cropping, rawImage, editing, building, hoverCell, result.gridW, result.gridH, dark, highlightIdx, buildIdx, displayCells, doneMask, opts.mirror])

  // 画布手势：编辑时涂格子；裁剪模式下框选；其余情况按住看原图。三者互斥。
  const cellFromEvent = (el: HTMLCanvasElement, clientX: number, clientY: number, clamp = false) => {
    const r = el.getBoundingClientRect()
    let x = Math.floor(((clientX - r.left) / r.width) * result.gridW)
    let y = Math.floor(((clientY - r.top) / r.height) * result.gridH)
    if (clamp) {
      x = Math.min(result.gridW - 1, Math.max(0, x))
      y = Math.min(result.gridH - 1, Math.max(0, y))
    } else if (x < 0 || x >= result.gridW || y < 0 || y >= result.gridH) return null
    return { x, y }
  }
  // 显示坐标 → 存储坐标：镜像开时 x 翻回未镜像，编辑永远存在未镜像坐标里
  const toStorage = (pt: { x: number; y: number }) => ({
    x: opts.mirror ? result.gridW - 1 - pt.x : pt.x,
    y: pt.y,
  })
  const applyStrokePoints = (points: { x: number; y: number }[]) => {
    const st = strokeRef.current
    if (!st) return
    let changed = false
    for (const pt of points) {
      const sp = toStorage(pt)
      const i = sp.y * result.gridW + sp.x
      if (st.working[i] !== st.value) {
        st.working[i] = st.value
        changed = true
      }
    }
    if (changed) {
      st.changed = true
      setEditedCells(new Int16Array(st.working))
    }
  }
  const editPress = (el: HTMLCanvasElement, clientX: number, clientY: number) => {
    const pt = cellFromEvent(el, clientX, clientY)
    if (!pt) return
    setHoverCell(pt)
    const sp = toStorage(pt)
    if (tool === 'picker') {
      const v = effectiveCells[sp.y * result.gridW + sp.x]
      // 取色取到空地切橡皮，取到颜色切回画笔，省一次点工具
      if (v < 0) setTool('eraser')
      else { setCurrentColorIdx(v); setTool('brush') }
      return
    }
    if (tool === 'fill') {
      const filled = floodFillCells(effectiveCells, result.gridW, result.gridH, sp.x, sp.y, currentIdx)
      if (filled) {
        pushHistory(effectiveCells)
        setEditedCells(filled)
      }
      return
    }
    strokeRef.current = {
      before: effectiveCells,
      working: new Int16Array(effectiveCells),
      last: pt,
      value: tool === 'eraser' ? -1 : currentIdx,
      changed: false,
      baseId,
    }
    applyStrokePoints([pt])
  }
  const editDrag = (el: HTMLCanvasElement, clientX: number, clientY: number) => {
    const pt = cellFromEvent(el, clientX, clientY, true)
    if (!pt) return
    setHoverCell(pt)
    const st = strokeRef.current
    if (!st) return
    // 插值补格：快速拖动时两帧之间可能跳过好几格，按步长补齐路径不跳格
    const steps = Math.max(Math.abs(pt.x - st.last.x), Math.abs(pt.y - st.last.y))
    const points: { x: number; y: number }[] = []
    for (let i = 1; i <= steps; i++) {
      points.push({
        x: Math.round(st.last.x + ((pt.x - st.last.x) * i) / steps),
        y: Math.round(st.last.y + ((pt.y - st.last.y) * i) / steps),
      })
    }
    st.last = pt
    applyStrokePoints(points)
  }
  // 进行模式标记：点一格切换已拼，拖动按首格的目标状态连标一片
  const buildMarkPoints = (points: { x: number; y: number }[], value: number) => {
    const next = new Uint8Array(doneMask)
    let changed = false
    for (const pt of points) {
      const sp = toStorage(pt)
      const i = sp.y * result.gridW + sp.x
      if (effectiveCells[i] < 0) continue // 空格不标
      if (next[i] !== value) { next[i] = value; changed = true }
    }
    if (changed) saveBuild(next, buildIdx)
  }
  const buildPress = (el: HTMLCanvasElement, clientX: number, clientY: number) => {
    const pt = cellFromEvent(el, clientX, clientY)
    if (!pt) return
    setHoverCell(pt)
    const sp = toStorage(pt)
    const i = sp.y * result.gridW + sp.x
    if (effectiveCells[i] < 0) return
    const value = doneMask[i] ? 0 : 1
    buildStrokeRef.current = { value, last: pt }
    buildMarkPoints([pt], value)
  }
  const buildDrag = (el: HTMLCanvasElement, clientX: number, clientY: number) => {
    const pt = cellFromEvent(el, clientX, clientY, true)
    if (!pt) return
    setHoverCell(pt)
    const st = buildStrokeRef.current
    if (!st) return
    const steps = Math.max(Math.abs(pt.x - st.last.x), Math.abs(pt.y - st.last.y))
    const points: { x: number; y: number }[] = []
    for (let i = 1; i <= steps; i++) {
      points.push({
        x: Math.round(st.last.x + ((pt.x - st.last.x) * i) / steps),
        y: Math.round(st.last.y + ((pt.y - st.last.y) * i) / steps),
      })
    }
    st.last = pt
    buildMarkPoints(points, st.value)
  }
  const canvasPress = (el: HTMLCanvasElement, clientX: number, clientY: number) => {
    if (building) { buildPress(el, clientX, clientY); return }
    if (editing) { editPress(el, clientX, clientY); return }
    if (mode !== 'image') return
    if (cropping) {
      const r = el.getBoundingClientRect()
      dragStartRef.current = { x: (clientX - r.left) / r.width, y: (clientY - r.top) / r.height }
    } else setShowOriginal(true)
  }
  const canvasDrag = (el: HTMLCanvasElement, clientX: number, clientY: number) => {
    if (building) {
      if (buildStrokeRef.current) buildDrag(el, clientX, clientY)
      else setHoverCell(cellFromEvent(el, clientX, clientY))
      return
    }
    if (editing) {
      if (strokeRef.current) editDrag(el, clientX, clientY)
      else setHoverCell(cellFromEvent(el, clientX, clientY))
      return
    }
    if (!cropping || !dragStartRef.current) return
    const r = el.getBoundingClientRect()
    const x = (clientX - r.left) / r.width
    const y = (clientY - r.top) / r.height
    const s = dragStartRef.current
    setCropRect({
      x: Math.max(0, Math.min(s.x, x)),
      y: Math.max(0, Math.min(s.y, y)),
      w: Math.abs(x - s.x),
      h: Math.abs(y - s.y),
    })
  }
  const canvasRelease = () => {
    if (building) { buildStrokeRef.current = null; return }
    if (editing) { finishStroke(); return }
    dragStartRef.current = null
    if (mode === 'image') setShowOriginal(false)
  }

  const loadFile = useCallback((file: File) => {
    if (!file.type.startsWith('image/')) return
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      if (!img.naturalWidth || !img.naturalHeight) {
        URL.revokeObjectURL(url)
        alert(t.alertBadImage)
        return
      }
      setBlank(null)
      setUploaded({ img, name: file.name.replace(/\.[^.]+$/, '') })
      setOpts((o) => (o.palette === 'auto' ? { ...o, colorCount: estimateColorCount(img) } : o))
      URL.revokeObjectURL(url)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      alert(t.alertBadImage)
    }
    img.src = url
  }, [t])

  // 空白图纸：竞品都有的从零绘制入口。透明画布进同一条生成管线，
  // 格数/调色板照常选，点「手动编辑」逐格画，导出与照片图纸一致。
  const createBlank = () => {
    const c = document.createElement('canvas')
    c.width = 580
    c.height = 580
    setMode('image')
    setBlank(c)
    setEditNotice(t.noticeBlankCreated)
  }

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      setDragOver(false)
      const file = e.dataTransfer.files[0]
      if (file) { setMode('image'); loadFile(file) }
    },
    [loadFile]
  )

  const download = useCallback(() => {
    // 文字模式预览原字时下载原字，预览像素/拼豆时下载像素版，所见即所得；
    // 有手动编辑时下载编辑后的图纸，即使文字预览还停在原字
    const out0 = mode === 'text' && !textShowPixel && !editedCells ? source : previewCanvas
    const scale = Math.min(Number(exportScale), 8192 / Math.max(out0.width, out0.height))
    const out = document.createElement('canvas')
    out.width = out0.width * scale
    out.height = out0.height * scale
    const ctx = out.getContext('2d')!
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(out0, 0, 0, out.width, out.height)
    const a = document.createElement('a')
    a.href = out.toDataURL('image/png')
    a.download = `${fileName}-${t.filePixelSuffix}.png`
    a.click()
  }, [fileName, exportScale, mode, textShowPixel, source, previewCanvas, editedCells, t])


  // 导出完整图纸：带色号的网格图 + 图例 + 每色豆量清单，一张 PNG 照着摆、照着买
  const downloadChart = useCallback(() => {
    const chartCanvas = renderCells(displayCells, result.gridW, result.gridH, result.palette, {
      cell: Math.max(24, result.cell), grid: true, boardGrid: opts.boardGrid, symbols: true, beadPalette: isBeadPalette, boardSize: boardCells,
    })
    const byKey = new Map(result.palette.map((c) => [`${c.color[0]},${c.color[1]},${c.color[2]}`, c]))
    const items = colorCounts.map((bc) => ({
      ...bc,
      code: byKey.get(`${bc.color[0]},${bc.color[1]},${bc.color[2]}`)?.code ?? '',
    }))
    const cols = Math.max(1, Math.min(4, Math.floor(chartCanvas.width / 180)))
    const rows = Math.ceil(items.length / cols)
    const legendH = 56 + rows * 34 + 16
    const out = document.createElement('canvas')
    out.width = chartCanvas.width
    out.height = chartCanvas.height + legendH
    const ctx = out.getContext('2d')!
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, out.width, out.height)
    ctx.drawImage(chartCanvas, 0, 0)
    const total = items.reduce((s, i) => s + i.count, 0)
    ctx.fillStyle = '#1A1A1A'
    ctx.font = 'bold 20px "PingFang SC", "Microsoft YaHei", sans-serif'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(t.chartSummary(fileName, total, items.length, beadMm, (result.gridW * Number(beadMm) / 10).toFixed(1), (result.gridH * Number(beadMm) / 10).toFixed(1)), 16, chartCanvas.height + 28)
    const colW = (out.width - 32) / cols
    items.forEach((item, idx) => {
      const x = 16 + (idx % cols) * colW
      const y = chartCanvas.height + 56 + Math.floor(idx / cols) * 34
      ctx.fillStyle = `rgb(${item.color[0]},${item.color[1]},${item.color[2]})`
      ctx.fillRect(x, y, 24, 24)
      ctx.strokeStyle = 'rgba(0,0,0,0.2)'
      ctx.strokeRect(x + 0.5, y + 0.5, 24, 24)
      ctx.fillStyle = '#1A1A1A'
      ctx.font = '16px "PingFang SC", "Microsoft YaHei", sans-serif'
      ctx.fillText(`${item.code} × ${item.count}`, x + 32, y + 13)
    })
    const a = document.createElement('a')
    a.href = out.toDataURL('image/png')
    a.download = `${fileName}-${t.fileChartSuffix}.png`
    a.click()
  }, [displayCells, result, colorCounts, opts.boardGrid, isBeadPalette, fileName, boardCells, beadMm, t])


  // A4 分页 PDF：第一页总览+采购清单，后面每页最多 40×40 格带色号，打印照着摆
  const downloadPdf = useCallback(() => {
    const cell = Math.max(24, result.cell)
    const gridW = result.gridW
    const gridH = result.gridH
    const chartCanvas = renderCells(displayCells, result.gridW, result.gridH, result.palette, {
      cell: Math.max(24, result.cell), grid: true, boardGrid: opts.boardGrid, symbols: true, beadPalette: isBeadPalette, boardSize: boardCells,
    })
    const byKey = new Map(result.palette.map((c) => [`${c.color[0]},${c.color[1]},${c.color[2]}`, c]))
    const items = colorCounts.map((bc) => ({
      ...bc,
      code: byKey.get(`${bc.color[0]},${bc.color[1]},${bc.color[2]}`)?.code ?? '',
    }))
    const total = items.reduce((s, i) => s + i.count, 0)
    const PW = 1240
    const PH = 1754
    const pages: HTMLCanvasElement[] = []
    const newPage = (title: string) => {
      const c = document.createElement('canvas')
      c.width = PW
      c.height = PH
      const ctx = c.getContext('2d')!
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, PW, PH)
      ctx.fillStyle = '#1A1A1A'
      ctx.font = 'bold 40px "PingFang SC", "Microsoft YaHei", sans-serif'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(title, 60, 60)
      ctx.font = '24px "PingFang SC", "Microsoft YaHei", sans-serif'
      ctx.fillStyle = '#8B857D'
      ctx.fillText(t.pdfFooter, 60, PH - 50)
      return { c, ctx }
    }
    // 总览页
    {
      const { c, ctx } = newPage(t.pdfTitle(fileName, gridW, gridH, total, beadMm, (gridW * Number(beadMm) / 10).toFixed(1), (gridH * Number(beadMm) / 10).toFixed(1)))
      const scale = Math.min((PW - 120) / chartCanvas.width, 900 / chartCanvas.height)
      ctx.imageSmoothingEnabled = false
      ctx.drawImage(chartCanvas, 60, 110, chartCanvas.width * scale, chartCanvas.height * scale)
      ctx.fillStyle = '#1A1A1A'
      ctx.font = 'bold 32px "PingFang SC", "Microsoft YaHei", sans-serif'
      ctx.fillText(t.pdfShopping, 60, 1060)
      const cols = 3
      const colW = (PW - 120) / cols
      ctx.font = '26px "PingFang SC", "Microsoft YaHei", sans-serif'
      items.slice(0, 45).forEach((item, idx) => {
        const x = 60 + (idx % cols) * colW
        const y = 1100 + Math.floor(idx / cols) * 42
        ctx.fillStyle = `rgb(${item.color[0]},${item.color[1]},${item.color[2]})`
        ctx.fillRect(x, y, 30, 30)
        ctx.strokeStyle = 'rgba(0,0,0,0.2)'
        ctx.strokeRect(x + 0.5, y + 0.5, 30, 30)
        ctx.fillStyle = '#1A1A1A'
        ctx.fillText(`${item.code} × ${item.count}`, x + 42, y + 16)
      })
      pages.push(c)
    }
    // 采购清单超过总览页 45 色时续页，不能静默丢色
    for (let start = 45; start < items.length; start += 60) {
      const { c, ctx } = newPage(t.pdfShoppingCont(Math.floor(start / 60) + 1))
      const cols = 3
      const colW = (PW - 120) / cols
      ctx.font = '26px "PingFang SC", "Microsoft YaHei", sans-serif'
      items.slice(start, start + 60).forEach((item, idx) => {
        const x = 60 + (idx % cols) * colW
        const y = 140 + Math.floor(idx / cols) * 42
        ctx.fillStyle = `rgb(${item.color[0]},${item.color[1]},${item.color[2]})`
        ctx.fillRect(x, y, 30, 30)
        ctx.strokeStyle = 'rgba(0,0,0,0.2)'
        ctx.strokeRect(x + 0.5, y + 0.5, 30, 30)
        ctx.fillStyle = '#1A1A1A'
        ctx.fillText(`${item.code} × ${item.count}`, x + 42, y + 16)
      })
      pages.push(c)
    }
    // 分页图纸
    const TILE = 40
    for (let ty = 0; ty < gridH; ty += TILE) {
      for (let tx = 0; tx < gridW; tx += TILE) {
        const wCells = Math.min(TILE, gridW - tx)
        const hCells = Math.min(TILE, gridH - ty)
        const { c, ctx } = newPage(t.pdfTile(Math.floor(tx / TILE) + 1, Math.floor(ty / TILE) + 1, tx + 1, tx + wCells, ty + 1, ty + hCells))
        const scale = Math.min((PW - 120) / (wCells * cell), (PH - 240) / (hCells * cell))
        ctx.imageSmoothingEnabled = false
        ctx.drawImage(
          chartCanvas,
          tx * cell, ty * cell, wCells * cell, hCells * cell,
          60, 120, wCells * cell * scale, hCells * cell * scale,
        )
        pages.push(c)
      }
    }
    const blob = canvasesToPdf(pages)
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${fileName}-${t.fileChartSuffix}.pdf`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  }, [displayCells, result, colorCounts, opts.boardGrid, isBeadPalette, fileName, boardCells, beadMm, t])

  // CSV 采购清单：色号/颜色名/颗数/占比，拿去对照库存或发给卖家配豆
  const downloadCsv = useCallback(() => {
    const byKey = new Map(result.palette.map((c) => [`${c.color[0]},${c.color[1]},${c.color[2]}`, c]))
    const esc = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s)
    const rows = colorCounts.map((bc) => {
      const pc = byKey.get(`${bc.color[0]},${bc.color[1]},${bc.color[2]}`)
      return [pc?.code ?? '', pc?.name ?? '', String(bc.count), `${bc.percentage}%`]
    })
    const total = colorCounts.reduce((s, c) => s + c.count, 0)
    const csv = [
      t.csvHeaders,
      ...rows,
      [t.csvTotal, t.csvColors(colorCounts.length), String(total), '100%'],
    ]
      .map((r) => r.map(esc).join(','))
      .join('\r\n')
    // UTF-8 BOM：没有它 Excel 打开中文必乱码
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${fileName}-${t.fileCsvSuffix}.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  }, [colorCounts, result.palette, fileName, t])

  const set = <K extends keyof PixelOptions>(key: K, value: PixelOptions[K]) =>
    setOpts((o) => ({ ...o, [key]: value }))

  const activePalette =
    opts.palette === 'auto' ? null : PALETTES[opts.palette as Exclude<PaletteId, 'auto'>].colors

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1A1A1A] dark:bg-[#0d0d14] dark:text-zinc-100 transition-colors">
      {/* 顶栏 */}
      <header className="sticky top-0 z-40 border-b border-[#E5E0D8] dark:border-zinc-800/80 bg-[#FAF8F5]/90 dark:bg-[#0d0d14]/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 grid-cols-2 overflow-hidden rounded-lg shadow-md shadow-amber-600/20 dark:shadow-fuchsia-600/20">
              <span className="bg-amber-500 dark:bg-fuchsia-500" />
              <span className="bg-orange-400 dark:bg-cyan-400" />
              <span className="bg-yellow-400 dark:bg-amber-400" />
              <span className="bg-amber-600 dark:bg-lime-400" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-wide text-[#1A1A1A] dark:text-zinc-100">{t.siteName}</h1>
              <p className="text-[11px] tracking-[0.18em] text-[#8B857D] dark:text-zinc-500">{t.siteTagline}</p>
            </div>
          </div>
          <nav className="hidden items-center gap-6 text-sm text-[#6B6560] dark:text-zinc-400 md:flex">
            <a href="#tool" className="transition hover:text-amber-700 dark:hover:text-fuchsia-300">{t.navTool}</a>
            <a href="#features" className="transition hover:text-amber-700 dark:hover:text-fuchsia-300">{t.navFeatures}</a>
            <a href="#faq" className="transition hover:text-amber-700 dark:hover:text-fuchsia-300">{t.navFaq}</a>
            {lang === 'en' && <a href="#guide" className="transition hover:text-amber-700 dark:hover:text-fuchsia-300">{t.navGuide}</a>}
            <a href="https://github.com/hooooolea/pixelweb" target="_blank" rel="noreferrer" className="transition hover:text-amber-700 dark:hover:text-fuchsia-300">GitHub</a>
          </nav>
          <div className="flex items-center gap-3">
            <span className="hidden rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-medium text-amber-800 dark:bg-fuchsia-500/15 dark:text-fuchsia-300 sm:inline">{t.freeBadge}</span>
            <button
              onClick={() => switchLang(lang === 'en' ? 'zh' : 'en')}
              className="rounded-lg border border-[#E5E0D8] px-2.5 py-1.5 text-xs font-medium text-[#6B6560] transition-colors hover:border-amber-500 hover:text-amber-700 dark:border-zinc-700 dark:text-zinc-300 dark:hover:border-fuchsia-500 dark:hover:text-fuchsia-300"
              aria-label={lang === 'en' ? '切换到中文' : 'Switch to English'}
            >
              {t.langToggle}
            </button>
            <button
              onClick={toggleDark}
              className="rounded-lg p-2 text-[#8B857D] hover:text-[#1A1A1A] hover:bg-[#F5F0EB] dark:text-zinc-500 dark:hover:text-zinc-200 dark:hover:bg-zinc-800 transition-colors"
              aria-label={t.themeToggle}
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>


      <section className="mx-auto max-w-7xl px-4 pt-10 pb-2 text-center">
        <h2 className="text-3xl font-bold leading-tight text-[#1A1A1A] dark:text-zinc-50 sm:text-4xl">
          {t.heroPre}<span className="bg-gradient-to-r from-amber-600 to-orange-500 bg-clip-text text-transparent dark:from-fuchsia-400 dark:to-purple-400">{t.heroHighlight}</span>{t.heroPost}
        </h2>
        <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-[#6B6560] dark:text-zinc-400 sm:text-base">
          {t.heroSub}
        </p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <button
            onClick={() => { setMode('image'); document.getElementById('tool')?.scrollIntoView({ behavior: 'smooth' }); setTimeout(() => fileInputRef.current?.click(), 450) }}
            className="rounded-xl bg-gradient-to-r from-amber-600 to-orange-500 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-amber-600/25 transition hover:brightness-110 active:scale-[0.98] dark:from-fuchsia-600 dark:to-purple-500 dark:shadow-fuchsia-600/25"
          >
            {t.heroCta}
          </button>
          <a href="#features" className="rounded-xl border border-[#E5E0D8] bg-white px-5 py-3 text-sm font-medium text-[#6B6560] transition hover:border-amber-400 hover:text-amber-700 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-300">
            {t.heroSecondary}
          </a>
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-xs">
          {t.heroChips.map((s) => (
            <span key={s} className="rounded-full border border-[#E5E0D8] bg-white px-3 py-1.5 text-[#6B6560] dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-400">{s}</span>
          ))}
        </div>

        <ol className="mx-auto mt-6 flex max-w-2xl flex-col items-center justify-center gap-2 text-sm text-[#6B6560] dark:text-zinc-400 sm:flex-row sm:gap-3">
          {t.heroSteps.map((s, i) => (
            <li key={s} className="flex items-center gap-3">
              <span className="rounded-full bg-amber-600/10 px-3.5 py-1.5 font-medium text-amber-800 dark:bg-fuchsia-500/15 dark:text-fuchsia-200">{s}</span>
              {i < 2 && <span className="hidden text-[#C9C0B2] sm:inline">→</span>}
            </li>
          ))}
        </ol>
      </section>

      <main id="tool" className="mx-auto flex max-w-7xl scroll-mt-24 flex-col gap-6 px-4 py-6 lg:grid lg:grid-cols-[320px_1fr] lg:items-start">
        {/* 控制面板 */}
        <aside className="order-2 space-y-5 lg:order-1 lg:sticky lg:top-24">
          <div className="rounded-2xl border border-[#E5E0D8] dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-5 shadow-[0_2px_16px_rgba(120,90,40,0.06)] dark:shadow-none">
            <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-[#6B6560] dark:text-zinc-300">
              {mode === 'image' ? (
                <ImageIcon className="h-4 w-4 text-amber-600 dark:text-fuchsia-400" />
              ) : (
                <Type className="h-4 w-4 text-amber-600 dark:text-fuchsia-400" />
              )}
              {mode === 'image' ? t.panelImage : t.panelText}
            </div>
            <div className="mb-4 flex gap-1 rounded-xl bg-[#F5F0EB] p-1 dark:bg-zinc-800/80">
              <button
                onClick={() => setMode('image')}
                className={`flex-1 rounded-lg py-1.5 text-xs font-medium transition-colors ${
                  mode === 'image'
                    ? 'bg-amber-600 text-white dark:bg-fuchsia-600'
                    : 'bg-[#F5F0EB] text-[#8B857D] dark:bg-zinc-800 dark:text-zinc-500'
                }`}
              >
                {t.modeImage}
              </button>
              <button
                onClick={() => setMode('text')}
                className={`flex-1 rounded-lg py-1.5 text-xs font-medium transition-colors ${
                  mode === 'text'
                    ? 'bg-amber-600 text-white dark:bg-fuchsia-600'
                    : 'bg-[#F5F0EB] text-[#8B857D] dark:bg-zinc-800 dark:text-zinc-500'
                }`}
              >
                {t.modeText}
              </button>
            </div>
            {mode === 'image' ? (
              <>
                <Button
                  variant="outline"
                  className="w-full rounded-lg border-dashed border-[#D4CDC3] dark:border-zinc-700 bg-[#FAF8F5] dark:bg-transparent hover:border-amber-500 dark:hover:border-fuchsia-500 hover:bg-amber-50 dark:hover:bg-fuchsia-500/10 text-[#6B6560] dark:text-zinc-400"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="mr-2 h-4 w-4" />
                  {t.uploadPhoto}
                </Button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f) loadFile(f)
                    e.target.value = ''
                  }}
                />
                <p className="mt-2 truncate text-center text-xs text-[#8B857D] dark:text-zinc-500">
                  {t.currentImage(fileName, isSample)}
                </p>
                <Button
                  variant="ghost"
                  className="mt-1 w-full rounded-lg text-xs text-[#8B857D] hover:bg-[#F5F0EB] hover:text-[#1A1A1A] dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                  onClick={createBlank}
                >
                  <Pencil className="mr-1.5 h-3.5 w-3.5" />
                  {t.newBlank}
                </Button>
                <div className="mt-3 space-y-2.5 border-t border-[#E5E0D8] pt-3 dark:border-zinc-800">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs text-[#6B6560] dark:text-zinc-400">{t.cropRatio}</Label>
                    <Select value={cropRatio} onValueChange={setCropRatio}>
                      <SelectTrigger className="h-8 w-28 rounded-lg border-[#D4CDC3] bg-[#FAF8F5] dark:border-zinc-700 dark:bg-zinc-950">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="rounded-lg border-[#D4CDC3] bg-white dark:border-zinc-700 dark:bg-zinc-900">
                        <SelectItem value="0">{t.cropOriginal}</SelectItem>
                        <SelectItem value="1">{t.cropSquare}</SelectItem>
                        <SelectItem value="1.333">4:3</SelectItem>
                        <SelectItem value="0.75">3:4</SelectItem>
                        <SelectItem value="1.778">16:9</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex items-center justify-between">
                    <Label className="text-xs text-[#6B6560] dark:text-zinc-400">{t.cropDrag}</Label>
                    <Switch checked={cropping} onCheckedChange={(v) => { setCropping(v); if (v) { setEditing(false); setBuilding(false) } if (!v) setCropRect(null) }} />
                  </div>
                  <div className="flex items-center justify-between">
                    <Label className="text-xs text-[#6B6560] dark:text-zinc-400">{t.removeBg}</Label>
                    <Switch checked={removeBg} onCheckedChange={setRemoveBg} />
                  </div>
                  {removeBg && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <Label className="text-xs text-[#6B6560] dark:text-zinc-400">{t.bgTolerance}</Label>
                        <span className="font-mono text-xs text-amber-600 dark:text-fuchsia-400">{bgTolerance}</span>
                      </div>
                      <Slider
                        min={5}
                        max={80}
                        step={1}
                        value={[bgTolerance]}
                        onValueChange={([v]) => setBgTolerance(v)}
                      />
                      <p className="text-[11px] text-[#8B857D] dark:text-zinc-600">{t.bgToleranceHint}</p>
                    </div>
                  )}
                </div>
                {!blank && (
                <div className="mt-3 space-y-2.5 border-t border-[#E5E0D8] pt-3 dark:border-zinc-800">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-medium text-[#6B6560] dark:text-zinc-400">{t.photoAdjust}</Label>
                    {(adjust.brightness !== 0 || adjust.contrast !== 0 || adjust.saturation !== 0) && (
                      <button
                        onClick={() => setAdjust(NO_ADJUST)}
                        className="text-[11px] text-amber-700 hover:underline dark:text-fuchsia-300"
                      >
                        {t.reset}
                      </button>
                    )}
                  </div>
                  {([
                    { key: 'brightness', label: t.brightness },
                    { key: 'contrast', label: t.contrast },
                    { key: 'saturation', label: t.saturation },
                  ] as const).map(({ key, label }) => (
                    <div key={key} className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <Label className="text-xs text-[#6B6560] dark:text-zinc-400">{label}</Label>
                        <span className="font-mono text-xs text-amber-600 dark:text-fuchsia-400">
                          {adjust[key] > 0 ? `+${adjust[key]}` : adjust[key]}
                        </span>
                      </div>
                      <Slider
                        min={-100}
                        max={100}
                        step={1}
                        value={[adjust[key]]}
                        onValueChange={([v]) => setAdjust((a) => ({ ...a, [key]: v }))}
                      />
                    </div>
                  ))}
                  <p className="text-[11px] text-[#8B857D] dark:text-zinc-600">{t.adjustHint}</p>
                </div>
                )}
              </>
            ) : (
              <>
                <textarea
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder={t.textPlaceholder}
                  rows={3}
                  maxLength={200}
                  className="w-full rounded-lg border border-[#D4CDC3] dark:border-zinc-700 bg-[#FAF8F5] dark:bg-zinc-950 px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-current resize-none text-[#1A1A1A] dark:text-zinc-100 placeholder:text-[#8B857D]"
                />
                <div className="mt-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs text-[#6B6560] dark:text-zinc-400">{t.textSize}</Label>
                    <span className="font-mono text-xs text-amber-600 dark:text-fuchsia-400">{textSize}px</span>
                  </div>
                  <Slider
                    min={4}
                    max={32}
                    step={1}
                    value={[textSize]}
                    onValueChange={([v]) => setTextSize(v)}
                  />
                </div>
                <div className="mt-3">
                  <Label className="text-xs text-[#6B6560] dark:text-zinc-400 mb-1.5 block">{t.textColors}</Label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {([
                      { key: 'bw', label: t.textSchemes.bw, preview: ['#000','#888'] },
                      { key: 'rainbow', label: t.textSchemes.rainbow, preview: ['#E74C3C','#F1C40F','#2ECC71','#3498DB'] },
                      { key: 'morandi', label: t.textSchemes.morandi, preview: ['#C2A89E','#A8B5A2','#B8A9C9','#D4A5A5'] },
                      { key: 'contrast', label: t.textSchemes.contrast, preview: ['#FF0000','#00FF00','#0000FF','#FF00FF'] },
                      { key: 'candy', label: t.textSchemes.candy, preview: ['#FFB3BA','#FFDFBA','#BAE1FF','#E8BAFF'] },
                      { key: 'forest', label: t.textSchemes.forest, preview: ['#2D5A27','#4A7C3F','#6B8E4E','#8B9E6B'] },
                    ] as const).map(({ key, label, preview }) => (
                      <button
                        key={key}
                        onClick={() => setTextColors(key)}
                        className={`rounded-md py-1.5 text-[11px] font-medium transition-colors ${
                          textColors === key
                            ? 'bg-amber-600 text-white dark:bg-fuchsia-600'
                            : 'bg-[#F5F0EB] text-[#8B857D] dark:bg-zinc-800 dark:text-zinc-500 hover:bg-[#E5E0D8] dark:hover:bg-zinc-700'
                        }`}
                      >
                        <div className="flex justify-center gap-0.5 mb-0.5">
                          {preview.map((c, i) => (
                            <span key={i} className="h-2 w-2 rounded-full" style={{ backgroundColor: c }} />
                          ))}
                        </div>
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between">
                  <Label className="text-xs text-[#6B6560] dark:text-zinc-400">{t.patternPreview}</Label>
                  <Switch checked={textShowPixel} onCheckedChange={(v) => { setTextShowPixel(v); if (!v) { setEditing(false); setBuilding(false) } }} />
                </div>
              </>
            )}
          </div>

          <div className="space-y-5 rounded-2xl border border-[#E5E0D8] dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-5 shadow-[0_2px_16px_rgba(120,90,40,0.06)] dark:shadow-none">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#6B6560] dark:text-zinc-300">
              <Sparkles className="h-4 w-4 text-amber-600 dark:text-cyan-400" />
              {t.patternSettings}
            </div>

            {isBeadPalette && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs text-[#6B6560] dark:text-zinc-400">{t.beadSize}</Label>
                <span className="text-[11px] text-[#8B857D] dark:text-zinc-600">{t.beadSizeHint}</span>
              </div>
              <div className="flex gap-1 rounded-xl bg-[#F5F0EB] p-1 dark:bg-zinc-800/80">
                {([
                  { id: '5', label: t.bead5 },
                  { id: '2.6', label: t.bead26 },
                ] as const).map(({ id, label }) => (
                  <button
                    key={id}
                    onClick={() => setBeadMm(id)}
                    className={`flex-1 rounded-lg py-1.5 text-xs font-medium transition-colors ${
                      beadMm === id
                        ? 'bg-amber-600 text-white dark:bg-fuchsia-600'
                        : 'bg-[#F5F0EB] text-[#8B857D] dark:bg-zinc-800 dark:text-zinc-500'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            )}

            {mode !== 'text' && (isBeadPalette ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs text-[#6B6560] dark:text-zinc-400">{t.patternSize}</Label>
                <span className="font-mono text-xs text-amber-600 dark:text-fuchsia-400">
                  {t.gridBoards(gridWidth, Math.ceil(gridWidth / boardCells))}
                </span>
              </div>
              <Slider
                min={16}
                max={145}
                step={1}
                value={[gridWidth]}
                onValueChange={([v]) => setGridWidth(v)}
              />
              <div className="grid grid-cols-4 gap-1.5">
                {(beadMm === '5' ? t.presets5 : t.presets26).map(({ n, label, sub }) => (
                  <button
                    key={n}
                    onClick={() => setGridWidth(n)}
                    className={`rounded-md py-1.5 transition-colors ${
                      gridWidth === n
                        ? 'bg-amber-600 text-white dark:bg-fuchsia-600'
                        : 'bg-[#F5F0EB] text-[#8B857D] dark:bg-zinc-800 dark:text-zinc-500'
                    }`}
                  >
                    <span className="block text-[11px] font-medium">{label}</span>
                    <span className="block text-[10px] opacity-80">{sub}</span>
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-[#8B857D] dark:text-zinc-600">
                {t.boardHint(boardCells, beadMm, (result.gridW * Number(beadMm) / 10).toFixed(1), (result.gridH * Number(beadMm) / 10).toFixed(1),
                  gridWidth >= boardCells * 3 ? t.adviceBig : gridWidth <= boardCells ? t.adviceSmall : t.adviceMid)}
              </p>
            </div>
            ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs text-[#6B6560] dark:text-zinc-400">{t.pixelBlock}</Label>
                <span className="font-mono text-xs text-amber-600 dark:text-fuchsia-400">{opts.pixelSize}px</span>
              </div>
              <Slider
                min={2}
                max={64}
                step={1}
                value={[opts.pixelSize]}
                onValueChange={([v]) => set('pixelSize', v)}
              />
              <p className="text-[11px] text-[#8B857D] dark:text-zinc-600">{t.pixelBlockHint}</p>
            </div>
            ))}

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs text-[#6B6560] dark:text-zinc-400">
                  <Palette className="mr-1 inline h-3 w-3" />
                  {t.brand}
                </Label>
              </div>
              <Select value={opts.palette} onValueChange={(v) => {
                const palette = v as PaletteId
                try { localStorage.setItem('doutugongfang-palette-chosen', '1') } catch { /* 忽略 */ }
                setOpts((o) => ({
                  ...o,
                  palette,
                  maxColors: palette === 'auto' ? o.maxColors : Math.min(o.maxColors, PALETTES[palette].colors.length),
                  colorCount: palette === 'auto' && mode === 'image' ? estimateColorCount(source) : o.colorCount,
                }))
              }}>
                <SelectTrigger className="rounded-lg border-[#D4CDC3] dark:border-zinc-700 bg-[#FAF8F5] dark:bg-zinc-950">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-lg border-[#D4CDC3] dark:border-zinc-700 bg-white dark:bg-zinc-900">
                  {PALETTE_ORDER.map((id) => (
                    <SelectItem key={id} value={id}>
                      {id === 'auto'
                        ? t.paletteAuto
                        : `${t.paletteNames[id]} (${PALETTES[id].colors.length})`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {activePalette && (
                <div className="flex flex-wrap items-center gap-1 pt-1">
                  {activePalette.slice(0, 48).map((c, i) => (
                    <span
                      key={i}
                      className="h-4 w-4 rounded-sm border border-black/20 dark:border-black/40"
                      style={{ backgroundColor: `rgb(${c.color[0]},${c.color[1]},${c.color[2]})` }}
                      title={`${c.name}${c.code ? ` · ${c.code}` : ''}`}
                    />
                  ))}
                  {activePalette.length > 48 && (
                    <span className="text-[11px] text-[#8B857D] dark:text-zinc-500">{t.colorsTotal(activePalette.length)}</span>
                  )}
                </div>
              )}
            </div>

            {opts.palette === 'auto' ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-xs text-[#6B6560] dark:text-zinc-400">{t.colorCount}</Label>
                  <span className="font-mono text-xs text-amber-600 dark:text-fuchsia-400">{t.colorCountValue(opts.colorCount)}</span>
                </div>
                <Slider
                  min={2}
                  max={mode === 'text' ? 8 : 32}
                  step={1}
                  value={[Math.min(opts.colorCount, mode === 'text' ? 8 : 32)]}
                  onValueChange={([v]) => set('colorCount', v)}
                />
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-xs text-[#6B6560] dark:text-zinc-400">{t.maxColors}</Label>
                  <span className="font-mono text-xs text-amber-600 dark:text-fuchsia-400">
                    {opts.maxColors > 0 ? t.colorCountValue(opts.maxColors) : t.maxColorsAll}
                  </span>
                </div>
                <Slider
                  min={0}
                  max={PALETTES[opts.palette as Exclude<PaletteId, 'auto'>].colors.length}
                  step={1}
                  value={[opts.maxColors]}
                  onValueChange={([v]) => set('maxColors', v)}
                />
                <p className="text-[11px] text-[#8B857D] dark:text-zinc-600">
                  {opts.maxColors > 0 ? t.maxColorsHint(opts.maxColors) : t.maxColorsNone}
                </p>
              </div>
            )}

            {mode !== 'text' && !isBeadPalette && (
            <div className="flex items-center justify-between border-t border-[#E5E0D8] dark:border-zinc-800 pt-4">
              <Label className="flex items-center gap-1.5 text-xs text-[#6B6560] dark:text-zinc-400">
                <Waves className="h-3 w-3" />
                {t.dither}
              </Label>
              <Switch checked={opts.dither} onCheckedChange={(v) => set('dither', v)} />
            </div>
            )}

            <div className="flex items-center justify-between">
              <Label className="flex items-center gap-1.5 text-xs text-[#6B6560] dark:text-zinc-400">
                <Grid3X3 className="h-3 w-3" />
                {t.gridLines}
              </Label>
              <Switch checked={opts.grid} onCheckedChange={(v) => set('grid', v)} />
            </div>

            <div className="flex items-center justify-between">
              <Label className="flex items-center gap-1.5 text-xs text-[#6B6560] dark:text-zinc-400">
                <Hash className="h-3 w-3" />
                {t.symbols}
              </Label>
              <Switch checked={opts.symbols} onCheckedChange={(v) => set('symbols', v)} />
            </div>

            {isBeadPalette && (
              <div className="flex items-center justify-between">
                <Label className="flex items-center gap-1.5 text-xs text-[#6B6560] dark:text-zinc-400">
                  <LayoutGrid className="h-3 w-3" />
                  {t.boardLines}
                </Label>
                <Switch checked={opts.boardGrid} onCheckedChange={(v) => set('boardGrid', v)} />
              </div>
            )}

            <div className="flex items-center justify-between">
              <Label className="flex items-center gap-1.5 text-xs text-[#6B6560] dark:text-zinc-400">
                <FlipHorizontal2 className="h-3 w-3" />
                {t.mirror}
              </Label>
              <Switch checked={opts.mirror} onCheckedChange={(v) => set('mirror', v)} />
            </div>
            {opts.mirror && (
              <p className="-mt-3 text-[11px] text-[#8B857D] dark:text-zinc-600">
                {t.mirrorHint}
              </p>
            )}

            <div className="flex items-center justify-between">
              <Label className="flex items-center gap-1.5 text-xs text-[#6B6560] dark:text-zinc-400">
                <Eraser className="h-3 w-3" />
                {t.cleanup}
              </Label>
              <Switch checked={opts.cleanup} onCheckedChange={(v) => set('cleanup', v)} />
            </div>
          </div>

          <div className="space-y-3 rounded-2xl border border-[#E5E0D8] dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-5 shadow-[0_2px_16px_rgba(120,90,40,0.06)] dark:shadow-none">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#6B6560] dark:text-zinc-300">
              <Download className="h-4 w-4 text-amber-600 dark:text-lime-400" />
              {t.download}
            </div>
            <div className="flex gap-2">
              <Select value={exportScale} onValueChange={setExportScale}>
                <SelectTrigger className="w-24 rounded-lg border-[#D4CDC3] dark:border-zinc-700 bg-[#FAF8F5] dark:bg-zinc-950">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-lg border-[#D4CDC3] dark:border-zinc-700 bg-white dark:bg-zinc-900">
                  <SelectItem value="1">1x</SelectItem>
                  <SelectItem value="2">2x</SelectItem>
                  <SelectItem value="4">4x</SelectItem>
                </SelectContent>
              </Select>
              <Button
                className="flex-1 rounded-lg bg-gradient-to-r from-amber-600 to-orange-500 font-semibold text-white shadow-md shadow-amber-600/25 transition hover:brightness-110 active:scale-[0.98] dark:from-fuchsia-600 dark:to-purple-500 dark:shadow-fuchsia-600/25"
                onClick={download}
              >
                <Download className="mr-2 h-4 w-4" />
                {t.downloadImage}
              </Button>
            </div>
            {isBeadPalette && (
              <Button
                variant="outline"
                className="w-full rounded-lg border-amber-600/40 text-amber-700 hover:bg-amber-50 dark:border-fuchsia-500/40 dark:text-fuchsia-300 dark:hover:bg-fuchsia-500/10"
                onClick={downloadChart}
              >
                <LayoutGrid className="mr-2 h-4 w-4" />
                {t.downloadChart}
              </Button>
            )}
            {isBeadPalette && (
              <Button
                variant="outline"
                className="w-full rounded-lg border-[#D4CDC3] text-[#6B6560] hover:bg-[#F5F0EB] dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                onClick={downloadPdf}
              >
                <Download className="mr-2 h-4 w-4" />
                {t.downloadPdf}
              </Button>
            )}
            {isBeadPalette && (
              <Button
                variant="outline"
                className="w-full rounded-lg border-[#D4CDC3] text-[#6B6560] hover:bg-[#F5F0EB] dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                onClick={downloadCsv}
              >
                <Download className="mr-2 h-4 w-4" />
                {t.downloadCsv}
              </Button>
            )}
            <Button
              variant="ghost"
              className="w-full rounded-lg text-[#8B857D] dark:text-zinc-500 hover:text-[#1A1A1A] dark:hover:text-zinc-200 hover:bg-[#F5F0EB] dark:hover:bg-zinc-800"
              onClick={() => {
                try { localStorage.removeItem('doutugongfang-palette-chosen') } catch { /* 忽略 */ }
                setOpts({ ...DEFAULTS, palette: lang === 'en' ? 'perler' : 'mard' })
                setGridWidth(58)
                setCropRatio('0')
                setRemoveBg(false)
                setBgTolerance(32)
                setAdjust(NO_ADJUST)
                setBeadMm('5')
                setHighlightIdx(null)
                setTextSize(14)
                setTextColors('bw')
                setTextShowPixel(false)
                setExportScale('1')
              }}
            >
              <RefreshCw className="mr-2 h-3 w-3" />
              {t.restoreDefaults}
            </Button>
          </div>

          {colorCounts.length > 0 && (() => {
            const isAuto = opts.palette === 'auto'
            const palette = isAuto ? colorCounts.map(c => ({ name: '', color: c.color, code: undefined })) : PALETTES[opts.palette as Exclude<PaletteId, 'auto'>].colors
            const subs = substitutions
            const paletteByKey = new Map(palette.map(c => [`${c.color[0]},${c.color[1]},${c.color[2]}`, c]))
            return (
            <div className="rounded-2xl border border-[#E5E0D8] dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-5 shadow-[0_2px_16px_rgba(120,90,40,0.06)] dark:shadow-none">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#6B6560] dark:text-zinc-300 mb-3">
                {isAuto ? t.colorStats : t.shoppingList}
                <span className="ml-auto text-xs font-normal text-[#8B857D] dark:text-zinc-500">
                  {t.beadsSummary(colorCounts.reduce((s, c) => s + c.count, 0), colorCounts.length)}
                </span>
              </div>
              <p className="mb-2 text-[11px] text-[#8B857D] dark:text-zinc-600">{t.highlightHint}</p>
              <div className="space-y-1.5 max-h-56 overflow-y-auto">
                {colorCounts.map((bc, i) => {
                  const key = `${bc.color[0]},${bc.color[1]},${bc.color[2]}`
                  const sub = subs.get(key)
                  const paletteColor = paletteByKey.get(key)
                  const paletteIdx = result.palette.findIndex(
                    (c) => c.color[0] === bc.color[0] && c.color[1] === bc.color[1] && c.color[2] === bc.color[2],
                  )
                  const isHighlighted = highlightIdx !== null && highlightIdx === paletteIdx
                  return (
                  <button
                    key={i}
                    onClick={() => {
                      if (building) return
                      setHighlightIdx(isHighlighted ? null : paletteIdx)
                    }}
                    className={`flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left text-xs transition-colors ${
                      isHighlighted
                        ? 'bg-amber-100 ring-1 ring-amber-500 dark:bg-fuchsia-500/15 dark:ring-fuchsia-400'
                        : 'hover:bg-[#F5F0EB] dark:hover:bg-zinc-800'
                    }`}
                  >
                    <span
                      className="h-4 w-4 rounded-sm border border-black/10 dark:border-white/10 shrink-0"
                      style={{ backgroundColor: `rgb(${bc.color[0]},${bc.color[1]},${bc.color[2]})` }}
                      title={paletteColor?.name}
                    />
                    <span className="text-[#6B6560] dark:text-zinc-400 w-7 text-right font-mono">{bc.count}</span>
                    <span className="text-[#8B857D] dark:text-zinc-500">{bc.percentage}%</span>
                    {paletteColor?.code && (
                      <span className="text-[10px] text-amber-600 dark:text-fuchsia-400 font-mono">{paletteColor.code}</span>
                    )}
                    {sub && (
                      <span className="ml-auto text-[#8B857D] dark:text-zinc-600 flex items-center gap-1">
                        {t.substitute}
                        <span
                          className="h-3 w-3 rounded-sm border border-black/10 dark:border-white/10 inline-block"
                          style={{ backgroundColor: `rgb(${sub[0]},${sub[1]},${sub[2]})` }}
                        />
                      </span>
                    )}
                  </button>
                  )
                })}
              </div>
            </div>
            )
          })()}
        </aside>

        {/* 预览区 */}
        <section
          className={`relative order-1 flex min-h-[420px] items-center justify-center overflow-hidden rounded-2xl border transition-colors lg:order-2 lg:sticky lg:top-24 lg:min-h-[calc(100vh-8rem)] ${
            dragOver
              ? 'border-amber-500 dark:border-fuchsia-500 bg-amber-50 dark:bg-fuchsia-500/10 ring-4 ring-amber-500/20'
              : 'border-[#E5E0D8] dark:border-zinc-800 bg-[#F5F0EB] dark:bg-[#12121c] shadow-[inset_0_2px_24px_rgba(120,90,40,0.08)] dark:shadow-none'
          } ${editing || building ? 'pb-64' : ''}`}
          onDragOver={(e) => {
            e.preventDefault()
            setDragOver(true)
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
        >
          <div
            className="absolute inset-0 opacity-[0.15] dark:opacity-[0.35]"
            style={{
              backgroundImage:
                'repeating-conic-gradient(#E5E0D8 0% 25%, #F5F0EB 0% 50%)',
              backgroundSize: '24px 24px',
            }}
          />
          {(
            <canvas
              ref={canvasRef}
              className={`relative z-10 m-6 max-h-[70vh] max-w-[calc(100%-3rem)] select-none rounded-md shadow-[0_12px_40px_rgba(60,40,10,0.25)] ring-1 ring-black/10 dark:shadow-[0_12px_40px_rgba(0,0,0,0.6)] dark:ring-white/10 ${editing ? 'cursor-crosshair' : ''}`}
              style={{ imageRendering: 'pixelated', touchAction: editing || building || cropping ? 'none' : 'auto' }}
              onMouseDown={(e) => canvasPress(e.currentTarget, e.clientX, e.clientY)}
              onMouseMove={(e) => canvasDrag(e.currentTarget, e.clientX, e.clientY)}
              onMouseUp={canvasRelease}
              onMouseLeave={() => { setHoverCell(null); if (mode === 'image') setShowOriginal(false) }}
              onTouchStart={(e) => { const t0 = e.touches[0]; if (t0) canvasPress(e.currentTarget, t0.clientX, t0.clientY) }}
              onTouchMove={(e) => { const t0 = e.touches[0]; if (t0 && (editing || building || cropping)) { e.preventDefault(); canvasDrag(e.currentTarget, t0.clientX, t0.clientY) } }}
              onTouchEnd={canvasRelease}
              onTouchCancel={canvasRelease}
            />
          )}

          <button
            onClick={toggleEditing}
            className={`absolute left-3 top-3 z-20 flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium shadow-sm transition ${
              editing
                ? 'border-amber-600 bg-amber-600 text-white dark:border-fuchsia-500 dark:bg-fuchsia-600'
                : 'border-[#D4CDC3] bg-white/90 text-[#6B6560] hover:border-amber-500 hover:text-amber-700 dark:border-zinc-700 dark:bg-zinc-950/90 dark:text-zinc-300 dark:hover:border-fuchsia-500 dark:hover:text-fuchsia-300'
            }`}
          >
            <Pencil className="h-3.5 w-3.5" />
            {editing ? t.editDone : editedCells ? t.editModified : t.editStart}
          </button>

          <button
            onClick={toggleBuilding}
            className={`absolute left-3 top-14 z-20 flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium shadow-sm transition ${
              building
                ? 'border-green-600 bg-green-600 text-white dark:border-green-500 dark:bg-green-600'
                : 'border-[#D4CDC3] bg-white/90 text-[#6B6560] hover:border-green-500 hover:text-green-700 dark:border-zinc-700 dark:bg-zinc-950/90 dark:text-zinc-300 dark:hover:border-green-500 dark:hover:text-green-300'
            }`}
          >
            <Play className="h-3.5 w-3.5" />
            {building ? t.buildExit : buildStats.done > 0 ? t.buildStartPct(Math.round((buildStats.done / Math.max(1, buildStats.total)) * 100)) : t.buildStart}
          </button>

          {highlightIdx !== null && !building && (
            <button
              onClick={() => setHighlightIdx(null)}
              className="absolute right-3 top-3 z-20 flex items-center gap-1.5 rounded-full border border-amber-500 bg-amber-100 px-3 py-1.5 text-xs font-medium text-amber-800 shadow-sm dark:border-fuchsia-400 dark:bg-fuchsia-500/20 dark:text-fuchsia-200"
            >
              <span
                className="h-3.5 w-3.5 rounded-sm border border-black/15"
                style={{ backgroundColor: result.palette[highlightIdx] ? `rgb(${result.palette[highlightIdx].color[0]},${result.palette[highlightIdx].color[1]},${result.palette[highlightIdx].color[2]})` : 'transparent' }}
              />
              {t.onlyShowing(result.palette[highlightIdx]?.code ?? result.palette[highlightIdx]?.name ?? '')}
              <X className="h-3.5 w-3.5" />
            </button>
          )}

          {editNotice && (
            <div className="absolute left-1/2 top-3 z-30 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#1A1A1A]/85 px-4 py-1.5 text-xs text-white shadow dark:bg-white/90 dark:text-zinc-900">
              {editNotice}
            </div>
          )}

          {building && buildIdx !== null && (
            <div className="absolute inset-x-3 bottom-3 z-20 rounded-2xl border border-[#E5E0D8] bg-white/95 p-3 shadow-lg backdrop-blur dark:border-zinc-700 dark:bg-zinc-950/95">
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex items-center gap-2 text-sm font-semibold text-[#1A1A1A] dark:text-zinc-100">
                  <span
                    className="h-5 w-5 rounded-md border border-black/15 dark:border-white/20"
                    style={{ backgroundColor: `rgb(${result.palette[buildIdx].color[0]},${result.palette[buildIdx].color[1]},${result.palette[buildIdx].color[2]})` }}
                  />
                  {t.currentColor(result.palette[buildIdx]?.code ?? result.palette[buildIdx]?.name ?? '')}
                </span>
                <span className="text-xs text-[#6B6560] dark:text-zinc-400">
                  {t.thisColor(buildStats.doneByColor.get(buildIdx) ?? 0, buildQueue.find((q) => q.idx === buildIdx)?.count ?? 0)}
                </span>
                <span className="ml-auto font-mono text-xs text-[#8B857D] dark:text-zinc-500">
                  {hoverCell ? t.colRow(hoverCell.x + 1, hoverCell.y + 1) : t.colRowEmpty}
                </span>
              </div>
              <div className="mt-2.5 flex items-center gap-2">
                <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#F5F0EB] dark:bg-zinc-800">
                  <div
                    className="h-full rounded-full bg-green-500 transition-all"
                    style={{ width: `${buildStats.total ? (buildStats.done / buildStats.total) * 100 : 0}%` }}
                  />
                </div>
                <span className="text-xs font-medium text-[#6B6560] dark:text-zinc-300">
                  {t.beadsProgress(buildStats.done, buildStats.total, buildStats.total ? Math.round((buildStats.done / buildStats.total) * 100) : 0)}
                </span>
              </div>
              <div className="mt-2.5 flex max-h-24 flex-wrap gap-1.5 overflow-y-auto pr-1">
                {buildQueue.map((q) => {
                  const doneN = buildStats.doneByColor.get(q.idx) ?? 0
                  const complete = doneN >= q.count
                  const c = result.palette[q.idx]
                  const lum = c.color[0] * 0.299 + c.color[1] * 0.587 + c.color[2] * 0.114
                  return (
                    <button
                      key={q.idx}
                      onClick={() => setBuildColorIdx(q.idx)}
                      title={`${c.code ?? c.name} ${doneN}/${q.count}`}
                      className={`flex h-8 min-w-11 items-center justify-center gap-0.5 rounded-md border px-1 text-[10px] font-medium transition ${
                        q.idx === buildIdx
                          ? 'border-transparent ring-2 ring-green-600 ring-offset-1 dark:ring-green-400 dark:ring-offset-zinc-950'
                          : 'border-black/15 hover:scale-105 dark:border-white/15'
                      } ${complete ? 'opacity-45' : ''}`}
                      style={{
                        backgroundColor: `rgb(${c.color[0]},${c.color[1]},${c.color[2]})`,
                        color: lum > 150 ? 'rgba(0,0,0,0.7)' : 'rgba(255,255,255,0.92)',
                      }}
                    >
                      {complete && <Check className="h-3 w-3" />}
                      {c.label ?? c.code ?? q.idx + 1}
                    </button>
                  )
                })}
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <button
                  onClick={() => {
                    const i = buildQueue.findIndex((q) => q.idx === buildIdx)
                    const prev = buildQueue[(i - 1 + buildQueue.length) % buildQueue.length]
                    if (prev) setBuildColorIdx(prev.idx)
                  }}
                  className="flex items-center gap-0.5 rounded-lg bg-[#F5F0EB] px-2.5 py-1.5 text-xs font-medium text-[#6B6560] hover:bg-[#E5E0D8] dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />{t.prevColor}
                </button>
                <button
                  onClick={() => {
                    const i = buildQueue.findIndex((q) => q.idx === buildIdx)
                    const next = buildQueue.slice(i + 1).find((q) => (buildStats.doneByColor.get(q.idx) ?? 0) < q.count)
                      ?? buildQueue[(i + 1) % buildQueue.length]
                    if (next) setBuildColorIdx(next.idx)
                  }}
                  className="flex items-center gap-0.5 rounded-lg bg-[#F5F0EB] px-2.5 py-1.5 text-xs font-medium text-[#6B6560] hover:bg-[#E5E0D8] dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                >
                  {t.nextColor}<ChevronRight className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={() => {
                    const next = new Uint8Array(doneMask)
                    for (let i = 0; i < effectiveCells.length; i++)
                      if (effectiveCells[i] === buildIdx) next[i] = 1
                    saveBuild(next, buildIdx)
                  }}
                  className="flex items-center gap-1 rounded-lg bg-green-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-green-500"
                >
                  <Check className="h-3.5 w-3.5" />{t.colorDone}
                </button>
                <button
                  onClick={() => saveBuild(new Uint8Array(effectiveCells.length), buildIdx)}
                  className="ml-auto rounded-lg px-2.5 py-1.5 text-xs text-[#8B857D] hover:bg-[#F5F0EB] hover:text-[#1A1A1A] dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                >
                  {t.resetProgress}
                </button>
              </div>
              <p className="mt-2 text-[11px] text-[#8B857D] dark:text-zinc-500">
                {t.buildHint}
              </p>
            </div>
          )}

          {editing && (
            <div className="absolute inset-x-3 bottom-3 z-20 rounded-2xl border border-[#E5E0D8] bg-white/95 p-3 shadow-lg backdrop-blur dark:border-zinc-700 dark:bg-zinc-950/95">
              <div className="flex flex-wrap items-center gap-1.5">
                {([
                  { id: 'brush', label: t.tools.brush, Icon: Paintbrush },
                  { id: 'eraser', label: t.tools.eraser, Icon: Eraser },
                  { id: 'fill', label: t.tools.fill, Icon: PaintBucket },
                  { id: 'picker', label: t.tools.picker, Icon: Pipette },
                ] as const).map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    onClick={() => setTool(id)}
                    className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      tool === id
                        ? 'bg-amber-600 text-white dark:bg-fuchsia-600'
                        : 'bg-[#F5F0EB] text-[#8B857D] hover:bg-[#E5E0D8] dark:bg-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-700'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {label}
                  </button>
                ))}
                <span className="mx-1 h-5 w-px bg-[#E5E0D8] dark:bg-zinc-700" />
                <button
                  onClick={undo}
                  disabled={!past.length}
                  title={t.undoTitle}
                  className="flex items-center gap-1 rounded-lg bg-[#F5F0EB] px-2.5 py-1.5 text-xs font-medium text-[#8B857D] transition-colors hover:bg-[#E5E0D8] disabled:cursor-not-allowed disabled:opacity-40 dark:bg-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-700"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                  {t.undo}
                </button>
                <button
                  onClick={redo}
                  disabled={!future.length}
                  title={t.redoTitle}
                  className="flex items-center gap-1 rounded-lg bg-[#F5F0EB] px-2.5 py-1.5 text-xs font-medium text-[#8B857D] transition-colors hover:bg-[#E5E0D8] disabled:cursor-not-allowed disabled:opacity-40 dark:bg-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-700"
                >
                  <Redo2 className="h-3.5 w-3.5" />
                  {t.redo}
                </button>
                <button
                  onClick={() => setReplaceArmed((v) => !v)}
                  title={t.replaceTitle}
                  className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    replaceArmed
                      ? 'bg-amber-600 text-white dark:bg-fuchsia-600'
                      : 'bg-[#F5F0EB] text-[#8B857D] hover:bg-[#E5E0D8] dark:bg-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-700'
                  }`}
                >
                  <Replace className="h-3.5 w-3.5" />
                  {replaceArmed ? t.replaceArmed : t.replaceAll}
                </button>
                <span className="ml-auto flex items-center gap-2 text-xs text-[#6B6560] dark:text-zinc-400">
                  <span
                    className="h-4 w-4 rounded-sm border border-black/15 dark:border-white/20"
                    style={{
                      backgroundColor: result.palette[currentIdx]
                        ? `rgb(${result.palette[currentIdx].color[0]},${result.palette[currentIdx].color[1]},${result.palette[currentIdx].color[2]})`
                        : 'transparent',
                    }}
                  />
                  <span className="font-mono">
                    {result.palette[currentIdx]?.code ?? result.palette[currentIdx]?.name ?? ''}
                  </span>
                  <span className="font-mono text-[#8B857D] dark:text-zinc-500">
                    {hoverCell ? t.colRow(hoverCell.x + 1, hoverCell.y + 1) : t.colRowEmpty}
                  </span>
                </span>
              </div>
              <div className="mt-2.5 grid max-h-32 grid-cols-[repeat(auto-fill,minmax(32px,1fr))] gap-1 overflow-y-auto pr-1">
                {result.palette.map((c, i) => {
                  const lum = c.color[0] * 0.299 + c.color[1] * 0.587 + c.color[2] * 0.114
                  return (
                    <button
                      key={i}
                      title={`${c.code ? `${c.code} · ` : ''}${c.name}`}
                      onClick={() => {
                        if (replaceArmed) {
                          setReplaceArmed(false)
                          if (i !== currentIdx) {
                            const next = new Int16Array(effectiveCells)
                            let changed = false
                            for (let p = 0; p < next.length; p++)
                              if (next[p] === currentIdx) { next[p] = i; changed = true }
                            if (changed) {
                              pushHistory(effectiveCells)
                              setEditedCells(next)
                            }
                          }
                          setCurrentColorIdx(i)
                          return
                        }
                        setCurrentColorIdx(i)
                        if (tool === 'eraser' || tool === 'picker') setTool('brush')
                      }}
                      className={`h-7 rounded-md border text-[9px] font-medium leading-none transition ${
                        i === currentIdx
                          ? 'border-transparent ring-2 ring-amber-600 ring-offset-1 dark:ring-fuchsia-400 dark:ring-offset-zinc-950'
                          : 'border-black/15 hover:scale-105 dark:border-white/15'
                      }`}
                      style={{
                        backgroundColor: `rgb(${c.color[0]},${c.color[1]},${c.color[2]})`,
                        color: lum > 150 ? 'rgba(0,0,0,0.65)' : 'rgba(255,255,255,0.9)',
                      }}
                    >
                      {c.label ?? c.code ?? i + 1}
                    </button>
                  )
                })}
              </div>
              <p className="mt-2 text-[11px] text-[#8B857D] dark:text-zinc-500">
                {t.editHint}
              </p>
            </div>
          )}

          {mode === 'image' && !editing && !building && (
          <div className="absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full border border-[#D4CDC3] dark:border-zinc-700 bg-white/90 dark:bg-zinc-950/90 px-4 py-1.5 text-xs text-[#6B6560] dark:text-zinc-400 shadow-sm">
            <Eye className="h-3.5 w-3.5" />
            {showOriginal ? t.original : t.holdOriginal}
          </div>
          )}

          {dragOver && (
            <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center">
              <p className="font-mono text-lg font-bold text-amber-600 dark:text-fuchsia-300">{t.dropHere}</p>
            </div>
          )}
        </section>
      </main>


      <section id="features" className="mx-auto max-w-7xl scroll-mt-24 px-4 py-12">
        <h3 className="text-center text-2xl font-bold text-[#1A1A1A] dark:text-zinc-50">{t.featuresTitle}</h3>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {t.features.map((f) => (
            <div key={f.title} className="rounded-2xl border border-[#E5E0D8] bg-white p-5 shadow-[0_2px_16px_rgba(120,90,40,0.06)] dark:border-zinc-800 dark:bg-zinc-900/60 dark:shadow-none">
              <h4 className="font-semibold text-[#1A1A1A] dark:text-zinc-100">{f.title}</h4>
              <p className="mt-2 text-sm leading-relaxed text-[#6B6560] dark:text-zinc-400">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="faq" className="mx-auto max-w-3xl scroll-mt-24 px-4 pb-14">
        <h3 className="text-center text-2xl font-bold text-[#1A1A1A] dark:text-zinc-50">{t.faqTitle}</h3>
        <div className="mt-8 space-y-3">
          {t.faqs.map((item) => (
            <details key={item.q} className="group rounded-2xl border border-[#E5E0D8] bg-white px-5 py-4 dark:border-zinc-800 dark:bg-zinc-900/60">
              <summary className="cursor-pointer list-none font-medium text-[#1A1A1A] dark:text-zinc-100">{item.q}</summary>
              <p className="mt-2 text-sm leading-relaxed text-[#6B6560] dark:text-zinc-400">{item.a}</p>
            </details>
          ))}
        </div>
      </section>

      {lang === 'en' && (
        <section id="guide" className="mx-auto max-w-3xl scroll-mt-24 px-4 pb-14">
          <h3 className="text-center text-2xl font-bold text-[#1A1A1A] dark:text-zinc-50">{t.guideTitle}</h3>
          <div className="mt-8 space-y-8">
            {t.guide.map((g) => (
              <article key={g.h}>
                <h4 className="text-lg font-semibold text-[#1A1A1A] dark:text-zinc-100">{g.h}</h4>
                {g.ps.map((p, i) => (
                  <p key={i} className="mt-2 text-sm leading-relaxed text-[#6B6560] dark:text-zinc-400">{p}</p>
                ))}
              </article>
            ))}
          </div>
        </section>
      )}

      <section id="about" className="mx-auto max-w-3xl scroll-mt-24 px-4 pb-10">
        <h3 className="text-center text-2xl font-bold text-[#1A1A1A] dark:text-zinc-50">{t.aboutTitle}</h3>
        {t.about.map((p, i) => (
          <p key={i} className="mt-3 text-sm leading-relaxed text-[#6B6560] dark:text-zinc-400">{p}</p>
        ))}
      </section>

      <section id="privacy" className="mx-auto max-w-3xl scroll-mt-24 px-4 pb-10">
        <h3 className="text-center text-2xl font-bold text-[#1A1A1A] dark:text-zinc-50">{t.privacyTitle}</h3>
        <div className="mt-6 space-y-5">
          {t.privacy.map((item) => (
            <div key={item.h}>
              <h4 className="font-semibold text-[#1A1A1A] dark:text-zinc-100">{item.h}</h4>
              <p className="mt-1.5 text-sm leading-relaxed text-[#6B6560] dark:text-zinc-400">{item.p}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="contact" className="mx-auto max-w-3xl scroll-mt-24 px-4 pb-14">
        <h3 className="text-center text-2xl font-bold text-[#1A1A1A] dark:text-zinc-50">{t.contactTitle}</h3>
        {t.contact.map((p, i) => (
          <p key={i} className="mt-3 text-sm leading-relaxed text-[#6B6560] dark:text-zinc-400">{p}</p>
        ))}
      </section>

      {isBeadPalette && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[#E5E0D8] bg-white/95 p-3 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/95 lg:hidden">
          <button
            onClick={downloadChart}
            className="w-full rounded-xl bg-gradient-to-r from-amber-600 to-orange-500 py-3 text-sm font-semibold text-white shadow-lg shadow-amber-600/25 active:scale-[0.99] dark:from-fuchsia-600 dark:to-purple-500"
          >
            {t.downloadChart}
          </button>
        </div>
      )}
      <footer className="border-t border-[#E5E0D8] dark:border-zinc-800/80 py-6 pb-24 lg:pb-6 text-center text-xs text-[#8B857D] dark:text-zinc-600 space-y-1">
        <p>{t.footerLine}</p>
        <p>
          {t.footerContact}<a href="mailto:ejuer_z@163.com" className="text-[#6B6560] dark:text-zinc-500 hover:text-amber-600 dark:hover:text-fuchsia-400 transition-colors">ejuer_z@163.com</a>
          <span className="mx-2">·</span>
          <button
            className="text-[#6B6560] transition-colors hover:text-amber-600 dark:text-zinc-500 dark:hover:text-fuchsia-400"
            onClick={async () => {
              const shareData = { title: t.shareTitle, text: t.shareText, url: `https://ejuerz.com/pixelweb/?lang=${lang}` }
              if (navigator.share) { try { await navigator.share(shareData) } catch { /* 用户取消 */ } }
              else { await navigator.clipboard.writeText(shareData.url); alert(t.linkCopied) }
            }}
          >
            {t.share}
          </button>
          <span className="mx-2">·</span>
          <a href="https://ejuerz.com" className="text-[#6B6560] dark:text-zinc-500 hover:text-amber-600 dark:hover:text-fuchsia-400 transition-colors">ejuerz.com</a>
        </p>
        <p>
          <a href="#about" className="text-[#6B6560] transition-colors hover:text-amber-600 dark:text-zinc-500 dark:hover:text-fuchsia-400">{t.footerAbout}</a>
          <span className="mx-2">·</span>
          <a href="#privacy" className="text-[#6B6560] transition-colors hover:text-amber-600 dark:text-zinc-500 dark:hover:text-fuchsia-400">{t.footerPrivacy}</a>
          <span className="mx-2">·</span>
          <a href="#contact" className="text-[#6B6560] transition-colors hover:text-amber-600 dark:text-zinc-500 dark:hover:text-fuchsia-400">{t.footerContactLink}</a>
          {lang === 'en' && (
            <>
              <span className="mx-2">·</span>
              <a href="#guide" className="text-[#6B6560] transition-colors hover:text-amber-600 dark:text-zinc-500 dark:hover:text-fuchsia-400">{t.footerGuide}</a>
            </>
          )}
        </p>
      </footer>
    </div>
  )
}
