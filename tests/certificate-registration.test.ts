import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  CertificateStudentNotFoundError,
  findCertificateStudent,
  saveCertificateRegistration,
  sendCertificateNotification,
} from '@/modules/solicitud-certificado/client'
import type { SolicitudCertificado } from '@/modules/solicitud-certificado/model'

const solicitud: SolicitudCertificado = {
  email: 'test@example.test',
  basicData: {
    typeId: 1, languageId: 1, levelId: 1, names: 'Alumno', lastNames: 'Prueba',
    documentType: 'DNI', documentNumber: '00000000', phone: '900000000',
    birthDate: '2000-01-01', existingStudentId: 'student', isUnacStudent: false,
  },
  payment: { amount: 0, voucher: null },
}

afterEach(() => vi.unstubAllGlobals())

describe('TEST-SC-006: certificate student lookup', () => {
  it.each([
    [null, ''],
    [undefined, ''],
    ['1234567', ''],
    [' 900000000 ', '900000000'],
  ])('preserves the student with stored phone %s', async (celular, expectedPhone) => {
    const fetch = vi.fn().mockResolvedValue(Response.json({
      id: 'existing-student', nombres: 'Alumno', apellidos: 'Prueba', celular,
    }))
    vi.stubGlobal('fetch', fetch)

    await expect(findCertificateStudent('00000002')).resolves.toEqual({
      id: 'existing-student', names: 'Alumno', lastNames: 'Prueba', phone: expectedPhone,
      birthDate: '',
    })
    expect(fetch).toHaveBeenCalledWith('/api/ciunac/estudiantes/buscar/00000002', expect.objectContaining({ method: 'GET' }))
  })

  it.each([
    ['2000-02-29', '2000-02-29'],
    ['2000-02-29T00:00:00.000Z', '2000-02-29'],
    ['2000-02-29T23:00:00-05:00', '2000-02-29'],
    ['2001-02-29', ''],
    ['2000-02-29Ttexto', ''],
    ['9999-12-31', ''],
    [null, ''],
  ])('preserves the student and fills a valid stored birth date (%s)', async (fechaNacimiento, birthDate) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({
      id: 'existing-student', nombres: 'Alumno', apellidos: 'Prueba', celular: null, fechaNacimiento,
    })))

    await expect(findCertificateStudent('00000002')).resolves.toMatchObject({ id: 'existing-student', birthDate })
  })

  it('returns no match for an empty response and preserves a lookup failure', async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(Response.json({ ok: false, error: { code: 'UPSTREAM_ERROR' } }, { status: 404 }))
    vi.stubGlobal('fetch', fetch)

    await expect(findCertificateStudent('00000002')).resolves.toBeNull()
    await expect(findCertificateStudent('00000002')).rejects.toMatchObject({ status: 404 })
  })
})

describe('TEST-SC-002/003/007: certificate registration HTTP contract', () => {
  it('updates the existing student and creates a free request before notifying', async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.json({ id: 'student' }))
      .mockResolvedValueOnce(Response.json({ id: 42 }))
      .mockResolvedValueOnce(Response.json({ receiptId: 'receipt' }))
    vi.stubGlobal('fetch', fetch)
    const requestId = await saveCertificateRegistration(solicitud)
    expect(requestId).toBe('42')
    await expect(sendCertificateNotification(requestId)).resolves.toBe('receipt')
    expect(fetch.mock.calls.map(([url, options]) => [url, options.method])).toEqual([
      ['/api/ciunac/estudiantes/student', 'PATCH'], ['/api/ciunac/solicitudes', 'POST'],
      ['/api/security/notifications', 'POST'],
    ])
    const body = JSON.parse(fetch.mock.calls[1][1].body)
    expect(body).toMatchObject({ estudianteId: 'student', pago: 0, digital: false, periodo: /^\d{6}$/ })
    expect(body).not.toHaveProperty('imgVoucher')
  })

  it('stops before any write without a student ID', async () => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    await expect(saveCertificateRegistration({
      ...solicitud, basicData: { ...solicitud.basicData, existingStudentId: null },
    })).rejects.toBeInstanceOf(CertificateStudentNotFoundError)
    expect(fetch).not.toHaveBeenCalled()
  })

  it.each([204, 404])('stops after PATCH returns %d for a missing student', async (status) => {
    const fetch = vi.fn().mockResolvedValue(new Response(null, { status }))
    vi.stubGlobal('fetch', fetch)
    await expect(saveCertificateRegistration(solicitud)).rejects.toBeInstanceOf(CertificateStudentNotFoundError)
    expect(fetch).toHaveBeenCalledExactlyOnceWith('/api/ciunac/estudiantes/student', expect.objectContaining({ method: 'PATCH' }))
  })

  it('does not create a request when the update returns a different student ID', async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json({ id: 'other-student' }))
    vi.stubGlobal('fetch', fetch)
    await expect(saveCertificateRegistration(solicitud)).rejects.toMatchObject({ code: 'EXTERNAL_SERVICE' })
    expect(fetch).toHaveBeenCalledExactlyOnceWith('/api/ciunac/estudiantes/student', expect.objectContaining({ method: 'PATCH' }))
  })

  it('updates an existing student, sends the voucher and retries mail with the saved request ID', async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.json({ id: 'student' }))
      .mockResolvedValueOnce(Response.json({ id: 42 }))
      .mockResolvedValueOnce(Response.json({}, { status: 503 }))
      .mockResolvedValueOnce(Response.json({ receiptId: 'receipt' }))
    vi.stubGlobal('fetch', fetch)
    const paidRequest: SolicitudCertificado = {
      ...solicitud,
      basicData: { ...solicitud.basicData, existingStudentId: 'student', typeId: 2 },
      payment: { amount: 20, voucher: { number: '000000000000001', paidAt: '2026-11-20T00:00:00.000Z', url: '/test-voucher.pdf' } },
    }
    const requestId = await saveCertificateRegistration(paidRequest)
    expect(requestId).toBe('42')
    await expect(sendCertificateNotification(requestId)).rejects.toMatchObject({ status: 503 })
    await expect(sendCertificateNotification(requestId)).resolves.toBe('receipt')
    expect(fetch.mock.calls.map(([url, options]) => [url, options.method])).toEqual([
      ['/api/ciunac/estudiantes/student', 'PATCH'], ['/api/ciunac/solicitudes', 'POST'],
      ['/api/security/notifications', 'POST'], ['/api/security/notifications', 'POST'],
    ])
    expect(JSON.parse(fetch.mock.calls[1][1].body)).toMatchObject({
      pago: 20, numeroVoucher: '000000000000001', fechaPago: '2026-11-20T00:00:00.000Z',
      imgVoucher: '/test-voucher.pdf', digital: true,
    })
    for (const [, options] of fetch.mock.calls.slice(2)) {
      expect(JSON.parse(options.body)).toEqual({ type: 'CERTIFICADO', reference: '42' })
    }
  })
})
