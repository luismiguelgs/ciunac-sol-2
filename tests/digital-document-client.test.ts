import { afterEach, expect, it, vi } from 'vitest'
import {
  confirmDigitalDocumentAcceptance,
  findDigitalDocument,
} from '@/modules/consulta-solicitud/infrastructure/digital-document.client'

afterEach(() => vi.unstubAllGlobals())

it('reads certificates and confirms acceptance through the shared CIUNAC proxy client', async () => {
  const fetch = vi.fn()
    .mockResolvedValueOnce(Response.json({
      id: 'document-42', solicitudId: 42, numeroDocumento: '00000000',
      idioma: 'Inglés', url: 'https://files.example.test/test.pdf', aceptado: false,
    }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
  vi.stubGlobal('fetch', fetch)

  const document = await findDigitalDocument({ kind: 'certificate', requestId: 42 })
  expect(document).toMatchObject({ id: 'document-42', descriptor: 'Inglés', accepted: false })
  await expect(confirmDigitalDocumentAcceptance({ kind: 'certificate', documentId: 'document-42' })).resolves.toBeUndefined()
  expect(fetch.mock.calls.map(([url, options]) => [url, options.method])).toEqual([
    ['/api/ciunac/certificados/solicitud/42', 'GET'],
    ['/api/ciunac/certificados/document-42', 'PATCH'],
  ])
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({ aceptado: true, fechaAceptacion: expect.any(String) })
})

it('continues to return null for a constancia absent from the proxy', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({}, { status: 404 })))
  await expect(findDigitalDocument({ kind: 'constancia', requestId: 42 })).resolves.toBeNull()
})
