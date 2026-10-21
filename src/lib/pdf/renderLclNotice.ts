import { renderToBuffer, Font } from '@react-pdf/renderer'
import { createElement } from 'react'
import fs from 'fs'
import path from 'path'
import { LclArrivalNoticePDF } from '@/components/lclClients/LclArrivalNoticePDF'
import type { LclNoticeData } from '@/lib/lclNotice'

// Misma fuente CJK que el HBL: descripciones en chino no salen en blanco.
let cjkFont: boolean | null = null
function ensureCJKFont(): boolean {
  if (cjkFont !== null) return cjkFont
  const fontPath = path.join(process.cwd(), 'public', 'fonts', 'NotoSansSC-Regular.otf')
  cjkFont = fs.existsSync(fontPath)
  if (cjkFont) Font.register({ family: 'NotoSansSC', src: fontPath })
  return cjkFont
}

let logo: string | null | undefined
function logoBase64(): string | null {
  if (logo !== undefined) return logo
  const p = path.join(process.cwd(), 'public', 'images', 'TP-Logo.png')
  logo = fs.existsSync(p) ? `data:image/png;base64,${fs.readFileSync(p).toString('base64')}` : null
  return logo
}

export async function renderLclNoticePdf(data: LclNoticeData): Promise<Buffer> {
  const cjk = ensureCJKFont()
  return renderToBuffer(createElement(LclArrivalNoticePDF, { data, logoBase64: logoBase64(), cjkFont: cjk }) as any)
}
