import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { POST as verify } from '@/app/api/security/otp/verify/route'
import { POST as notify } from '@/app/api/security/notifications/route'
import { PATCH as patchProxy, POST as proxy } from '@/app/api/ciunac/[...path]/route'
import { signIn } from '@/auth'
import { OtpSignInError } from '@/modules/security/server/auth-config'
import { SecurityError } from '@/modules/security/server/security-error'
import { readNewStudentVerifiedSession } from '@/modules/security/server/new-student-session'
import { readVerifiedSessionFromRequest, readOtpChallenge, writeVerifiedSession } from '@/modules/security/server/session'
import { ciunacRequest } from '@/modules/security/server/ciunac-client'
import { getNewStudentPrograms } from '@/modules/solicitud-nuevo/infrastructure/server/q10-program.repository'
import { createOtpChallenge } from '@/modules/security/server/otp'
import { readUploadProof, readRegistrationProof } from '@/modules/solicitud-nuevo/infrastructure/server/flow-session'
import { MAX_VOUCHER_FILE_BYTES } from '@/modules/shared/domain/voucher-file-policy'

vi.mock('@/auth', () => ({ signIn: vi.fn() }))
vi.mock('@/modules/solicitud-nuevo/infrastructure/server/flow-session', () => ({ readUploadProof: vi.fn(), readRegistrationProof: vi.fn(), saveRegistrationProof: vi.fn() }))
vi.mock('@/modules/security/server/new-student-session', () => ({ readNewStudentVerifiedSession: vi.fn() }))
vi.mock('@/modules/security/server/ciunac-client', () => ({ ciunacRequest: vi.fn() }))
vi.mock('@/modules/solicitud-nuevo/infrastructure/server/q10-program.repository', () => ({ getNewStudentPrograms: vi.fn() }))
vi.mock('@/modules/security/server/session', () => ({
  readVerifiedSessionFromRequest: vi.fn(), readConsultationSessionFromRequest: vi.fn(),
  readOtpChallenge: vi.fn(), writeVerifiedSession: vi.fn(), clearOtpChallenge: vi.fn(),
  writeOtpChallenge: vi.fn(), writeNotificationReceipt: vi.fn(),
  readServerOtpChallenge: vi.fn(), saveServerOtpChallenge: vi.fn(),
}))

const secret = 'test-only-secret-with-more-than-32-bytes'
const verified = { kind: 'verified-email' as const, email: 'test@example.test', purpose: 'NUEVO' as const, expiresAt: Date.now() + 900000 }
const body = {
  Primer_apellido: 'PRUEBA', Segundo_apellido: 'FICTICIA', Primer_nombre: 'ALUMNO', Email: verified.email,
  Codigo_tipo_identificacion: 'PE01', Numero_identificacion: '00000000', Genero: 'F',
  Fecha_nacimiento: '2000-01-01T00:00:00.000Z', Telefono: '900000000', Celular: '900000000', Codigo_programa: 'TEST',
  tipoEstudiante: 'PG', facultadId: null, escuelaId: null, codigo: null, imgDoc: 'https://drive.google.com/file/d/test-file/view',
}
function request(path: string, body: object, origin = 'https://portal.test') {
  return new NextRequest(`https://portal.test${path}`, { method: 'POST',
    headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(body) })
}
const context = () => ({ params: Promise.resolve({ path: ['q10', 'estudiantes'] }) })
const voucherContext = { params: Promise.resolve({ path: ['upload', 'vouchers'] }) }

function voucherRequest(form: FormData, origin = 'https://portal.test') {
  return new NextRequest('https://portal.test/api/ciunac/upload/vouchers', {
    method: 'POST', headers: { origin }, body: form,
  })
}
beforeEach(() => {
  vi.stubEnv('APP_BASE_URL', 'https://portal.test')
  vi.stubEnv('OTP_SESSION_SECRET', secret)
  vi.mocked(readNewStudentVerifiedSession).mockResolvedValue(null)
  vi.mocked(readVerifiedSessionFromRequest).mockReturnValue(null)
  vi.mocked(ciunacRequest).mockResolvedValue({ status: 'COMPLETED', estudiante: { id: '11111111-1111-4111-8111-111111111111', idQ10: 'test-q10', numeroDocumento: '00000000' }, programaRegistrado: true })
  vi.mocked(readRegistrationProof).mockResolvedValue(null)
  vi.mocked(readUploadProof).mockResolvedValue({ id: 'test-file', name: 'test.pdf', documentType: 'DNI', documentNumber: '00000000', viewLink: body.imgDoc, email: verified.email, expiresAt: Date.now() + 900000 })
  vi.mocked(getNewStudentPrograms).mockResolvedValue([{ code: 'TEST', name: 'Programa de prueba' }])
})

