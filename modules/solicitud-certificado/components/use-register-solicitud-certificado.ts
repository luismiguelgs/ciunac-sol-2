import { useRef, useState } from 'react'
import { normalizeAppError } from '@/modules/shared/application/errors/app-error'
import { CertificateStudentNotFoundError, saveCertificateRegistration, sendCertificateNotification } from '../client'
import type { SolicitudCertificado } from '../model'

type RegistrationState =
  | { status: 'idle' }
  | { status: 'saving' }
  | { status: 'sending'; requestId: string }
  | { status: 'email-error'; requestId: string; message: string }
  | { status: 'student-not-found' }
  | { status: 'error'; message: string }
  | { status: 'success' }

export function useRegisterSolicitudCertificado(onSuccess: (requestId: string, receiptId: string) => void) {
  const [state, setState] = useState<RegistrationState>({ status: 'idle' })
  // The ref blocks two events from starting writes before React commits the pending state.
  const locked = useRef(false)

  const sendEmail = async (requestId: string) => {
    setState({ status: 'sending', requestId })
    let receiptId: string
    try {
      receiptId = await sendCertificateNotification(requestId)
    } catch (error) {
      const { message } = normalizeAppError(error, 'No se pudo procesar el correo de confirmacion.')
      setState({ status: 'email-error', requestId, message: `${message} Su solicitud ${requestId} ya esta guardada.` })
      locked.current = false
      return
    }
    setState({ status: 'success' })
    onSuccess(requestId, receiptId)
  }

  const submit = async (solicitud: SolicitudCertificado) => {
    if (locked.current || state.status !== 'idle') return
    locked.current = true
    setState({ status: 'saving' })
    let requestId: string
    try {
      requestId = await saveCertificateRegistration(solicitud)
    } catch (error) {
      if (error instanceof CertificateStudentNotFoundError) {
        setState({ status: 'student-not-found' })
      } else {
        const { message } = normalizeAppError(error, 'No se pudo registrar la solicitud de certificado.')
        setState({ status: 'error', message })
      }
      locked.current = false
      return
    }
    await sendEmail(requestId)
  }

  const retryEmail = async () => {
    if (locked.current || state.status !== 'email-error') return
    locked.current = true
    await sendEmail(state.requestId)
  }

  const loading = state.status === 'saving' || state.status === 'sending'
  const failed = state.status === 'error' || state.status === 'email-error'

  return {
    status: state.status,
    loading,
    open: loading || failed,
    blocked: loading || state.status === 'email-error' || state.status === 'success',
    message: failed ? state.message : '',
    dismissError: () => setState((current) => current.status === 'error' || current.status === 'student-not-found'
      ? { status: 'idle' }
      : current),
    submit,
    retryEmail,
  }
}
