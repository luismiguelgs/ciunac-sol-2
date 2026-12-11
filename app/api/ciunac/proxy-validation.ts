import 'server-only'

import type { NextRequest } from 'next/server'
import { z } from 'zod'
import {
  isRequestTypeAllowedForPurpose,
  type CiunacProxyMethod,
  type CiunacProxyOperation,
} from '@/app/api/ciunac/proxy-policy'
import { readJsonBody } from '@/modules/security/server/request-security'
import type { VerifiedSession } from '@/modules/security/server/session'
import { SecurityError } from '@/modules/security/server/security-error'
import { readVoucherUpload } from '@/modules/security/server/voucher-upload-validation'
import { studentRequestSchema } from '@/modules/shared/schemas/student-request.schema'

// Valida forma, no propiedad: hoy acepta un boolean y una fecha proporcionados por el cliente.
const digitalAcceptanceSchema = z.object({
  aceptado: z.boolean(),
  fechaAceptacion: z.string().datetime(),
}).strict()

const requestCargoTypeSchema = z.object({
  tiposSolicitud: z.object({
    id: z.union([
      z.number().int().positive(),
      z.string().trim().regex(/^[1-9]\d*$/).transform(Number),
    ]),
  }).passthrough(),
}).passthrough()

/** Valida las operaciones compartidas que el handler puede reenviar. */
export async function validateCiunacProxyBody(
  request: NextRequest,
  method: CiunacProxyMethod,
  operation: CiunacProxyOperation,
  verified: VerifiedSession | null,
  studentSchema: z.ZodType<z.output<typeof studentRequestSchema>> = studentRequestSchema,
): Promise<unknown> {
  if (method === 'GET') return undefined
  if (operation === 'digital-document.accept') {
    return parseOrReject(digitalAcceptanceSchema, await readJsonBody(request), 'Digital document status is invalid')
  }
  const session = requireVerifiedSession(verified)
  if (operation === 'voucher.upload' && method === 'POST') return readVoucherUpload(request)
  if (operation === 'student.create' || (operation === 'student.write' && session.purpose !== 'UBICACION')) {
    const student = parseOrReject(studentSchema, await readJsonBody(request), 'Student payload is invalid')
    assertVerifiedEmail(student.email, session)
    return student
  }
  throw new SecurityError('FORBIDDEN', 403, 'API operation has no active write validator')
}

/** Comprueba el tipo del cargo contra el flujo OTP; no valida las otras respuestas del proxy. */
export function validateCiunacProxyResponse(
  operation: CiunacProxyOperation,
  value: unknown,
  verified: VerifiedSession | null,
): void {
  if (operation !== 'request.cargo.read') return
  const session = requireVerifiedSession(verified)
  const result = requestCargoTypeSchema.safeParse(value)
  if (!result.success) {
    throw new SecurityError('UPSTREAM_ERROR', 502, 'Request cargo response is invalid')
  }
  if (!isRequestTypeAllowedForPurpose(result.data.tiposSolicitud.id, session.purpose)) {
    throw new SecurityError('FORBIDDEN', 403, 'Request cargo does not belong to this flow')
  }
}

// La sesion es la autoridad del correo; un body manipulado no puede sustituirlo.
function assertVerifiedEmail(email: string, session: VerifiedSession): void {
  if (email.trim().toLowerCase() !== session.email.toLowerCase()) {
    throw new SecurityError('FORBIDDEN', 403, 'Email does not match verified session')
  }
}

// Guarda interna para ramas de registro; la aceptacion digital usa otra clase de sesion.
function requireVerifiedSession(session: VerifiedSession | null): VerifiedSession {
  if (!session) throw new SecurityError('UNAUTHORIZED', 401, 'Verified session is required')
  return session
}

// Devuelve el valor transformado por Zod, sin exponer detalles de sus errores al navegador.
function parseOrReject<T>(schema: z.ZodType<T>, value: unknown, message: string): T {
  const result = schema.safeParse(value)
  if (!result.success) throw new SecurityError('INVALID_REQUEST', 400, message)
  return result.data
}