describe('TEST-SEG-009: shared voucher upload', () => {
  it.each(['CERTIFICADO', 'CONSTANCIA', 'UBICACION'] as const)('forwards the validated voucher from %s', async (purpose) => {
    vi.mocked(readVerifiedSessionFromRequest).mockReturnValue({ ...verified, purpose })
    const form = new FormData()
    const content = '%PDF-1.7\nsynthetic voucher'
    form.set('file', new File([content], 'voucher.pdf', { type: 'application/pdf' }))
    form.set('nombre', 'VOUCHER_PRUEBA')
    vi.mocked(ciunacRequest).mockImplementationOnce(async (_path, options) => {
      if (!(options?.body instanceof FormData)) throw new SecurityError('UPSTREAM_ERROR', 503, 'Multipart missing')
      return { id: 'test-voucher' }
    })

    const response = await proxy(voucherRequest(form), voucherContext)

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ id: 'test-voucher' })
    expect(ciunacRequest).toHaveBeenCalledExactlyOnceWith('upload/vouchers', { method: 'POST', body: expect.any(FormData) })
    const sent = vi.mocked(ciunacRequest).mock.calls[0][1]?.body as FormData
    const file = sent.get('file') as File
    expect(file.name).toBe('voucher.pdf')
    expect(await file.text()).toBe(content)
    expect(sent.get('nombre')).toBe('VOUCHER_PRUEBA')
  })

  it('rejects invalid vouchers before sending them upstream', async () => {
    vi.mocked(readVerifiedSessionFromRequest).mockReturnValue({ ...verified, purpose: 'CERTIFICADO' })
    const form = new FormData()
    form.set('file', new File(['not a PDF'], 'voucher.pdf', { type: 'application/pdf' }))
    expect((await proxy(voucherRequest(form), voucherContext)).status).toBe(400)

    form.set('file', new File([new Uint8Array(MAX_VOUCHER_FILE_BYTES + 256 * 1024 + 1)], 'voucher.pdf', { type: 'application/pdf' }))
    const oversized = voucherRequest(form)
    expect(oversized.headers.has('content-length')).toBe(false)
    expect((await proxy(oversized, voucherContext)).status).toBe(413)
    expect((await proxy(request('/api/ciunac/upload/vouchers', {}), voucherContext)).status).toBe(415)
    expect(ciunacRequest).not.toHaveBeenCalled()
  })

  it('applies session and origin checks before forwarding vouchers', async () => {
    const form = new FormData()
    expect((await proxy(voucherRequest(form), voucherContext)).status).toBe(401)
    vi.mocked(readVerifiedSessionFromRequest).mockReturnValue({ ...verified, purpose: 'BECA' })
    expect((await proxy(voucherRequest(form), voucherContext)).status).toBe(403)
    vi.mocked(readVerifiedSessionFromRequest).mockReturnValue({ ...verified, purpose: 'CERTIFICADO' })
    expect((await proxy(voucherRequest(form, 'https://another.test'), voucherContext)).status).toBe(403)
    expect(ciunacRequest).not.toHaveBeenCalled()
  })
})

describe('TEST-SEG-009: feature validation at the route boundary', () => {
  const requestContext = { params: Promise.resolve({ path: ['solicitudes'] }) }

  it('validates certificate type and current price before forwarding', async () => {
    vi.mocked(readVerifiedSessionFromRequest).mockReturnValue({ ...verified, purpose: 'CERTIFICADO' })
    const certificate = { estudianteId: 'test-student', tipoSolicitudId: 1, idiomaId: 1, nivelId: 1,
      estadoId: 1, periodo: '2026-12', alumnoCiunac: false, pago: 0, digital: false }
    expect((await proxy(request('/api/ciunac/solicitudes', { ...certificate, tipoSolicitudId: 7 }), requestContext)).status).toBe(403)
    expect(ciunacRequest).not.toHaveBeenCalled()

    vi.mocked(ciunacRequest).mockResolvedValueOnce([{ id: 1, solicitud: 'Prueba', precio: 20 }])
    expect((await proxy(request('/api/ciunac/solicitudes', certificate), requestContext)).status).toBe(409)
    expect(ciunacRequest).toHaveBeenCalledExactlyOnceWith('tipossolicitud')

    vi.mocked(ciunacRequest).mockResolvedValueOnce([{ id: 1, solicitud: 'Prueba', precio: 0 }])
      .mockResolvedValueOnce({ id: 'test-request' })
    expect((await proxy(request('/api/ciunac/solicitudes', certificate), requestContext)).status).toBe(200)
    expect(ciunacRequest).toHaveBeenLastCalledWith('solicitudes', { method: 'POST', body: certificate })
  })

  it('blocks unfinished writes at the portal instead of sending an empty body', async () => {
    vi.mocked(readVerifiedSessionFromRequest).mockReturnValue({ ...verified, purpose: 'BECA' })
    expect((await proxy(request('/api/ciunac/solicitudbecas', {}), { params: Promise.resolve({ path: ['solicitudbecas'] }) })).status).toBe(403)
    expect((await proxy(request('/api/ciunac/upload/becas', {}), { params: Promise.resolve({ path: ['upload', 'becas'] }) })).status).toBe(403)
    vi.mocked(readVerifiedSessionFromRequest).mockReturnValue({ ...verified, purpose: 'UBICACION' })
    expect((await proxy(request('/api/ciunac/solicitudes', { request: { tipoSolicitudId: 7 } }), requestContext)).status).toBe(403)
    expect(ciunacRequest).not.toHaveBeenCalled()
  })
})

