// 中英双语：语言判定顺序 ?lang= 参数 > localStorage 已存选择 > 浏览器语言
// （en* 走英文，其余走中文）。切换语言时同步 html lang、标题和 meta，
// 静态 index.html 保留中文默认值（百度收录与中文分享卡不受影响）。

export type Lang = 'zh' | 'en'

const LANG_KEY = 'doutugongfang-lang'

export function detectLang(): Lang {
  try {
    const q = new URLSearchParams(window.location.search).get('lang')
    if (q === 'en' || q === 'zh') return q
    const saved = localStorage.getItem(LANG_KEY)
    if (saved === 'en' || saved === 'zh') return saved
  } catch { /* localStorage 不可用时走浏览器语言 */ }
  return navigator.language?.toLowerCase().startsWith('en') ? 'en' : 'zh'
}

export function persistLang(lang: Lang) {
  try { localStorage.setItem(LANG_KEY, lang) } catch { /* 忽略 */ }
  // 同步到 URL，分享出去的链接打开就是同一语言
  try {
    const url = new URL(window.location.href)
    url.searchParams.set('lang', lang)
    window.history.replaceState(null, '', url)
  } catch { /* 忽略 */ }
}

export interface Strings {
  siteName: string
  siteTagline: string
  docTitle: string
  metaDescription: string
  navTool: string
  navFeatures: string
  navFaq: string
  navGuide: string
  freeBadge: string
  themeToggle: string
  langToggle: string
  heroPre: string
  heroHighlight: string
  heroPost: string
  heroSub: string
  heroCta: string
  heroSecondary: string
  heroChips: string[]
  heroSteps: string[]
  panelImage: string
  panelText: string
  modeImage: string
  modeText: string
  uploadPhoto: string
  currentImage: (name: string, isSample: boolean) => string
  newBlank: string
  cropRatio: string
  cropOriginal: string
  cropSquare: string
  cropDrag: string
  removeBg: string
  bgTolerance: string
  bgToleranceHint: string
  photoAdjust: string
  reset: string
  brightness: string
  contrast: string
  saturation: string
  adjustHint: string
  textPlaceholder: string
  textSize: string
  textColors: string
  textSchemes: Record<string, string>
  patternPreview: string
  patternSettings: string
  beadSize: string
  beadSizeHint: string
  bead5: string
  bead26: string
  patternSize: string
  gridBoards: (cells: number, boards: number) => string
  presets5: { n: number; label: string; sub: string }[]
  presets26: { n: number; label: string; sub: string }[]
  boardHint: (boardCells: number, beadMm: string, w: string, h: string, advice: string) => string
  adviceBig: string
  adviceSmall: string
  adviceMid: string
  pixelBlock: string
  pixelBlockHint: string
  brand: string
  paletteAuto: string
  paletteNames: Record<string, string>
  colorsTotal: (n: number) => string
  colorCount: string
  colorCountValue: (n: number) => string
  maxColors: string
  maxColorsAll: string
  maxColorsHint: (n: number) => string
  maxColorsNone: string
  dither: string
  gridLines: string
  symbols: string
  boardLines: string
  mirror: string
  mirrorHint: string
  cleanup: string
  download: string
  downloadImage: string
  downloadChart: string
  downloadPdf: string
  downloadCsv: string
  restoreDefaults: string
  colorStats: string
  shoppingList: string
  beadsSummary: (total: number, colors: number) => string
  highlightHint: string
  substitute: string
  editStart: string
  editDone: string
  editModified: string
  buildStart: string
  buildExit: string
  buildStartPct: (pct: number) => string
  onlyShowing: (code: string) => string
  currentColor: (code: string) => string
  thisColor: (done: number, total: number) => string
  colRow: (x: number, y: number) => string
  colRowEmpty: string
  beadsProgress: (done: number, total: number, pct: number) => string
  prevColor: string
  nextColor: string
  colorDone: string
  resetProgress: string
  buildHint: string
  tools: Record<string, string>
  undo: string
  redo: string
  undoTitle: string
  redoTitle: string
  replaceAll: string
  replaceArmed: string
  replaceTitle: string
  editHint: string
  holdOriginal: string
  original: string
  dropHere: string
  featuresTitle: string
  features: { title: string; desc: string }[]
  faqTitle: string
  faqs: { q: string; a: string }[]
  guideTitle: string
  guide: { h: string; ps: string[] }[]
  aboutTitle: string
  about: string[]
  privacyTitle: string
  privacy: { h: string; p: string }[]
  contactTitle: string
  contact: string[]
  footerLine: string
  footerContact: string
  share: string
  shareTitle: string
  shareText: string
  linkCopied: string
  footerAbout: string
  footerPrivacy: string
  footerContactLink: string
  footerGuide: string
  alertBadImage: string
  noticeParamsChanged: string
  noticeBlankCreated: string
  fileText: string
  fileBlank: string
  fileSample: string
  filePixelSuffix: string
  fileChartSuffix: string
  fileCsvSuffix: string
  chartSummary: (name: string, total: number, colors: number, beadMm: string, w: string, h: string) => string
  pdfTitle: (name: string, gw: number, gh: number, total: number, beadMm: string, w: string, h: string) => string
  pdfFooter: string
  pdfShopping: string
  pdfShoppingCont: (n: number) => string
  pdfTile: (col: number, row: number, x1: number, x2: number, y1: number, y2: number) => string
  csvHeaders: string[]
  csvTotal: string
  csvColors: (n: number) => string
}

