import { z } from 'zod'
import { birthDateSchema } from '../application/birth-date.schema'

const shortText = z.string().trim().max(254)
const documentReference = z.string().trim().min(1).max(2048).refine(
  (value) => value.startsWith('/') || /^https?:\/\//i.test(value),
)

export const studentRequestSchema = z.object({
  nombres: shortText.min(1),
  apellidos: shortText.min(1),
  tipoDocumento: z.enum(['DNI', 'CE', 'PASAPORTE']),
  numeroDocumento: z.string().trim().min(8).max(12).regex(/^[A-Za-z0-9]+$/),
  celular: z.string().trim().min(7).max(20),
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
  fechaNacimiento: birthDateSchema.optional(),
  facultadId: z.number().int().positive().optional(),
  escuelaId: z.number().int().positive().optional(),
  codigo: shortText.optional(),
  imgDoc: documentReference.optional(),
}).strict()