describe('TEST-SC-005: student validation by purpose', () => {
  const student = {
    nombres: 'ALUMNO', apellidos: 'PRUEBA', tipoDocumento: 'DNI',
    numeroDocumento: '00000000', celular: '900000000', email: ' TEST@example.test ',
  }
  const url = '/api/ciunac/estudiantes'
  const studentContext = { params: Promise.resolve({ path: ['estudiantes'] }) }

  it('TEST-SC-007: rejects certificate student creation and validates updates', async () => {
    vi.mocked(readVerifiedSessionFromRequest).mockReturnValue({ ...verified, purpose: 'CERTIFICADO' })
    const body = { ...student, fechaNacimiento: '2000-01-01' }
    const update = (data: typeof student & { fechaNacimiento?: string }) => patchProxy(
      new NextRequest(`https://portal.test${url}/test-student`, {
        method: 'PATCH', headers: { origin: 'https://portal.test', 'content-type': 'application/json' },
        body: JSON.stringify(data),
      }),
      { params: Promise.resolve({ path: ['estudiantes', 'test-student'] }) },
    )
    expect((await proxy(request(url, body), studentContext)).status).toBe(403)
    expect((await update(student)).status).toBe(400)
    expect((await update({ ...body, fechaNacimiento: '2000-02-30' })).status).toBe(400)
    expect((await update({ ...body, email: 'other@example.test' })).status).toBe(403)
    expect(ciunacRequest).not.toHaveBeenCalled()

    vi.mocked(ciunacRequest).mockResolvedValue({ id: 'test-student' })
    expect((await update(body)).status).toBe(200)
    expect(ciunacRequest).toHaveBeenCalledExactlyOnceWith('estudiantes/test-student', {
      method: 'PATCH', body: { ...body, email: verified.email },
    })
  })

  it('accepts the common student shape for constancias and rejects writes from ubicación', async () => {
    vi.mocked(readVerifiedSessionFromRequest).mockReturnValue({ ...verified, purpose: 'UBICACION' })
    expect((await proxy(request(url, student), studentContext)).status).toBe(403)
    expect(ciunacRequest).not.toHaveBeenCalled()
    vi.mocked(readVerifiedSessionFromRequest).mockReturnValue({ ...verified, purpose: 'CONSTANCIA' })
    vi.mocked(ciunacRequest).mockResolvedValue({ id: 'test-student' })
    expect((await proxy(request(url, student), studentContext)).status).toBe(200)
    expect(ciunacRequest).toHaveBeenCalledExactlyOnceWith('estudiantes', {
      method: 'POST', body: { ...student, email: verified.email },
    })
  })
})

describe('NUEVO OTP bridge and legacy compatibility', () => {
  it('starts Auth.js Credentials and keeps the public success shape', async () => {
    const response = await verify(request('/api/security/otp/verify', { email: verified.email, purpose: 'NUEVO', code: '123456' }))
    expect(await response.json()).toEqual({ ok: true })
    expect(signIn).toHaveBeenCalledWith('email-otp', { email: verified.email, code: '123456', redirect: false })
    expect(writeVerifiedSession).not.toHaveBeenCalled()
    expect(ciunacRequest).not.toHaveBeenCalled()
  })
  it('maps OTP rejection to the existing error envelope', async () => {
    vi.mocked(signIn).mockRejectedValueOnce(new OtpSignInError(new SecurityError('MAX_ATTEMPTS', 429, 'private diagnostic')))
    const response = await verify(request('/api/security/otp/verify', { email: verified.email, purpose: 'NUEVO', code: '123456' }))
    expect(response.status).toBe(429)
    const result = await response.json()
    expect(result).toMatchObject({ ok: false, error: { code: 'MAX_ATTEMPTS' }, correlationId: expect.any(String) })
    expect(JSON.stringify(result)).not.toContain('private diagnostic')
  })
  it('keeps other OTP purposes on their existing session mechanism', async () => {
    const { challenge } = createOtpChallenge({ email: verified.email, purpose: 'BECA', secret, generateCode: () => '123456' })
    vi.mocked(readOtpChallenge).mockReturnValue(challenge)
    const response = await verify(request('/api/security/otp/verify', { email: verified.email, purpose: 'BECA', code: '123456' }))
    expect(response.status).toBe(200)
    expect(writeVerifiedSession).toHaveBeenCalledWith(expect.anything(), verified.email, 'BECA')
    expect(signIn).not.toHaveBeenCalled()
  })
})

