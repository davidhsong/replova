import { extractText, getDocumentProxy } from 'unpdf'
import { textLimit } from './contextConnectorText'

export const workspaceDocumentMaxBytes = 3_500_000
const maxPdfPages = 200
export class WorkspaceDocumentError extends Error {}

function decodeText(bytes: Uint8Array) {
  const encoding = bytes[0]===0xff&&bytes[1]===0xfe?'utf-16le':bytes[0]===0xfe&&bytes[1]===0xff?'utf-16be':'utf-8'
  try {
    const text=new TextDecoder(encoding,{fatal:true}).decode(bytes)
    if (/[\u0000-\u0008\u000b\u000e-\u001f]/.test(text)) throw new Error('Control characters')
    return text
  } catch {
    throw new WorkspaceDocumentError('Choose a plain-text file saved as UTF-8 or UTF-16.')
  }
}

async function pdfText(bytes: Uint8Array) {
  if (new TextDecoder().decode(bytes.subarray(0,5))!=='%PDF-')
    throw new WorkspaceDocumentError('This file is not a valid PDF.')
  try {
    const pdf=await getDocumentProxy(bytes, {stopAtErrors:true})
    try {
      if (pdf.numPages>maxPdfPages) throw new WorkspaceDocumentError('Choose a PDF with 200 pages or fewer.')
      const {text:pages}=await extractText(pdf,{mergePages:false})
      if (!pages.some(page=>page.trim())) throw new WorkspaceDocumentError('This PDF has no selectable text. Run OCR or upload a text copy.')
      return pages.map((page,index)=>'Page '+(index+1)+'\n'+(page.trim()||'[No selectable text on this page]')).join('\n\n')
    } finally {
      await pdf.loadingTask.destroy()
    }
  } catch (error) {
    if(error instanceof WorkspaceDocumentError) throw error
    throw new WorkspaceDocumentError('Replova could not read this PDF. Choose an unencrypted, readable copy.')
  }
}

export async function readWorkspaceDocument(file: File) {
  const pdf=/\.pdf$/i.test(file.name)
  const text=/\.txt$/i.test(file.name)
  if(!pdf&&!text) throw new WorkspaceDocumentError('Choose a PDF or plain-text (.txt) file.')
  if (file.size>workspaceDocumentMaxBytes) throw new WorkspaceDocumentError('Choose a file smaller than 3.5 MB.')
  const bytes=new Uint8Array(await file.arrayBuffer())
  const body=(pdf?await pdfText(bytes):decodeText(bytes)).replaceAll('\0','').replace(/\r\n?/g,'\n').trim()
  if (!body) throw new WorkspaceDocumentError('This document has no readable text.')
  if (body.length>textLimit) throw new WorkspaceDocumentError('This document has more than 180,000 characters. Split it into smaller files.')
  const title=file.name.replace(/[\u0000-\u001f]/g,'').trim().slice(0,200)
  return {title,body}
}
