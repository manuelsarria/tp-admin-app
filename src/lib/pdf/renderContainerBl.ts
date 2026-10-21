import { renderToBuffer, Font } from '@react-pdf/renderer'
import { createElement } from 'react'
import fs from 'fs'
import path from 'path'
import { ContainerBLPDF } from '@/components/clientContainers/ContainerBLPDF'
import type { ContainerBlData } from '@/lib/containerBl'

// Misma fuente CJK que el HBL de LCL: descripciones en chino no salen en blanco.
let cjkFont: boolean | null = null
function ensureCJKFont(): boolean {
  if (cjkFont !== null) return cjkFont
  const fontPath = path.join(process.cwd(), 'public', 'fonts', 'NotoSansSC-Regular.otf')
  cjkFont = fs.existsSync(fontPath)
  if (cjkFont) Font.register({ family: 'NotoSansSC', src: fontPath })
  return cjkFont
}

// Mismo logo que el HBL de LCL (ojo: en Linux importan las mayúsculas).
let logo: string | null | undefined
function logoBase64(): string | null {
  if (logo !== undefined) return logo
  const p = path.join(process.cwd(), 'public', 'images', 'TP-Logo.png')
  logo = fs.existsSync(p) ? `data:image/png;base64,${fs.readFileSync(p).toString('base64')}` : null
  return logo
}

export async function renderContainerBlPdf(data: ContainerBlData): Promise<Buffer> {
  const cjk = ensureCJKFont()
  return renderToBuffer(createElement(ContainerBLPDF, { data, logoBase64: logoBase64(), cjkFont: cjk }) as any)
}
