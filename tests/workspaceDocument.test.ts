import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { Document, Page, renderToBuffer, Text } from '@react-pdf/renderer'
import { readWorkspaceDocument } from '../lib/workspaceDocument'

test('workspace documents extract every selectable PDF page in order', async () => {
  const pdf = await renderToBuffer(createElement(Document, {},
    createElement(Page, {}, createElement(Text, {}, 'Opening procedures')),
    createElement(Page, {}, createElement(Text, {}, 'Final page rule is willow.')),
  ))
  const result = await readWorkspaceDocument(new File([new Uint8Array(pdf)], 'Procedures.pdf', {type:'application/pdf'}))
  assert.equal(result.title,'Procedures.pdf')
  assert.match(result.body,/Page 1\nOpening procedures[\s\S]+Page 2\nFinal page rule is willow\./)
})

test('workspace uploads preserve whole text and reject misleading, empty and oversized files', async () => {
  const contents = 'Morning checklist\r\n'.repeat(4900)+'Final line is indigo.'
  const result=await readWorkspaceDocument(new File([contents],'Checklist.txt'))
  assert.equal(result.body,contents.replaceAll('\r\n','\n'))
  await assert.rejects(readWorkspaceDocument(new File(['text'],'report.docx')), /Choose a PDF or/)
  await assert.rejects(readWorkspaceDocument(new File(['fake'],'report.pdf')), /not a valid PDF/)
  await assert.rejects(readWorkspaceDocument(new File(['  '],'empty.txt')), /no readable text/)
  await assert.rejects(readWorkspaceDocument(new File(['a'.repeat(180001)],'long.txt')), /180,000 characters/)
})
