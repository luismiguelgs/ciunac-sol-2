'use client'

import { AppError, normalizeAppError } from '@/modules/shared/application/errors/app-error'
import { mailApiRepository } from '@/modules/shared/infrastructure/api/mail-api.repository'
import { apiFetch, apiFetchOptional } from '@/modules/shared/infrastructure/http/ciunac-proxy-client'
import { parseExternalResponse } from '@/modules/shared/infrastructure/validation/external-response'
import {
  isCertificateDocumentNumber,
  normalizeCertificateDocumentNumber,
  type CertificateCargo,
  type CertificateStudentLookup,
  type SolicitudCertificado,
} from './model'
import { parseSolicitudCertificado } from './schemas'
import {
  toCertificateCargo,
  toCertificateRequestDto,
  toCertificateStudentLookup,
  toCertificateStudentRequestDto,
} from './infrastructure/certificate-api.mapper'
import {
  certificateCargoResponseSchema,
  certificateStudentLookupResponseSchema,
  certificateMutationResponseSchema,
} from './infrastructure/certificate-api.schemas'

export class CertificateStudentNotFoundError extends AppError {
  constructor() {
    super({ code: 'VALIDATION', status: 404, message: 'No se encontró la ficha del estudiante.' })
  }
}

async function saveCertificateStudent(solicitud: SolicitudCertificado): Promise<string> {
  try {
    const studentId = solicitud.basicData.existingStudentId
    if (!studentId) throw new CertificateStudentNotFoundError()

    const body = toCertificateStudentRequestDto(solicitud)
    const response = await apiFetchOptional<unknown>(`estudiantes/${studentId}`, 'PATCH', { body })
    if (response === null) throw new CertificateStudentNotFoundError()

    const updatedStudent = parseExternalResponse(
      certificateMutationResponseSchema,
      response,
      'No se pudo confirmar el identificador del estudiante.',
    )
    if (updatedStudent.id !== studentId) {
      throw new AppError({ code: 'EXTERNAL_SERVICE', message: 'No se pudo confirmar la ficha actualizada del estudiante.' })
    }
    return studentId
  } catch (error) {
    throw normalizeAppError(error, 'No se pudo guardar la informacion del estudiante')
  }
}

export async function saveCertificateRegistration(value: SolicitudCertificado): Promise<string> {
  const solicitud = parseSolicitudCertificado(value)
  const studentId = await saveCertificateStudent(solicitud)
  try {
    const body = toCertificateRequestDto(solicitud, studentId)
    const response = await apiFetch<unknown>('solicitudes', 'POST', body)
    return parseExternalResponse(
      certificateMutationResponseSchema,
      response,
      'No se pudo confirmar el identificador de la solicitud.',
    ).id
  } catch (error) {
    throw normalizeAppError(error, 'No se pudo guardar la solicitud')
  }
}

export async function sendCertificateNotification(requestId: string): Promise<string> {
  try {
    return await mailApiRepository.send({ type: 'CERTIFICADO', reference: requestId })
  } catch (error) {
    throw normalizeAppError(error, 'La solicitud se guardo, pero el correo no pudo enviarse')
  }
}

export async function findCertificateStudent(value: string): Promise<CertificateStudentLookup | null> {
  const documentNumber = normalizeCertificateDocumentNumber(value)
  if (!isCertificateDocumentNumber(documentNumber)) {
    throw new AppError({ code: 'VALIDATION', status: 400, message: 'El documento ingresado no es valido.' })
  }
  const response = await apiFetchOptional<unknown>(`estudiantes/buscar/${documentNumber}`, 'GET', {
    notFoundAsEmpty: false,
  })
  if (response === null) return null
  return toCertificateStudentLookup(parseExternalResponse(
    certificateStudentLookupResponseSchema,
    response,
    'La API devolvio datos de estudiante incompletos.',
  ))
}

export async function getCertificateCargo(requestId: number): Promise<CertificateCargo | null> {
  if (!Number.isSafeInteger(requestId) || requestId <= 0) {
    throw new AppError({ code: 'VALIDATION', status: 400, message: 'El identificador de la solicitud no es valido.' })
  }
  const response = await apiFetchOptional<unknown>(`solicitudes/${requestId}`, 'GET')
  if (response === null) return null
  return toCertificateCargo(parseExternalResponse(
    certificateCargoResponseSchema,
    response,
    'La API devolvio datos incompletos para el cargo de certificado.',
  ))
}
