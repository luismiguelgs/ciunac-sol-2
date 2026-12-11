import { birthDateSchema } from '@/modules/shared/application/birth-date.schema'
import { paymentRequestFields, validatePaymentRequest } from '@/modules/shared/infrastructure/api/payment-fields'
import { z } from 'zod'
import { CERTIFICATE_LEVEL_IDS, CERTIFICATE_TYPE_IDS } from '../model'

const stringId = z.union([
  z.string().trim().min(1).refine((value) => !/^\d+$/.test(value) || Number(value) > 0),
  z.number().int().positive(),
]).transform(String)
const numericId = z.union([
  z.number().int().positive(),
  z.string().trim().regex(/^[1-9]\d*$/).transform(Number),
])
const amount = z.union([
  z.number().nonnegative(),
  z.string().trim().min(1).transform(Number),
]).refine((value) => Number.isFinite(value) && value >= 0)
const certificateTypeId = z.literal(CERTIFICATE_TYPE_IDS)
const isoDateTime = z.iso.datetime({ offset: true })

export const certificateMutationResponseSchema = z.object({
  id: stringId,
}).passthrough()

export const certificateStudentLookupResponseSchema = z.object({
  id: stringId,
  nombres: z.string().trim().min(1),
  apellidos: z.string().trim().min(1),
  celular: z.string().trim().nullish().transform((value) => value && /^\d{9}$/.test(value) ? value : ''),
  fechaNacimiento: z.unknown().transform((value) => {
    if (typeof value !== 'string') return ''
    const text = value.trim()
    // Keep the calendar date from the student record across time zones.
    const date = isoDateTime.safeParse(text).success ? text.slice(0, 10) : text
    const parsed = birthDateSchema.safeParse(date)
    return parsed.success ? parsed.data : ''
  }).default(''),
}).passthrough()

export const certificateRequestDtoSchema = z.object({
  estudianteId: z.string().trim().min(1).max(80),
  tipoSolicitudId: certificateTypeId,
  idiomaId: z.number().int().positive(),
  nivelId: z.literal(CERTIFICATE_LEVEL_IDS),
  estadoId: z.number().int().positive(),
  periodo: z.string().trim().min(1).max(80),
  alumnoCiunac: z.boolean(),
  ...paymentRequestFields,
  digital: z.boolean(),
}).strict().superRefine(validatePaymentRequest)

export const certificateTypeArraySchema = z.preprocess(
  filterCertificateTypes,
  z.array(z.object({
    id: numericId.pipe(certificateTypeId),
    solicitud: z.string().trim().min(1),
    precio: amount,
  }).passthrough()).min(1),
)

export const certificateLanguageArraySchema = z.array(z.object({
  id: numericId,
  nombre: z.string().trim().min(1),
}).passthrough()).min(1)

export const certificateFacultyArraySchema = z.array(z.object({
  id: numericId,
  nombre: z.string().trim().min(1),
  codigo: z.string().trim().min(1),
}).passthrough()).min(1)

export const certificateSchoolArraySchema = z.array(z.object({
  id: numericId,
  nombre: z.string().trim().min(1),
  facultadId: numericId,
}).passthrough()).min(1)

export const certificateTextArraySchema = z.array(z.object({
  codigo: z.string().trim().min(1),
  contenido: z.string().trim().min(1),
}).passthrough()).min(1)

export const certificateCargoResponseSchema = z.object({
  id: numericId,
  creadoEn: z.string().trim().min(1),
  pago: amount,
  numeroVoucher: z.string().trim().min(1).nullable().optional().transform((value) => value ?? null),
  fechaPago: z.string().trim().min(1).nullable().optional().transform((value) => value ?? null),
  estudiante: z.object({
    nombres: z.string().trim().min(1),
    apellidos: z.string().trim().min(1),
    numeroDocumento: z.string().trim().min(1),
  }).passthrough(),
  tiposSolicitud: z.object({
    id: certificateTypeId,
    solicitud: z.string().trim().min(1),
  }).passthrough(),
  idioma: z.object({ nombre: z.string().trim().min(1) }).passthrough(),
  nivel: z.object({ nombre: z.string().trim().min(1) }).passthrough(),
}).passthrough()

export type CertificateRequestDto = z.output<typeof certificateRequestDtoSchema>
export type CertificateStudentLookupResponseDto = z.output<typeof certificateStudentLookupResponseSchema>
export type CertificateTypeResponseDto = z.output<typeof certificateTypeArraySchema>[number]
export type CertificateLanguageResponseDto = z.output<typeof certificateLanguageArraySchema>[number]
export type CertificateFacultyResponseDto = z.output<typeof certificateFacultyArraySchema>[number]
export type CertificateSchoolResponseDto = z.output<typeof certificateSchoolArraySchema>[number]
export type CertificateTextResponseDto = z.output<typeof certificateTextArraySchema>[number]
export type CertificateCargoResponseDto = z.output<typeof certificateCargoResponseSchema>

function filterCertificateTypes(value: unknown): unknown {
  if (!Array.isArray(value)) return value
  return value.filter((item) => {
    if (!item || typeof item !== 'object') return false
    const id = Number((item as { id?: unknown }).id)
    return id >= Math.min(...CERTIFICATE_TYPE_IDS) && id <= Math.max(...CERTIFICATE_TYPE_IDS)
  })
}
