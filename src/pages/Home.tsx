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
  Download,
  Eraser,
  Eye,
  FlipHorizontal2,
  Grid3X3,
  Hash,
  LayoutGrid,
  Moon,
  Palette,
  RefreshCw,
  ImageIcon,
  Sparkles,
  Type,
  Sun,
  Upload,
  Waves,
} from 'lucide-react'
import { canvasesToPdf } from '@/lib/pdf'
import {
  createSampleImage,
  cropToRatio,
  estimateColorCount,
  getSubstitutions,
  pixelate,
  removeBackground,
  PALETTES,
  type PaletteId,
  type PixelOptions,
} from '@/lib/pixel'

const PALETTE_OPTIONS: { id: PaletteId; name: string }[] = [
  { id: 'auto', name: '自动提取' },
  { id: 'mard', name: `${PALETTES.mard.name}（${PALETTES.mard.colors.length} 色）` },
  { id: 'gameboy', name: PALETTES.gameboy.name },
  { id: 'nes', name: PALETTES.nes.name },
  { id: 'gray', name: PALETTES.gray.name },
  { id: 'sepia', name: PALETTES.sepia.name },
  { id: 'vaporwave', name: PALETTES.vaporwave.name },
  { id: 'perler', name: PALETTES.perler.name },
]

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
  const [uploaded, setUploaded] = useState<{ img: HTMLImageElement; name: string } | null>(null)
  const [opts, setOpts] = useState<PixelOptions>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('doutugongfang-opts') ?? 'null')
      if (saved && typeof saved === 'object') {
        const merged = { ...DEFAULTS, ...saved }
        const ids: PaletteId[] = ['auto', 'mard', 'gameboy', 'nes', 'gray', 'sepia', 'vaporwave', 'perler']
        if (!ids.includes(merged.palette)) merged.palette = DEFAULTS.palette
        const clamp = (v: unknown, lo: number, hi: number, d: number) =>
          typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d
        merged.pixelSize = clamp(merged.pixelSize, 1, 128, DEFAULTS.pixelSize)
        merged.colorCount = clamp(merged.colorCount, 2, 32, DEFAULTS.colorCount)
        merged.maxColors = clamp(merged.maxColors, 0, 290, DEFAULTS.maxColors)
        for (const k of ['dither', 'grid', 'boardGrid', 'symbols', 'mirror', 'cleanup'] as const)
          if (typeof merged[k] !== 'boolean') merged[k] = DEFAULTS[k]
        return merged
      }
    } catch { /* 忽略损坏的本地设置 */ }
    return { ...DEFAULTS, colorCount: estimateColorCount(sampleImage) }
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
  const [cropRect, setCropRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null)
  const [cropping, setCropping] = useState(false)
  const dragStartRef = useRef<{ x: number; y: number } | null>(null)


  useEffect(() => {
    localStorage.setItem('doutugongfang-grid', String(gridWidth))
    localStorage.setItem('doutugongfang-opts', JSON.stringify(opts))
  }, [gridWidth, opts])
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
  const rawImage = uploaded?.img ?? sampleImage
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
    if (removeBg) img = removeBackground(img)
    return img
  }, [rawImage, cropRatio, removeBg, cropRect])
  const source = mode === 'text' ? textCanvas : processedImage
  const isBeadPalette = opts.palette === 'mard' || opts.palette === 'perler'
  const isSample = !uploaded
  const fileName = mode === 'text' ? '文字拼豆' : (uploaded?.name ?? '示例图片')

  const pixelOpts = useMemo(() => {
    if (mode === 'text') {
      return { ...opts, pixelSize: TEXT_SCALE, colorCount: Math.min(opts.colorCount, 8) }
    }
    if (isBeadPalette) {
      return { ...opts, gridWidth }
    }
    return opts
  }, [opts, mode, isBeadPalette, gridWidth])
  // 拖滑杆时 opts/gridWidth 每帧变，pixelate 是全量重算。预览走 deferred 值：
  // 拖动中 React 可丢弃中间帧、只算最新，结果与直接算一致；下载仍用即时 pixelOpts。
  const deferredPixelOpts = useDeferredValue(pixelOpts)
  const deferredSource = useDeferredValue(source)
  const result = useMemo(() => pixelate(deferredSource, deferredPixelOpts), [deferredSource, deferredPixelOpts])
  const colorCounts = result.colorCounts
  // 替代色是 290² 量级计算，只随调色板变，别在每次渲染（含拖滑杆）时重算
  const substitutions = useMemo(
    () => (opts.palette === 'auto' ? new Map<string, [number, number, number]>() : getSubstitutions(PALETTES[opts.palette].colors.map((c) => c.color))),
    [opts.palette],
  )

  useEffect(() => {
    if (!canvasRef.current) return
    const view = canvasRef.current
    const outCanvas = mode === 'text'
      ? (textShowPixel ? result.canvas : source)
      : (cropping ? rawImage : showOriginal ? source : result.canvas)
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
  }, [source, result, showOriginal, mode, textShowPixel, cropping, rawImage])

  // 画布手势：裁剪模式下鼠标/触摸共用框选；非裁剪时按住看原图
  const canvasPress = (el: HTMLCanvasElement, clientX: number, clientY: number) => {
    if (mode !== 'image') return
    if (cropping) {
      const r = el.getBoundingClientRect()
      dragStartRef.current = { x: (clientX - r.left) / r.width, y: (clientY - r.top) / r.height }
    } else setShowOriginal(true)
  }
  const canvasDrag = (el: HTMLCanvasElement, clientX: number, clientY: number) => {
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
  const canvasRelease = () => { dragStartRef.current = null; if (mode === 'image') setShowOriginal(false) }

  const loadFile = useCallback((file: File) => {
    if (!file.type.startsWith('image/')) return
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      if (!img.naturalWidth || !img.naturalHeight) {
        URL.revokeObjectURL(url)
        alert('这张图片读不出来，换一张试试（支持 JPG / PNG / WebP / GIF）')
        return
      }
      setUploaded({ img, name: file.name.replace(/\.[^.]+$/, '') })
      setOpts((o) => (o.palette === 'auto' ? { ...o, colorCount: estimateColorCount(img) } : o))
      URL.revokeObjectURL(url)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      alert('这张图片读不出来，换一张试试（支持 JPG / PNG / WebP / GIF）')
    }
    img.src = url
  }, [])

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
    // 文字模式预览原字时下载原字，预览像素/拼豆时下载像素版，所见即所得
    const out0 = mode === 'text' && !textShowPixel ? source : result.canvas
    const scale = Math.min(Number(exportScale), 8192 / Math.max(out0.width, out0.height))
    const out = document.createElement('canvas')
    out.width = out0.width * scale
    out.height = out0.height * scale
    const ctx = out.getContext('2d')!
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(out0, 0, 0, out.width, out.height)
    const a = document.createElement('a')
    a.href = out.toDataURL('image/png')
    a.download = `${fileName}-像素画.png`
    a.click()
  }, [fileName, exportScale, mode, textShowPixel, source, result])


  // 导出完整图纸：带色号的网格图 + 图例 + 每色豆量清单，一张 PNG 照着摆、照着买
  const downloadChart = useCallback(() => {
    const chart = pixelate(source, { ...pixelOpts, symbols: true, grid: true })
    const paletteColors = opts.palette === 'auto' ? [] : PALETTES[opts.palette as Exclude<PaletteId, 'auto'>].colors
    const byKey = new Map(paletteColors.map((c) => [`${c.color[0]},${c.color[1]},${c.color[2]}`, c]))
    const items = chart.colorCounts.map((bc) => ({
      ...bc,
      code: byKey.get(`${bc.color[0]},${bc.color[1]},${bc.color[2]}`)?.code ?? '',
    }))
    const cols = Math.max(1, Math.min(4, Math.floor(chart.canvas.width / 180)))
    const rows = Math.ceil(items.length / cols)
    const legendH = 56 + rows * 34 + 16
    const out = document.createElement('canvas')
    out.width = chart.canvas.width
    out.height = chart.canvas.height + legendH
    const ctx = out.getContext('2d')!
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, out.width, out.height)
    ctx.drawImage(chart.canvas, 0, 0)
    const total = items.reduce((s, i) => s + i.count, 0)
    ctx.fillStyle = '#1A1A1A'
    ctx.font = 'bold 20px "PingFang SC", "Microsoft YaHei", sans-serif'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(`${fileName} · 共 ${total} 颗 · ${items.length} 色`, 16, chart.canvas.height + 28)
    const colW = (out.width - 32) / cols
    items.forEach((item, idx) => {
      const x = 16 + (idx % cols) * colW
      const y = chart.canvas.height + 56 + Math.floor(idx / cols) * 34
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
    a.download = `${fileName}-拼豆图纸.png`
    a.click()
  }, [source, pixelOpts, opts.palette, fileName])


  // A4 分页 PDF：第一页总览+采购清单，后面每页最多 40×40 格带色号，打印照着摆
  const downloadPdf = useCallback(() => {
    const chart = pixelate(source, { ...pixelOpts, symbols: true, grid: true })
    const cell = chart.cell
    const gridW = chart.gridW
    const gridH = chart.gridH
    const paletteColors = opts.palette === 'auto' ? [] : PALETTES[opts.palette as Exclude<PaletteId, 'auto'>].colors
    const byKey = new Map(paletteColors.map((c) => [`${c.color[0]},${c.color[1]},${c.color[2]}`, c]))
    const items = chart.colorCounts.map((bc) => ({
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
      ctx.fillText('豆图工坊 ejuerz.com/pixelweb', 60, PH - 50)
      return { c, ctx }
    }
    // 总览页
    {
      const { c, ctx } = newPage(`${fileName} · ${gridW}×${gridH} 格 · 共 ${total} 颗`)
      const scale = Math.min((PW - 120) / chart.canvas.width, 900 / chart.canvas.height)
      ctx.imageSmoothingEnabled = false
      ctx.drawImage(chart.canvas, 60, 110, chart.canvas.width * scale, chart.canvas.height * scale)
      ctx.fillStyle = '#1A1A1A'
      ctx.font = 'bold 32px "PingFang SC", "Microsoft YaHei", sans-serif'
      ctx.fillText('采购清单', 60, 1060)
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
      const { c, ctx } = newPage(`采购清单（续 ${Math.floor(start / 60) + 1}）`)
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
        const { c, ctx } = newPage(`第 ${Math.floor(tx / TILE) + 1} 列 · 第 ${Math.floor(ty / TILE) + 1} 行（列 ${tx + 1}–${tx + wCells}，行 ${ty + 1}–${ty + hCells}）`)
        const scale = Math.min((PW - 120) / (wCells * cell), (PH - 240) / (hCells * cell))
        ctx.imageSmoothingEnabled = false
        ctx.drawImage(
          chart.canvas,
          tx * cell, ty * cell, wCells * cell, hCells * cell,
          60, 120, wCells * cell * scale, hCells * cell * scale,
        )
        pages.push(c)
      }
    }
    const blob = canvasesToPdf(pages)
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${fileName}-拼豆图纸.pdf`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  }, [source, pixelOpts, opts.palette, fileName])

  // CSV 采购清单：色号/颜色名/颗数/占比，拿去对照库存或发给卖家配豆
  const downloadCsv = useCallback(() => {
    const paletteColors = opts.palette === 'auto' ? [] : PALETTES[opts.palette as Exclude<PaletteId, 'auto'>].colors
    const byKey = new Map(paletteColors.map((c) => [`${c.color[0]},${c.color[1]},${c.color[2]}`, c]))
    const esc = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s)
    const rows = colorCounts.map((bc) => {
      const pc = byKey.get(`${bc.color[0]},${bc.color[1]},${bc.color[2]}`)
      return [pc?.code ?? '', pc?.name ?? '', String(bc.count), `${bc.percentage}%`]
    })
    const total = colorCounts.reduce((s, c) => s + c.count, 0)
    const csv = [
      ['色号', '颜色名', '颗数', '占比'],
      ...rows,
      ['合计', `${colorCounts.length} 色`, String(total), '100%'],
    ]
      .map((r) => r.map(esc).join(','))
      .join('\r\n')
    // UTF-8 BOM：没有它 Excel 打开中文必乱码
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${fileName}-采购清单.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  }, [colorCounts, opts.palette, fileName])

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
              <h1 className="text-lg font-bold tracking-wide text-[#1A1A1A] dark:text-zinc-100">豆图工坊</h1>
              <p className="text-[11px] tracking-[0.18em] text-[#8B857D] dark:text-zinc-500">拼豆图纸生成器</p>
            </div>
          </div>
          <nav className="hidden items-center gap-6 text-sm text-[#6B6560] dark:text-zinc-400 md:flex">
            <a href="#tool" className="transition hover:text-amber-700 dark:hover:text-fuchsia-300">开始做图纸</a>
            <a href="#features" className="transition hover:text-amber-700 dark:hover:text-fuchsia-300">功能</a>
            <a href="#faq" className="transition hover:text-amber-700 dark:hover:text-fuchsia-300">常见问题</a>
            <a href="https://github.com/hooooolea/pixelweb" target="_blank" rel="noreferrer" className="transition hover:text-amber-700 dark:hover:text-fuchsia-300">GitHub</a>
          </nav>
          <div className="flex items-center gap-3">
            <span className="hidden rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-medium text-amber-800 dark:bg-fuchsia-500/15 dark:text-fuchsia-300 sm:inline">免费 · 无需注册</span>
            <button
              onClick={toggleDark}
              className="rounded-lg p-2 text-[#8B857D] hover:text-[#1A1A1A] hover:bg-[#F5F0EB] dark:text-zinc-500 dark:hover:text-zinc-200 dark:hover:bg-zinc-800 transition-colors"
              aria-label="切换主题"
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>


      <section className="mx-auto max-w-7xl px-4 pt-10 pb-2 text-center">
        <h2 className="text-3xl font-bold leading-tight text-[#1A1A1A] dark:text-zinc-50 sm:text-4xl">
          照片一键变<span className="bg-gradient-to-r from-amber-600 to-orange-500 bg-clip-text text-transparent dark:from-fuchsia-400 dark:to-purple-400">拼豆图纸</span>
        </h2>
        <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-[#6B6560] dark:text-zinc-400 sm:text-base">
          上传照片，自动匹配 MARD 真实色号，生成带色号和豆量清单的图纸，照着摆、照着买。
          图片只在你的浏览器里处理，不上传服务器。
        </p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <button
            onClick={() => { setMode('image'); document.getElementById('tool')?.scrollIntoView({ behavior: 'smooth' }); setTimeout(() => fileInputRef.current?.click(), 450) }}
            className="rounded-xl bg-gradient-to-r from-amber-600 to-orange-500 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-amber-600/25 transition hover:brightness-110 active:scale-[0.98] dark:from-fuchsia-600 dark:to-purple-500 dark:shadow-fuchsia-600/25"
          >
            上传照片，免费生成图纸
          </button>
          <a href="#features" className="rounded-xl border border-[#E5E0D8] bg-white px-5 py-3 text-sm font-medium text-[#6B6560] transition hover:border-amber-400 hover:text-amber-700 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-300">
            先看看功能
          </a>
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-xs">
          {['MARD 290 色真实色号', '豆量采购清单', '完整图纸一键下载', '本地处理不上传'].map((s) => (
            <span key={s} className="rounded-full border border-[#E5E0D8] bg-white px-3 py-1.5 text-[#6B6560] dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-400">{s}</span>
          ))}
        </div>

        <ol className="mx-auto mt-6 flex max-w-2xl flex-col items-center justify-center gap-2 text-sm text-[#6B6560] dark:text-zinc-400 sm:flex-row sm:gap-3">
          {['1. 上传照片', '2. 选图纸大小', '3. 下载图纸照着摆'].map((s, i) => (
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
              {mode === 'image' ? '照片转图纸' : '文字图纸'}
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
                照片
              </button>
              <button
                onClick={() => setMode('text')}
                className={`flex-1 rounded-lg py-1.5 text-xs font-medium transition-colors ${
                  mode === 'text'
                    ? 'bg-amber-600 text-white dark:bg-fuchsia-600'
                    : 'bg-[#F5F0EB] text-[#8B857D] dark:bg-zinc-800 dark:text-zinc-500'
                }`}
              >
                文字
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
                  上传照片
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
                  当前图片：{fileName}
                  {isSample && '（可替换）'}
                </p>
                <div className="mt-3 space-y-2.5 border-t border-[#E5E0D8] pt-3 dark:border-zinc-800">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs text-[#6B6560] dark:text-zinc-400">裁剪比例</Label>
                    <Select value={cropRatio} onValueChange={setCropRatio}>
                      <SelectTrigger className="h-8 w-28 rounded-lg border-[#D4CDC3] bg-[#FAF8F5] dark:border-zinc-700 dark:bg-zinc-950">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="rounded-lg border-[#D4CDC3] bg-white dark:border-zinc-700 dark:bg-zinc-900">
                        <SelectItem value="0">原图</SelectItem>
                        <SelectItem value="1">1:1 正方形</SelectItem>
                        <SelectItem value="1.333">4:3</SelectItem>
                        <SelectItem value="0.75">3:4</SelectItem>
                        <SelectItem value="1.778">16:9</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex items-center justify-between">
                    <Label className="text-xs text-[#6B6560] dark:text-zinc-400">框选裁剪（在图上拖动）</Label>
                    <Switch checked={cropping} onCheckedChange={(v) => { setCropping(v); if (!v) setCropRect(null) }} />
                  </div>
                  <div className="flex items-center justify-between">
                    <Label className="text-xs text-[#6B6560] dark:text-zinc-400">去除纯色背景</Label>
                    <Switch checked={removeBg} onCheckedChange={setRemoveBg} />
                  </div>
                </div>
              </>
            ) : (
              <>
                <textarea
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder="输入文字，支持换行"
                  rows={3}
                  maxLength={200}
                  className="w-full rounded-lg border border-[#D4CDC3] dark:border-zinc-700 bg-[#FAF8F5] dark:bg-zinc-950 px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-current resize-none text-[#1A1A1A] dark:text-zinc-100 placeholder:text-[#8B857D]"
                />
                <div className="mt-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs text-[#6B6560] dark:text-zinc-400">文字大小</Label>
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
                  <Label className="text-xs text-[#6B6560] dark:text-zinc-400 mb-1.5 block">文字配色</Label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {([
                      { key: 'bw', label: '黑白', preview: ['#000','#888'] },
                      { key: 'rainbow', label: '彩虹', preview: ['#E74C3C','#F1C40F','#2ECC71','#3498DB'] },
                      { key: 'morandi', label: '莫兰迪', preview: ['#C2A89E','#A8B5A2','#B8A9C9','#D4A5A5'] },
                      { key: 'contrast', label: '对比色', preview: ['#FF0000','#00FF00','#0000FF','#FF00FF'] },
                      { key: 'candy', label: '糖果色', preview: ['#FFB3BA','#FFDFBA','#BAE1FF','#E8BAFF'] },
                      { key: 'forest', label: '森林', preview: ['#2D5A27','#4A7C3F','#6B8E4E','#8B9E6B'] },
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
                  <Label className="text-xs text-[#6B6560] dark:text-zinc-400">图纸预览</Label>
                  <Switch checked={textShowPixel} onCheckedChange={(v) => setTextShowPixel(v)} />
                </div>
              </>
            )}
          </div>

          <div className="space-y-5 rounded-2xl border border-[#E5E0D8] dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-5 shadow-[0_2px_16px_rgba(120,90,40,0.06)] dark:shadow-none">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#6B6560] dark:text-zinc-300">
              <Sparkles className="h-4 w-4 text-amber-600 dark:text-cyan-400" />
              图纸设置
            </div>

            {mode !== 'text' && (isBeadPalette ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs text-[#6B6560] dark:text-zinc-400">图纸大小</Label>
                <span className="font-mono text-xs text-amber-600 dark:text-fuchsia-400">
                  {gridWidth} 格 · {Math.ceil(gridWidth / 29)} 块板宽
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
                {[
                  { n: 29, label: '钥匙扣', sub: '1板·约15cm' },
                  { n: 58, label: '杯垫摆件', sub: '2板·约29cm' },
                  { n: 87, label: '装饰画', sub: '3板·约44cm' },
                  { n: 116, label: '大挂画', sub: '4板·约58cm' },
                ].map(({ n, label, sub }) => (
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
                29 格 = 一块标准底板，5mm 豆成品边长约 {(gridWidth * 0.5).toFixed(0)}cm
                {gridWidth >= 87 ? '，照片和人像建议这个大小起' : gridWidth <= 29 ? '，适合简单图案和新手' : '，卡通和梗图这个大小刚好'}
              </p>
            </div>
            ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs text-[#6B6560] dark:text-zinc-400">像素块大小</Label>
                <span className="font-mono text-xs text-amber-600 dark:text-fuchsia-400">{opts.pixelSize}px</span>
              </div>
              <Slider
                min={2}
                max={64}
                step={1}
                value={[opts.pixelSize]}
                onValueChange={([v]) => set('pixelSize', v)}
              />
              <p className="text-[11px] text-[#8B857D] dark:text-zinc-600">越大越抽象，越小越细腻</p>
            </div>
            ))}

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs text-[#6B6560] dark:text-zinc-400">
                  <Palette className="mr-1 inline h-3 w-3" />
                  豆子品牌
                </Label>
              </div>
              <Select value={opts.palette} onValueChange={(v) => {
                const palette = v as PaletteId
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
                  {PALETTE_OPTIONS.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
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
                    <span className="text-[11px] text-[#8B857D] dark:text-zinc-500">共 {activePalette.length} 色</span>
                  )}
                </div>
              )}
            </div>

            {opts.palette === 'auto' ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-xs text-[#6B6560] dark:text-zinc-400">颜色数量</Label>
                  <span className="font-mono text-xs text-amber-600 dark:text-fuchsia-400">{opts.colorCount} 色</span>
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
                  <Label className="text-xs text-[#6B6560] dark:text-zinc-400">颜色数量上限</Label>
                  <span className="font-mono text-xs text-amber-600 dark:text-fuchsia-400">
                    {opts.maxColors > 0 ? `${opts.maxColors} 色` : '全部'}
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
                  {opts.maxColors > 0 ? `图纸最多用 ${opts.maxColors} 种颜色，买豆更省` : '不限制颜色数量'}
                </p>
              </div>
            )}

            {mode !== 'text' && !isBeadPalette && (
            <div className="flex items-center justify-between border-t border-[#E5E0D8] dark:border-zinc-800 pt-4">
              <Label className="flex items-center gap-1.5 text-xs text-[#6B6560] dark:text-zinc-400">
                <Waves className="h-3 w-3" />
                抖动纹理
              </Label>
              <Switch checked={opts.dither} onCheckedChange={(v) => set('dither', v)} />
            </div>
            )}

            <div className="flex items-center justify-between">
              <Label className="flex items-center gap-1.5 text-xs text-[#6B6560] dark:text-zinc-400">
                <Grid3X3 className="h-3 w-3" />
                网格线
              </Label>
              <Switch checked={opts.grid} onCheckedChange={(v) => set('grid', v)} />
            </div>

            <div className="flex items-center justify-between">
              <Label className="flex items-center gap-1.5 text-xs text-[#6B6560] dark:text-zinc-400">
                <Hash className="h-3 w-3" />
                每格标色号
              </Label>
              <Switch checked={opts.symbols} onCheckedChange={(v) => set('symbols', v)} />
            </div>

            {(opts.palette === 'perler' || opts.palette === 'mard') && (
              <div className="flex items-center justify-between">
                <Label className="flex items-center gap-1.5 text-xs text-[#6B6560] dark:text-zinc-400">
                  <LayoutGrid className="h-3 w-3" />
                  底板分界线
                </Label>
                <Switch checked={opts.boardGrid} onCheckedChange={(v) => set('boardGrid', v)} />
              </div>
            )}

            <div className="flex items-center justify-between">
              <Label className="flex items-center gap-1.5 text-xs text-[#6B6560] dark:text-zinc-400">
                <FlipHorizontal2 className="h-3 w-3" />
                熨烫前镜像
              </Label>
              <Switch checked={opts.mirror} onCheckedChange={(v) => set('mirror', v)} />
            </div>
            {opts.mirror && (
              <p className="-mt-3 text-[11px] text-[#8B857D] dark:text-zinc-600">
                图纸已左右翻转：胶带法单面熨烫后光面朝外，图案和文字方向才是正的
              </p>
            )}

            <div className="flex items-center justify-between">
              <Label className="flex items-center gap-1.5 text-xs text-[#6B6560] dark:text-zinc-400">
                <Eraser className="h-3 w-3" />
                清理孤立豆
              </Label>
              <Switch checked={opts.cleanup} onCheckedChange={(v) => set('cleanup', v)} />
            </div>
          </div>

          <div className="space-y-3 rounded-2xl border border-[#E5E0D8] dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-5 shadow-[0_2px_16px_rgba(120,90,40,0.06)] dark:shadow-none">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#6B6560] dark:text-zinc-300">
              <Download className="h-4 w-4 text-amber-600 dark:text-lime-400" />
              下载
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
                下载图片
              </Button>
            </div>
            {isBeadPalette && (
              <Button
                variant="outline"
                className="w-full rounded-lg border-amber-600/40 text-amber-700 hover:bg-amber-50 dark:border-fuchsia-500/40 dark:text-fuchsia-300 dark:hover:bg-fuchsia-500/10"
                onClick={downloadChart}
              >
                <LayoutGrid className="mr-2 h-4 w-4" />
                下载完整图纸（色号+豆量清单）
              </Button>
            )}
            {isBeadPalette && (
              <Button
                variant="outline"
                className="w-full rounded-lg border-[#D4CDC3] text-[#6B6560] hover:bg-[#F5F0EB] dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                onClick={downloadPdf}
              >
                <Download className="mr-2 h-4 w-4" />
                下载 A4 打印版 PDF（分页）
              </Button>
            )}
            {isBeadPalette && (
              <Button
                variant="outline"
                className="w-full rounded-lg border-[#D4CDC3] text-[#6B6560] hover:bg-[#F5F0EB] dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                onClick={downloadCsv}
              >
                <Download className="mr-2 h-4 w-4" />
                下载采购清单 CSV
              </Button>
            )}
            <Button
              variant="ghost"
              className="w-full rounded-lg text-[#8B857D] dark:text-zinc-500 hover:text-[#1A1A1A] dark:hover:text-zinc-200 hover:bg-[#F5F0EB] dark:hover:bg-zinc-800"
              onClick={() => {
                setOpts(DEFAULTS)
                setGridWidth(58)
                setCropRatio('0')
                setRemoveBg(false)
                setTextSize(14)
                setTextColors('bw')
                setTextShowPixel(false)
                setExportScale('1')
              }}
            >
              <RefreshCw className="mr-2 h-3 w-3" />
              恢复默认设置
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
                {isAuto ? '颜色统计' : '采购清单'}
                <span className="ml-auto text-xs font-normal text-[#8B857D] dark:text-zinc-500">
                  {colorCounts.reduce((s, c) => s + c.count, 0)} 颗豆 · {colorCounts.length} 色
                </span>
              </div>
              <div className="space-y-1.5 max-h-56 overflow-y-auto">
                {colorCounts.map((bc, i) => {
                  const key = `${bc.color[0]},${bc.color[1]},${bc.color[2]}`
                  const sub = subs.get(key)
                  const paletteColor = paletteByKey.get(key)
                  return (
                  <div key={i} className="flex items-center gap-2 text-xs">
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
                        没货可用
                        <span
                          className="h-3 w-3 rounded-sm border border-black/10 dark:border-white/10 inline-block"
                          style={{ backgroundColor: `rgb(${sub[0]},${sub[1]},${sub[2]})` }}
                        />
                      </span>
                    )}
                  </div>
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
          }`}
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
              className="relative z-10 m-6 max-h-[70vh] max-w-[calc(100%-3rem)] select-none rounded-md  shadow-[0_12px_40px_rgba(60,40,10,0.25)] ring-1 ring-black/10 dark:shadow-[0_12px_40px_rgba(0,0,0,0.6)] dark:ring-white/10"
              style={{ imageRendering: 'pixelated', touchAction: cropping ? 'none' : 'auto' }}
              onMouseDown={(e) => canvasPress(e.currentTarget, e.clientX, e.clientY)}
              onMouseMove={(e) => canvasDrag(e.currentTarget, e.clientX, e.clientY)}
              onMouseUp={canvasRelease}
              onMouseLeave={() => mode === 'image' && setShowOriginal(false)}
              onTouchStart={(e) => { const t0 = e.touches[0]; if (t0) canvasPress(e.currentTarget, t0.clientX, t0.clientY) }}
              onTouchMove={(e) => { const t0 = e.touches[0]; if (t0 && cropping) { e.preventDefault(); canvasDrag(e.currentTarget, t0.clientX, t0.clientY) } }}
              onTouchEnd={canvasRelease}
              onTouchCancel={canvasRelease}
            />
          )}

          {mode === 'image' && (
          <div className="absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full border border-[#D4CDC3] dark:border-zinc-700 bg-white/90 dark:bg-zinc-950/90 px-4 py-1.5 text-xs text-[#6B6560] dark:text-zinc-400 shadow-sm">
            <Eye className="h-3.5 w-3.5" />
            {showOriginal ? '原图' : '按住可看原图'}
          </div>
          )}

          {dragOver && (
            <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center">
              <p className="font-mono text-lg font-bold text-amber-600 dark:text-fuchsia-300">松开导入照片</p>
            </div>
          )}
        </section>
      </main>


      <section id="features" className="mx-auto max-w-7xl scroll-mt-24 px-4 py-12">
        <h3 className="text-center text-2xl font-bold text-[#1A1A1A] dark:text-zinc-50">为什么用豆图工坊</h3>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { title: '真实品牌色号', desc: '内置 MARD 290 色色卡，图纸上标的每个色号都能直接买到，不用对着屏幕猜颜色。' },
            { title: '豆量采购清单', desc: '自动统计每种颜色需要多少颗，下载图纸自带清单，买豆一次买够，不多花冤枉钱。' },
            { title: '边缘干净', desc: '主导色采样算法，每格取出现最多的颜色，照片转图纸不混黑边，成品更接近原图。' },
            { title: '隐私安全', desc: '所有处理都在浏览器本地完成，照片不上传任何服务器，关掉页面不留痕迹。' },
          ].map((f) => (
            <div key={f.title} className="rounded-2xl border border-[#E5E0D8] bg-white p-5 shadow-[0_2px_16px_rgba(120,90,40,0.06)] dark:border-zinc-800 dark:bg-zinc-900/60 dark:shadow-none">
              <h4 className="font-semibold text-[#1A1A1A] dark:text-zinc-100">{f.title}</h4>
              <p className="mt-2 text-sm leading-relaxed text-[#6B6560] dark:text-zinc-400">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="faq" className="mx-auto max-w-3xl scroll-mt-24 px-4 pb-14">
        <h3 className="text-center text-2xl font-bold text-[#1A1A1A] dark:text-zinc-50">常见问题</h3>
        <div className="mt-8 space-y-3">
          {[
            { q: '拼豆图纸怎么生成？', a: '上传照片，选择图纸大小（29 格是一块标准底板），工具会自动把照片转换成一格一豆的图纸，并匹配最接近的 MARD 色号。点「下载完整图纸」就能拿到带色号和豆量清单的 PNG。' },
            { q: '图纸上的色号能买到吗？', a: '能。色卡数据来自开源项目 beadcolors 的 MARD 290 色，色号与市面在售的 MARD 豆子对应。屏幕色值是采样参考，实物颜色以色卡为准，建议先买小包装确认。' },
            { q: '需要注册或付费吗？', a: '不需要注册，核心功能免费。图片在浏览器本地处理，不上传服务器。' },
            { q: '图纸做多大合适？', a: '新手建议 1–2 块板（29–58 格），细节和工作量比较平衡。照片细节多、人像类建议 3 块板以上（87 格）。' },
          ].map((item) => (
            <details key={item.q} className="group rounded-2xl border border-[#E5E0D8] bg-white px-5 py-4 dark:border-zinc-800 dark:bg-zinc-900/60">
              <summary className="cursor-pointer list-none font-medium text-[#1A1A1A] dark:text-zinc-100">{item.q}</summary>
              <p className="mt-2 text-sm leading-relaxed text-[#6B6560] dark:text-zinc-400">{item.a}</p>
            </details>
          ))}
        </div>
      </section>

      {isBeadPalette && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[#E5E0D8] bg-white/95 p-3 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/95 lg:hidden">
          <button
            onClick={downloadChart}
            className="w-full rounded-xl bg-gradient-to-r from-amber-600 to-orange-500 py-3 text-sm font-semibold text-white shadow-lg shadow-amber-600/25 active:scale-[0.99] dark:from-fuchsia-600 dark:to-purple-500"
          >
            下载完整图纸（色号 + 豆量清单）
          </button>
        </div>
      )}
      <footer className="border-t border-[#E5E0D8] dark:border-zinc-800/80 py-6 pb-24 lg:pb-6 text-center text-xs text-[#8B857D] dark:text-zinc-600 space-y-1">
        <p>豆图工坊 · 照片转拼豆图纸 · 本地处理 · 不上传服务器</p>
        <p>
          反馈 & 联系：<a href="mailto:ejuer_z@163.com" className="text-[#6B6560] dark:text-zinc-500 hover:text-amber-600 dark:hover:text-fuchsia-400 transition-colors">ejuer_z@163.com</a>
          <span className="mx-2">·</span>
          <button
            className="text-[#6B6560] transition-colors hover:text-amber-600 dark:text-zinc-500 dark:hover:text-fuchsia-400"
            onClick={async () => {
              const shareData = { title: '豆图工坊 - 照片转拼豆图纸', text: '照片一键变拼豆图纸，MARD 真实色号，带豆量清单，免费不用注册', url: 'https://ejuerz.com/pixelweb/' }
              if (navigator.share) { try { await navigator.share(shareData) } catch { /* 用户取消 */ } }
              else { await navigator.clipboard.writeText(shareData.url); alert('链接已复制，发给朋友吧') }
            }}
          >
            分享给朋友
          </button>
          <span className="mx-2">·</span>
          <a href="https://ejuerz.com" className="text-[#6B6560] dark:text-zinc-500 hover:text-amber-600 dark:hover:text-fuchsia-400 transition-colors">ejuerz.com</a>
        </p>
      </footer>
    </div>
  )
}