const zh: Strings = {
  siteName: '豆图工坊',
  siteTagline: '拼豆图纸生成器',
  docTitle: '豆图工坊 - 照片转拼豆图纸 · MARD 色号',
  metaDescription: '免费在线把照片转成拼豆图纸：MARD 290 色真实色号、豆量采购清单、完整图纸与 A4 PDF 导出、裁剪去背景。纯本地处理，图片不上传服务器。',
  navTool: '开始做图纸',
  navFeatures: '功能',
  navFaq: '常见问题',
  navGuide: '拼豆指南',
  freeBadge: '免费 · 无需注册',
  themeToggle: '切换主题',
  langToggle: 'EN',
  heroPre: '照片一键变',
  heroHighlight: '拼豆图纸',
  heroPost: '',
  heroSub: '上传照片，自动匹配 MARD 真实色号，生成带色号和豆量清单的图纸，照着摆、照着买。图片只在你的浏览器里处理，不上传服务器。',
  heroCta: '上传照片，免费生成图纸',
  heroSecondary: '先看看功能',
  heroChips: ['MARD 290 色真实色号', '豆量采购清单', '完整图纸一键下载', '本地处理不上传'],
  heroSteps: ['1. 上传照片', '2. 选图纸大小', '3. 下载图纸照着摆'],
  panelImage: '照片转图纸',
  panelText: '文字图纸',
  modeImage: '照片',
  modeText: '文字',
  uploadPhoto: '上传照片',
  currentImage: (name, isSample) => `当前图片：${name}${isSample ? '（可替换）' : ''}`,
  newBlank: '新建空白图纸，从零画',
  cropRatio: '裁剪比例',
  cropOriginal: '原图',
  cropSquare: '1:1 正方形',
  cropDrag: '框选裁剪（在图上拖动）',
  removeBg: '去除纯色背景',
  bgTolerance: '背景容差',
  bgToleranceHint: '背景去不干净调大，主体被误删调小',
  photoAdjust: '照片调色',
  reset: '重置',
  brightness: '亮度',
  contrast: '对比度',
  saturation: '饱和度',
  adjustHint: '照片偏暗、偏灰时先调这里，色号匹配更准',
  textPlaceholder: '输入文字，支持换行',
  textSize: '文字大小',
  textColors: '文字配色',
  textSchemes: { bw: '黑白', rainbow: '彩虹', morandi: '莫兰迪', contrast: '对比色', candy: '糖果色', forest: '森林' },
  patternPreview: '图纸预览',
  patternSettings: '图纸设置',
  beadSize: '豆子规格',
  beadSizeHint: '色号通用，只差尺寸',
  bead5: '5mm 大豆 · 29格板',
  bead26: '2.6mm mini豆 · 52格板',
  patternSize: '图纸大小',
  gridBoards: (cells, boards) => `${cells} 格 · ${boards} 块板宽`,
  presets5: [
    { n: 29, label: '钥匙扣', sub: '1板·约15cm' },
    { n: 58, label: '杯垫摆件', sub: '2板·约29cm' },
    { n: 87, label: '装饰画', sub: '3板·约44cm' },
    { n: 116, label: '大挂画', sub: '4板·约58cm' },
  ],
  presets26: [
    { n: 26, label: '小挂件', sub: '半板·约7cm' },
    { n: 52, label: '杯垫摆件', sub: '1板·约14cm' },
    { n: 78, label: '装饰画', sub: '1.5板·约20cm' },
    { n: 104, label: '大挂画', sub: '2板·约27cm' },
  ],
  boardHint: (boardCells, beadMm, w, h, advice) =>
    `${boardCells} 格 = 一块${beadMm}mm 豆底板，成品约 ${w}×${h}cm${advice}`,
  adviceBig: '，照片和人像建议这个大小起',
  adviceSmall: '，适合简单图案和新手',
  adviceMid: '，卡通和梗图这个大小刚好',
  pixelBlock: '像素块大小',
  pixelBlockHint: '越大越抽象，越小越细腻',
  brand: '豆子品牌',
  paletteAuto: '自动提取',
  paletteNames: {
    mard: '拼豆 MARD', perler: '拼豆 Perler', hama: '拼豆 Hama', artkal: '拼豆 Artkal S',
    gameboy: 'Game Boy', nes: '红白机 NES', gray: '黑白灰阶', sepia: '复古棕褐', vaporwave: '蒸汽波',
  },
  colorsTotal: (n) => `共 ${n} 色`,
  colorCount: '颜色数量',
  colorCountValue: (n) => `${n} 色`,
  maxColors: '颜色数量上限',
  maxColorsAll: '全部',
  maxColorsHint: (n) => `图纸最多用 ${n} 种颜色，买豆更省`,
  maxColorsNone: '不限制颜色数量',
  dither: '抖动纹理',
  gridLines: '网格线',
  symbols: '每格标色号',
  boardLines: '底板分界线',
  mirror: '熨烫前镜像',
  mirrorHint: '图纸已左右翻转：胶带法单面熨烫后光面朝外，图案和文字方向才是正的',
  cleanup: '清理孤立豆',
  download: '下载',
  downloadImage: '下载图片',
  downloadChart: '下载完整图纸（色号+豆量清单）',
  downloadPdf: '下载 A4 打印版 PDF（分页）',
  downloadCsv: '下载采购清单 CSV',
  restoreDefaults: '恢复默认设置',
  colorStats: '颜色统计',
  shoppingList: '采购清单',
  beadsSummary: (total, colors) => `${total} 颗豆 · ${colors} 色`,
  highlightHint: '点一行，图纸上只亮这种颜色；再点取消',
  substitute: '没货可用',
  editStart: '手动编辑',
  editDone: '完成编辑',
  editModified: '手动编辑 · 已修改',
  buildStart: '开始拼豆',
  buildExit: '退出拼豆',
  buildStartPct: (pct) => `开始拼豆 · ${pct}%`,
  onlyShowing: (code) => `只看 ${code}`,
  currentColor: (code) => `当前色 ${code}`,
  thisColor: (done, total) => `本色 ${done}/${total} 颗`,
  colRow: (x, y) => `列 ${x} · 行 ${y}`,
  colRowEmpty: '列 – · 行 –',
  beadsProgress: (done, total, pct) => `${done}/${total} 颗 · ${pct}%`,
  prevColor: '上一色',
  nextColor: '下一色',
  colorDone: '本色拼完了',
  resetProgress: '重置进度',
  buildHint: '只亮当前色，点格子标记已拼（可拖动连标，再点取消）；进度自动存在本机浏览器，关掉页面下次接着拼。',
  tools: { brush: '画笔', eraser: '橡皮', fill: '填充', picker: '取色' },
  undo: '撤销',
  redo: '重做',
  undoTitle: '撤销 (Ctrl+Z)',
  redoTitle: '重做 (Shift+Ctrl+Z)',
  replaceAll: '整色替换',
  replaceArmed: '点目标色完成替换',
  replaceTitle: '把图纸里当前色的全部格子换成另一种颜色',
  editHint: '画笔/橡皮可拖动涂抹，填充改一整片同色，取色点空地切橡皮，整色替换把当前色全部换掉；改生成参数会清空手动编辑，镜像/网格/色号不会。',
  holdOriginal: '按住可看原图',
  original: '原图',
  dropHere: '松开导入照片',
  featuresTitle: '为什么用豆图工坊',
  features: [
    { title: '真实品牌色号', desc: '内置 MARD 290 色色卡，图纸上标的每个色号都能直接买到，不用对着屏幕猜颜色。' },
    { title: '豆量采购清单', desc: '自动统计每种颜色需要多少颗，下载图纸自带清单，买豆一次买够，不多花冤枉钱。' },
    { title: '边缘干净', desc: '主导色采样算法，每格取出现最多的颜色，照片转图纸不混黑边，成品更接近原图。' },
    { title: '隐私安全', desc: '所有处理都在浏览器本地完成，照片不上传任何服务器，关掉页面不留痕迹。' },
  ],
  faqTitle: '常见问题',
  faqs: [
    { q: '拼豆图纸怎么生成？', a: '上传照片，选择图纸大小（29 格是一块标准底板），工具会自动把照片转换成一格一豆的图纸，并匹配最接近的 MARD 色号。点「下载完整图纸」就能拿到带色号和豆量清单的 PNG。' },
    { q: '图纸上的色号能买到吗？', a: '能。色卡数据来自开源项目 beadcolors 的 MARD 290 色，色号与市面在售的 MARD 豆子对应。屏幕色值是采样参考，实物颜色以色卡为准，建议先买小包装确认。' },
    { q: '需要注册或付费吗？', a: '不需要注册，核心功能免费。图片在浏览器本地处理，不上传服务器。' },
    { q: '图纸做多大合适？', a: '新手建议 1–2 块板（29–58 格），细节和工作量比较平衡。照片细节多、人像类建议 3 块板以上（87 格）。' },
  ],
  guideTitle: '拼豆指南',
  guide: [],
  aboutTitle: '关于豆图工坊',
  about: [
    '豆图工坊是一个免费的在线拼豆图纸生成器：把照片或文字转成一格一豆的图纸，自动匹配真实品牌色号（MARD、Perler、Hama、Artkal），并统计每种颜色需要多少颗，照着图纸摆、照着清单买。',
    '它由一位独立开发者在业余时间维护。所有图片处理都在你的浏览器本地完成，照片不会上传到任何服务器。工具免费使用，未来可能通过页面广告覆盖域名和托管成本，核心功能不会收费。',
  ],
  privacyTitle: '隐私政策',
  privacy: [
    { h: '图片处理', p: '你上传的照片只在你的浏览器内存中处理，不会上传、存储或发送到任何服务器。关闭页面后，图片数据即被浏览器丢弃。' },
    { h: '本地存储', p: '本站使用浏览器 localStorage 保存你的偏好设置（语言、主题、图纸参数）和拼豆进度。这些数据只存在你的设备上，不会发送给我们，你可以随时在浏览器设置中清除。' },
    { h: 'Cookie 与广告', p: '本站目前不投放广告，也不设置跟踪 Cookie。未来启用 Google AdSense 后，Google 及其合作伙伴可能会使用 Cookie 根据你访问本站及其他网站的记录投放广告；你可以在 Google 广告设置中关闭个性化广告。届时本政策会同步更新。' },
    { h: '第三方链接', p: '本站包含指向 GitHub 等第三方网站的链接，其隐私做法由对方负责。' },
    { h: '联系我们', p: '对本政策有疑问，请通过页面底部的邮箱联系我们。' },
  ],
  contactTitle: '联系我们',
  contact: [
    '反馈问题、提功能建议，或色号数据有误，都可以发邮件到 ejuer_z@163.com。我们会认真看每一封，但业余维护回复可能需要几天。',
    '也可以在 GitHub 仓库 hooooolea/pixelweb 提 issue。',
  ],
  footerLine: '豆图工坊 · 照片转拼豆图纸 · 本地处理 · 不上传服务器',
  footerContact: '反馈 & 联系：',
  share: '分享给朋友',
  shareTitle: '豆图工坊 - 照片转拼豆图纸',
  shareText: '照片一键变拼豆图纸，MARD 真实色号，带豆量清单，免费不用注册',
  linkCopied: '链接已复制，发给朋友吧',
  footerAbout: '关于',
  footerPrivacy: '隐私政策',
  footerContactLink: '联系我们',
  footerGuide: '拼豆指南',
  alertBadImage: '这张图片读不出来，换一张试试（支持 JPG / PNG / WebP / GIF）',
  noticeParamsChanged: '参数已变更，手动编辑已清空',
  noticeBlankCreated: '空白图纸已创建，点「手动编辑」开始画',
  fileText: '文字拼豆',
  fileBlank: '空白图纸',
  fileSample: '示例图片',
  filePixelSuffix: '像素画',
  fileChartSuffix: '拼豆图纸',
  fileCsvSuffix: '采购清单',
  chartSummary: (name, total, colors, beadMm, w, h) =>
    `${name} · 共 ${total} 颗 · ${colors} 色 · ${beadMm}mm 豆成品约 ${w}×${h}cm`,
  pdfTitle: (name, gw, gh, total, beadMm, w, h) =>
    `${name} · ${gw}×${gh} 格 · 共 ${total} 颗 · ${beadMm}mm 豆成品约 ${w}×${h}cm`,
  pdfFooter: '豆图工坊 ejuerz.com/pixelweb',
  pdfShopping: '采购清单',
  pdfShoppingCont: (n) => `采购清单（续 ${n}）`,
  pdfTile: (col, row, x1, x2, y1, y2) => `第 ${col} 列 · 第 ${row} 行（列 ${x1}–${x2}，行 ${y1}–${y2}）`,
  csvHeaders: ['色号', '颜色名', '颗数', '占比'],
  csvTotal: '合计',
  csvColors: (n) => `${n} 色`,
}

