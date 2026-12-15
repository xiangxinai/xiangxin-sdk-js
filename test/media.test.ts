import { expect, expectTypeOf, it } from 'vitest'
import { XiangxinClient, asset, box, span, noul, type BoxAnswer, type SpanAnswer } from '../src/index.js'
import { json, mockFetch } from './mock-fetch.js'

it('infers and preserves box, span and noul fields', async () => {
  const answers = {
    red: { type: 'box', box: { left: 0, top: 0, right: 1, bottom: 1 }, confidence: 1 },
    name: { type: 'span', spans: [{ path: '/text', start: 1, end: 3, text: '张伟', confidence: 0.9 }], confidence: 1 },
    missing: { type: 'span', spans: [], confidence: 0 },
    yes: { type: 'noul', noul: 1, probabilities: { yes: 1, no: 0 }, confidence: 1 },
  }
  const { fetch, calls } = mockFetch(json({ answers }))
  const client = new XiangxinClient({ apiKey: 'test', fetch })
  const result = await client.systemOne({
    state: { photo: '<pic>', text: '😀张伟' },
    assets: { '<pic>': asset(Buffer.from('abc'), 'png') },
    questions: { red: box('红色矩形'), name: span('人名'), missing: { type: 'span', instructions: '地址' }, yes: noul('红色？') },
  })
  expectTypeOf(result.answers.red).toEqualTypeOf<BoxAnswer>()
  expectTypeOf(result.answers.name).toEqualTypeOf<SpanAnswer>()
  expectTypeOf(result.answers.missing).toEqualTypeOf<SpanAnswer>()
  expectTypeOf(result.answers.yes.confidence).toEqualTypeOf<number | undefined>()
  expect(result.answers).toEqual(answers)
  expect(calls[0]!.body.assets['<pic>']).toEqual({ type: 'image', format: 'png', data_base64: 'YWJj' })
  expect(calls[0]!.body.questions.red).toEqual({ type: 'box', instructions: '红色矩形' })
})

it('encodes audio and video across base64 chunk boundaries', () => {
  const bytes = Buffer.alloc(65537, 173)
  expect(asset(bytes, 'mp4')).toEqual({ type: 'video', format: 'mp4', data_base64: bytes.toString('base64') })
  expect(asset(bytes.subarray(1, 2), 'wav').type).toBe('audio')
  expect(() => asset(new Uint8Array(), 'jpg')).toThrow()
})

it('rejects invalid localization requests before sending', async () => {
  const { fetch, calls } = mockFetch()
  const client = new XiangxinClient({ apiKey: 'test', fetch })
  for (const q of [{ type: 'span' }, { type: 'box', criteria: {} }]) {
    await expect(client.systemOne({ state: 'x', questions: { q: q as any } })).rejects.toThrow()
  }
  expect(calls).toHaveLength(0)
})