describe('TEST-SEG-007..009: deny before external calls', () => {
  it('does not accept a legacy NUEVO cookie for registration or REGISTER', async () => {
    vi.mocked(readVerifiedSessionFromRequest).mockReturnValue(verified)
    expect((await proxy(request('/api/ciunac/q10/estudiantes', body), context())).status).toBe(401)
    expect((await notify(request('/api/security/notifications', { type: 'REGISTER', reference: '00000000' }))).status).toBe(401)
    expect(ciunacRequest).not.toHaveBeenCalled()
    expect(getNewStudentPrograms).not.toHaveBeenCalled()
  })
  it('rejects forged origin before OTP sign-in or notification', async () => {
    vi.mocked(readNewStudentVerifiedSession).mockResolvedValue(verified)
    expect((await verify(request('/api/security/otp/verify', {}, 'https://attacker.test'))).status).toBe(403)
    expect((await notify(request('/api/security/notifications', { type: 'REGISTER', reference: '00000000' }, 'https://attacker.test'))).status).toBe(403)
    expect(signIn).not.toHaveBeenCalled()
    expect(ciunacRequest).not.toHaveBeenCalled()
  })
  it('revalidates body email and program with the Auth.js identity', async () => {
    vi.mocked(readNewStudentVerifiedSession).mockResolvedValue(verified)
    expect((await proxy(request('/api/ciunac/q10/estudiantes', { ...body, Email: 'other@example.test' }), context())).status).toBe(422)
    expect(ciunacRequest).not.toHaveBeenCalled()
    vi.mocked(getNewStudentPrograms).mockResolvedValueOnce([])
    expect((await proxy(request('/api/ciunac/q10/estudiantes', body), context())).status).toBe(422)
    expect(ciunacRequest).not.toHaveBeenCalled()
    expect((await proxy(request('/api/ciunac/q10/estudiantes', body), context())).status).toBe(200)
    const { codigo, ...providerBody } = body
    void codigo
    expect(ciunacRequest).toHaveBeenCalledExactlyOnceWith('q10/estudiantes', { method: 'POST', body: providerBody })
  })
  it('takes REGISTER recipient from the session and preserves receipt issuance', async () => {
    vi.mocked(readNewStudentVerifiedSession).mockResolvedValue(verified)
    vi.mocked(readRegistrationProof).mockResolvedValue({ email: verified.email, documentNumber: '00000000', codigo: null, status: 'completed', expiresAt: Date.now() + 900000, requestHash: 'test' })
    const response = await notify(request('/api/security/notifications', { type: 'REGISTER', reference: '00000000' }))
    expect(response.status).toBe(202)
    expect(await response.json()).toMatchObject({ ok: true, receiptId: expect.any(String) })
    expect(ciunacRequest).toHaveBeenCalledExactlyOnceWith('mailer', { method: 'POST', body: { type: 'REGISTER', email: verified.email, user: '00000000' } })
  })
  it('does not grant student read/write or other notification purposes through Auth.js', async () => {
    vi.mocked(readNewStudentVerifiedSession).mockResolvedValue(verified)
    expect((await proxy(request('/api/ciunac/estudiantes', {}), { params: Promise.resolve({ path: ['estudiantes'] }) })).status).toBe(401)
    expect((await notify(request('/api/security/notifications', { type: 'BECA', reference: '00000000' }))).status).toBe(401)
    expect(ciunacRequest).not.toHaveBeenCalled()
    expect(readNewStudentVerifiedSession).not.toHaveBeenCalled()
  })
  it('retains legacy permissions and recipient for other notifications', async () => {
    vi.mocked(readVerifiedSessionFromRequest).mockReturnValue({ ...verified, purpose: 'BECA' })
    const response = await notify(request('/api/security/notifications', { type: 'BECA', reference: '00000000' }))
    expect(response.status).toBe(202)
    expect(readNewStudentVerifiedSession).not.toHaveBeenCalled()
  })
})