const en: Strings = {
  siteName: 'BeadPattern Studio',
  siteTagline: 'Fuse Bead Pattern Maker',
  docTitle: 'BeadPattern Studio - Photo to Perler Bead Pattern Generator',
  metaDescription: 'Free online fuse bead pattern maker: turn any photo into a bead chart matched to real Perler, Hama, Artkal and MARD colors, with exact bead counts, printable PNG and A4 PDF. Runs locally in your browser — photos are never uploaded.',
  navTool: 'Make a pattern',
  navFeatures: 'Features',
  navFaq: 'FAQ',
  navGuide: 'Guide',
  freeBadge: 'Free · No sign-up',
  themeToggle: 'Toggle theme',
  langToggle: '中文',
  heroPre: 'Turn any photo into a ',
  heroHighlight: 'fuse bead pattern',
  heroPost: '',
  heroSub: 'Upload a photo and get a bead-by-bead chart matched to real Perler, Hama, Artkal and MARD colors, with an exact shopping list. Your photo is processed locally in your browser and never uploaded.',
  heroCta: 'Upload a photo — free',
  heroSecondary: 'See features',
  heroChips: ['Real Perler / Hama / Artkal colors', 'Exact bead shopping list', 'Printable chart download', 'Private: nothing uploaded'],
  heroSteps: ['1. Upload a photo', '2. Pick a size', '3. Download & build'],
  panelImage: 'Photo to pattern',
  panelText: 'Text pattern',
  modeImage: 'Photo',
  modeText: 'Text',
  uploadPhoto: 'Upload photo',
  currentImage: (name, isSample) => `Current image: ${name}${isSample ? ' (sample)' : ''}`,
  newBlank: 'New blank pattern, draw from scratch',
  cropRatio: 'Crop ratio',
  cropOriginal: 'Original',
  cropSquare: '1:1 Square',
  cropDrag: 'Drag to crop on image',
  removeBg: 'Remove solid background',
  bgTolerance: 'Background tolerance',
  bgToleranceHint: 'Raise it if background remains, lower it if the subject gets eaten',
  photoAdjust: 'Photo adjust',
  reset: 'Reset',
  brightness: 'Brightness',
  contrast: 'Contrast',
  saturation: 'Saturation',
  adjustHint: 'Fix dark or washed-out photos here first for more accurate color matching',
  textPlaceholder: 'Type text, line breaks supported',
  textSize: 'Text size',
  textColors: 'Text colors',
  textSchemes: { bw: 'B/W', rainbow: 'Rainbow', morandi: 'Muted', contrast: 'Vivid', candy: 'Candy', forest: 'Forest' },
  patternPreview: 'Pattern preview',
  patternSettings: 'Pattern settings',
  beadSize: 'Bead size',
  beadSizeHint: 'Same color codes, different size',
  bead5: '5mm midi · 29 pegboard',
  bead26: '2.6mm mini · 52 pegboard',
  patternSize: 'Pattern size',
  gridBoards: (cells, boards) => `${cells} beads · ${boards} board${boards > 1 ? 's' : ''} wide`,
  presets5: [
    { n: 29, label: 'Keychain', sub: '1 board · ~15cm' },
    { n: 58, label: 'Coaster', sub: '2 boards · ~29cm' },
    { n: 87, label: 'Wall art', sub: '3 boards · ~44cm' },
    { n: 116, label: 'Large poster', sub: '4 boards · ~58cm' },
  ],
  presets26: [
    { n: 26, label: 'Charm', sub: '½ board · ~7cm' },
    { n: 52, label: 'Coaster', sub: '1 board · ~14cm' },
    { n: 78, label: 'Wall art', sub: '1.5 boards · ~20cm' },
    { n: 104, label: 'Large poster', sub: '2 boards · ~27cm' },
  ],
  boardHint: (boardCells, beadMm, w, h, advice) =>
    `${boardCells} beads = one ${beadMm}mm pegboard · finished size ≈ ${w}×${h}cm${advice}`,
  adviceBig: ' · good starting point for photos and portraits',
  adviceSmall: ' · great for simple designs and beginners',
  adviceMid: ' · sweet spot for cartoons and memes',
  pixelBlock: 'Pixel block size',
  pixelBlockHint: 'Bigger = more abstract, smaller = more detail',
  brand: 'Bead brand',
  paletteAuto: 'Auto extract',
  paletteNames: {
    mard: 'MARD beads', perler: 'Perler beads', hama: 'Hama beads', artkal: 'Artkal S beads',
    gameboy: 'Game Boy', nes: 'NES', gray: 'Grayscale', sepia: 'Sepia', vaporwave: 'Vaporwave',
  },
  colorsTotal: (n) => `${n} colors`,
  colorCount: 'Color count',
  colorCountValue: (n) => `${n} colors`,
  maxColors: 'Max colors',
  maxColorsAll: 'All',
  maxColorsHint: (n) => `Pattern uses at most ${n} colors — cheaper to buy`,
  maxColorsNone: 'No color limit',
  dither: 'Dithering',
  gridLines: 'Grid lines',
  symbols: 'Color code in each cell',
  boardLines: 'Pegboard boundaries',
  mirror: 'Mirror before ironing',
  mirrorHint: 'Pattern is flipped left-right: with the tape method and one-sided ironing, the glossy side faces out and the design reads correctly',
  cleanup: 'Clean stray beads',
  download: 'Download',
  downloadImage: 'Download image',
  downloadChart: 'Download full chart + bead list',
  downloadPdf: 'Download A4 printable PDF (tiled)',
  downloadCsv: 'Download shopping list CSV',
  restoreDefaults: 'Restore defaults',
  colorStats: 'Color stats',
  shoppingList: 'Shopping list',
  beadsSummary: (total, colors) => `${total} beads · ${colors} colors`,
  highlightHint: 'Click a row to highlight only that color on the chart; click again to clear',
  substitute: 'substitute',
  editStart: 'Edit by hand',
  editDone: 'Done editing',
  editModified: 'Edit by hand · modified',
  buildStart: 'Start building',
  buildExit: 'Exit build mode',
  buildStartPct: (pct) => `Start building · ${pct}%`,
  onlyShowing: (code) => `Only ${code}`,
  currentColor: (code) => `Current: ${code}`,
  thisColor: (done, total) => `${done}/${total} of this color`,
  colRow: (x, y) => `Col ${x} · Row ${y}`,
  colRowEmpty: 'Col – · Row –',
  beadsProgress: (done, total, pct) => `${done}/${total} beads · ${pct}%`,
  prevColor: 'Prev color',
  nextColor: 'Next color',
  colorDone: 'This color is done',
  resetProgress: 'Reset progress',
  buildHint: 'Only the current color stays bright. Click cells to mark them placed (drag to mark many, click again to unmark). Progress is saved in this browser, so you can close the page and continue later.',
  tools: { brush: 'Brush', eraser: 'Eraser', fill: 'Fill', picker: 'Picker' },
  undo: 'Undo',
  redo: 'Redo',
  undoTitle: 'Undo (Ctrl+Z)',
  redoTitle: 'Redo (Shift+Ctrl+Z)',
  replaceAll: 'Replace color',
  replaceArmed: 'Click target color',
  replaceTitle: 'Replace every cell of the current color with another color',
  editHint: 'Brush and eraser paint by dragging, fill recolors a whole area, picker on empty space switches to eraser, replace swaps a color everywhere. Changing generation settings clears manual edits; mirror, grid and codes do not.',
  holdOriginal: 'Hold to see original',
  original: 'Original',
  dropHere: 'Drop to import photo',
  featuresTitle: 'Why BeadPattern Studio',
  features: [
    { title: 'Real brand colors', desc: 'Built-in Perler, Hama, Artkal and MARD palettes. Every code on your chart is a bead you can actually buy — no guessing from screen colors.' },
    { title: 'Exact shopping list', desc: 'Automatic per-color bead counts, included in the chart download, so you buy enough in one order without overspending.' },
    { title: 'Clean edges', desc: 'Dominant-color sampling takes the most common color in each cell, so photos convert without muddy black fringes.' },
    { title: 'Private by design', desc: 'All processing happens locally in your browser. Photos are never uploaded to any server.' },
  ],
  faqTitle: 'Frequently asked questions',
  faqs: [
    { q: 'How do I turn a photo into a fuse bead pattern?', a: 'Upload a photo, choose a pattern size (29 beads wide fills one standard pegboard), and the tool converts it cell by cell, matching each bead to the closest real brand color. Download the full chart to get a PNG with color codes and per-color bead counts.' },
    { q: 'Are the color codes real beads I can buy?', a: 'Yes. Palette data comes from the open-source beadcolors project: Perler (103 colors), Hama (91), Artkal S (198) and MARD (290). Screen values are community-sampled references, so check a physical color card before a bulk order.' },
    { q: 'Is it free? Do I need an account?', a: 'No account, no paywall — the core tool is free. Images are processed locally in your browser and never uploaded. The site may show ads in the future to cover hosting costs.' },
    { q: 'What size pattern should I make?', a: 'Beginners: 1–2 pegboards (29–58 beads wide) balances detail and workload. Detailed photos and portraits read much better at 3 boards (87 beads) or more. Simple logos and pixel art sprites look great at a single board.' },
    { q: 'Which bead brand should I pick?', a: 'Pick the brand you actually own or can buy locally: Perler is most common in the US, Hama in Europe, Artkal sells worldwide online, and MARD is standard among Chinese crafters. All four are 5mm midi beads and fit the same 29×29 pegboards.' },
    { q: 'Why does my pattern use so many colors?', a: 'Photos contain subtle gradients. Lower the "Max colors" slider to merge similar shades — 12–20 colors is a good range for most photos and keeps your shopping list short. The stray-bead cleanup also removes one-off noise colors.' },
  ],
  guideTitle: 'Fuse bead guide',
  guide: [
    {
      h: 'Choosing a pattern size and pegboards',
      ps: [
        'Fuse beads (Perler, Hama, Artkal, MARD) are placed on a pegboard, then fused with a household iron. The standard square pegboard for 5mm midi beads is 29×29 pegs, so pattern widths are usually multiples of 29: one board (29 beads, about 15cm finished) suits keychains, magnets and simple sprites; two boards side by side (58 beads, about 29cm) is the sweet spot for cartoon characters and coasters; three to four boards (87–116 beads) gives photos and portraits enough resolution to stay recognizable.',
        'Mini beads (2.6mm) use 52×52 pegboards and roughly double the detail in the same physical size, but they are slower to place and harder to handle. If you are new, start with 5mm midi beads on a single board, finish a small piece end to end, and only then scale up — a half-finished 116-bead portrait teaches you less than three finished coasters.',
        'Bigger is not automatically better. Every extra board multiplies bead count, cost and ironing risk. A bold, simple image at 29 beads often looks better on a shelf than a detailed photo squeezed into the same grid. When in doubt, generate the pattern at two sizes and compare the preview before buying beads.',
      ],
    },
    {
      h: 'Picking colors that actually match your beads',
      ps: [
        'This tool matches each cell to the nearest color in the palette you select, using community-sampled RGB values from the open-source beadcolors dataset. Screen colors are approximations: monitor calibration, lighting and bead batch variation all shift what you see. Treat the chart as a shortlist, and compare against a physical color card or the beads in your box before a large order.',
        'Limiting the palette usually improves the result. Real photos contain hundreds of near-identical shades; capping the pattern at 12–24 colors forces clean, flat areas that read well from a distance and keeps your shopping list affordable. If skin tones look blotchy, add a few colors back; if the background is speckled, remove some.',
        'Each brand has strengths. Perler (103 colors here) is easy to find in US craft stores. Hama (91 colors) is the European standard. Artkal S (198 colors) offers the widest range, including many skin tones and grays. MARD (290 colors) is the most granular and popular with Chinese crafters. Colors do not transfer between brands, so generate the chart in the brand you will actually build with.',
      ],
    },
    {
      h: 'Printing and reading your chart',
      ps: [
        'The full-chart PNG shows every cell with its color code plus a legend with exact bead counts — good for viewing on a phone or tablet while you build. The A4 PDF splits large patterns into 40×40-cell tiles with column and row ranges on each page, so you can print, tape the pages together, or work one tile at a time. The CSV shopping list lists code, color name, count and share, handy for checking against your existing stash.',
        'Work color by color rather than row by row: place all beads of one code, then move to the next. The build mode in this tool highlights one color at a time and remembers your progress in the browser. Keep the chart orientation consistent with your pegboard, and double-check asymmetric designs (text especially) before ironing — a mirrored word is the classic fuse bead heartbreak. The "Mirror before ironing" option exists for the tape method described below.',
      ],
    },
    {
      h: 'Ironing basics: fusing without warping',
      ps: [
        'Cover the finished pattern with ironing paper (the sheet that comes with bead kits, or plain baking parchment — never wax paper) and iron on medium heat in slow circles for 10–20 seconds. You want the bead holes to shrink and close on the ironed side, not melt flat. Check by lifting a corner of the paper: if beads still look like separate rings, give it a few more seconds; if colors start to bleed into each other, you went too far.',
        'Two methods: ironing directly on the pegboard is simplest for one-board pieces, but repeated heat warps pegboards over time. The tape method — cover the pattern with painter\'s tape, lift it off the board, flip it, and iron the back — protects your boards and gives a flat, glossy front. Because the design flips, generate the chart with mirroring on when you plan to use tape, so text and asymmetric art end up facing the right way.',
        'Let the piece cool flat under a heavy book for a few minutes to prevent curling. If one side fused more than the other, a short second pass on the cooler side evens it out. Finished pieces make coasters (seal with a clear coat if they will meet hot mugs), keychains (fuse a jump ring into a top bead), magnets and wall art.',
      ],
    },
    {
      h: 'Getting cleaner patterns from photos',
      ps: [
        'Start with the right photo: one clear subject, simple background, strong contrast. Portraits need width — faces below about 58 beads lose eyes and mouths. Crop tightly to the subject before converting; every cell spent on background is a cell stolen from the subject. The built-in crop and solid-background removal handle most cases.',
        'Adjust before you convert. Slightly raising contrast and saturation helps the matcher pick decisive colors instead of muddy in-betweens, and brightening shadows preserves detail that would otherwise collapse into black. Then clean up by hand: the brush, fill and replace-color tools fix stray pixels, simplify outlines and swap a color you do not own for the closest one you do — the shopping list even suggests a substitute for each color.',
      ],
    },
  ],
  aboutTitle: 'About BeadPattern Studio',
  about: [
    'BeadPattern Studio is a free online fuse bead pattern maker. It turns photos and text into bead-by-bead charts matched to real brand colors — Perler, Hama, Artkal and MARD — and counts exactly how many beads of each color you need, so you can build from the chart and buy from the list.',
    'It is built and maintained by an independent developer in spare time. All image processing runs locally in your browser; your photos are never uploaded to any server. The tool is free to use and may show ads in the future to cover domain and hosting costs — core features will not be paywalled.',
    'Palette data comes from the open-source beadcolors project (MIT License). Perler, Hama, Artkal and MARD are trademarks of their respective owners; this site is not affiliated with or endorsed by them.',
  ],
  privacyTitle: 'Privacy Policy',
  privacy: [
    { h: 'Image processing', p: 'Photos you open are processed entirely in your browser\'s memory. They are not uploaded, stored, or transmitted to any server. Closing the page discards them.' },
    { h: 'Local storage', p: 'This site uses your browser\'s localStorage to remember preferences (language, theme, pattern settings) and your build progress. This data stays on your device, is never sent to us, and can be cleared at any time in your browser settings.' },
    { h: 'Cookies and advertising', p: 'This site currently shows no ads and sets no tracking cookies. If Google AdSense is enabled in the future, Google and its partners may use cookies to serve ads based on your visits to this and other websites. You will be able to opt out of personalized advertising in Google Ads Settings, and this policy will be updated when ads go live.' },
    { h: 'Third-party links', p: 'This site links to third-party websites such as GitHub. Their privacy practices are their own responsibility.' },
    { h: 'Contact', p: 'Questions about this policy: use the email address in the page footer.' },
  ],
  contactTitle: 'Contact',
  contact: [
    'Bug reports, feature requests, or a wrong color code — email ejuer_z@163.com. Every message gets read, but as a spare-time project replies can take a few days.',
    'You can also open an issue in the GitHub repository hooooolea/pixelweb.',
  ],
  footerLine: 'BeadPattern Studio · Photo to fuse bead pattern · Local processing · Nothing uploaded',
  footerContact: 'Feedback & contact: ',
  share: 'Share with a friend',
  shareTitle: 'BeadPattern Studio - Photo to fuse bead pattern',
  shareText: 'Turn a photo into a fuse bead pattern with real Perler/Hama/Artkal colors and an exact bead list. Free, no sign-up.',
  linkCopied: 'Link copied — send it to a friend',
  footerAbout: 'About',
  footerPrivacy: 'Privacy Policy',
  footerContactLink: 'Contact',
  footerGuide: 'Guide',
  alertBadImage: 'That image could not be read. Try another one (JPG / PNG / WebP / GIF).',
  noticeParamsChanged: 'Settings changed — manual edits cleared',
  noticeBlankCreated: 'Blank pattern created. Tap "Edit by hand" to start drawing.',
  fileText: 'text-pattern',
  fileBlank: 'blank-pattern',
  fileSample: 'sample-image',
  filePixelSuffix: 'pixel-art',
  fileChartSuffix: 'bead-pattern',
  fileCsvSuffix: 'shopping-list',
  chartSummary: (name, total, colors, beadMm, w, h) =>
    `${name} · ${total} beads · ${colors} colors · ${beadMm}mm beads, finished ≈ ${w}×${h}cm`,
  pdfTitle: (name, gw, gh, total, beadMm, w, h) =>
    `${name} · ${gw}×${gh} beads · ${total} total · ${beadMm}mm, finished ≈ ${w}×${h}cm`,
  pdfFooter: 'BeadPattern Studio ejuerz.com/pixelweb',
  pdfShopping: 'Shopping list',
  pdfShoppingCont: (n) => `Shopping list (continued ${n})`,
  pdfTile: (col, row, x1, x2, y1, y2) => `Column ${col} · Row ${row} (cols ${x1}–${x2}, rows ${y1}–${y2})`,
  csvHeaders: ['Code', 'Color name', 'Beads', 'Share'],
  csvTotal: 'Total',
  csvColors: (n) => `${n} colors`,
}

export const STRINGS: Record<Lang, Strings> = { zh, en }

/** 语言切换时同步文档标题/meta/html lang；中文为静态 HTML 默认值 */
export function applyLangToDocument(lang: Lang) {
  const t = STRINGS[lang]
  document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN'
  document.title = t.docTitle
  const setMeta = (selector: string, value: string) => {
    const el = document.querySelector(selector)
    if (el) el.setAttribute('content', value)
  }
  setMeta('meta[name="description"]', t.metaDescription)
  setMeta('meta[property="og:title"]', t.docTitle)
  setMeta('meta[property="og:description"]', t.metaDescription)
  setMeta('meta[property="og:locale"]', lang === 'en' ? 'en_US' : 'zh_CN')
  setMeta('meta[property="og:site_name"]', t.siteName)
  setMeta('meta[name="twitter:title"]', t.docTitle)
  setMeta('meta[name="twitter:description"]', t.metaDescription)
}
