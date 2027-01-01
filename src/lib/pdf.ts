// 极简 PDF 生成器：把若干 canvas 页以 JPEG 嵌入 A4 PDF，零依赖
export function canvasesToPdf(pages: HTMLCanvasElement[]): Blob {
  const encoder = new TextEncoder()
  const chunks: Uint8Array[] = []
  const offsets: number[] = []
  let length = 0
  const push = (data: Uint8Array | string) => {
    const bytes = typeof data === 'string' ? encoder.encode(data) : data
    chunks.push(bytes)
    length += bytes.length
  }
  const obj = (id: number, body: string | Uint8Array, stream?: Uint8Array) => {
    offsets[id] = length
    push(`${id} 0 obj\n`)
    push(body)
    if (stream) {
      push('\nstream\n')
      push(stream)
      push('\nendstream')
    }
    push('\nendobj\n')
  }
  const jpegBytes = (canvas: HTMLCanvasElement): Uint8Array => {
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92)
    const bin = atob(dataUrl.split(',')[1])
    const bytes = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
    return bytes
  }

  push('%PDF-1.4\n')
  const pageIds: number[] = []
  let nextId = 3
  const pageObjs: { pageId: number; contentId: number; imageId: number; canvas: HTMLCanvasElement }[] = []
  for (const canvas of pages) {
    pageObjs.push({ pageId: nextId++, contentId: nextId++, imageId: nextId++, canvas })
    pageIds.push(pageObjs[pageObjs.length - 1].pageId)
  }
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>')
  obj(2, `<< /Type /Pages /Kids [${pageIds.map((i) => `${i} 0 R`).join(' ')}] /Count ${pageIds.length} >>`)
  for (const { pageId, contentId, imageId, canvas } of pageObjs) {
    // A4: 595 x 842 pt
    obj(pageId, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im ${imageId} 0 R >> >> /Contents ${contentId} 0 R >>`)
    const content = `q 595 0 0 842 0 0 cm /Im Do Q`
    obj(contentId, `<< /Length ${content.length} >>`, encoder.encode(content))
    const jpg = jpegBytes(canvas)
    obj(
      imageId,
      `<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>`,
      jpg,
    )
  }
  const xrefStart = length
  const count = nextId
  push(`xref\n0 ${count}\n`)
  push('0000000000 65535 f \n')
  for (let i = 1; i < count; i++) {
    push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`)
  }
  push(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`)
  return new Blob(chunks as BlobPart[], { type: 'application/pdf' })
}
