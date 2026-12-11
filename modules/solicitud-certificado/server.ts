import 'server-only'

import { birthDateSchema } from '@/modules/shared/application/birth-date.schema'
import { studentRequestSchema } from '@/modules/shared/schemas/student-request.schema'

export const certificateStudentRequestSchema = studentRequestSchema.extend({ fechaNacimiento: birthDateSchema })

export {
  getCertificateCatalogs,
  getCertificateTexts,
  getCertificateTypes,
} from './infrastructure/server/certificate-catalog.repository'
export { validateCertificateRequest } from './infrastructure/server/certificate-price-validation'
