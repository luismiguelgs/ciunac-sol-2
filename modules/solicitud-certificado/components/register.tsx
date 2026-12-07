'use client'

import React from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { FormProvider, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { ExternalLink, Loader2 } from 'lucide-react'
import { toast } from '@/components/ui/toast'
import { StepperControl } from '@/components/stepper'
import { Button } from '@/components/ui/button'
import GeneralDialog from '@/components/dialogs/general-dialog'
import MyAlert from '@/components/forms/myAlert'
import SwithField from '@/components/forms/switch.field'
import { finalSchema, IFinalSchema, initialValues } from '@/modules/shared/schemas/final.schema'
import { CertificateCatalogs } from '../model'
import { toCompleteCertificateRequest } from './certificate-form.mapper'
import useSolicitudCertificadoStore from '../store'
import { useRegisterSolicitudCertificado } from './use-register-solicitud-certificado'
import SolicitudSummary from './solicitud-summary'

type Props = {
  activeStep: number
  steps: string[]
  catalogs: CertificateCatalogs
  setActiveStep: React.Dispatch<React.SetStateAction<number>>
}

export default function Register({ activeStep, steps, catalogs, setActiveStep }: Props) {
  const router = useRouter()
  const draft = useSolicitudCertificadoStore((state) => state.workflow.draft)
  const solicitud = toCompleteCertificateRequest(draft)
  const registration = useRegisterSolicitudCertificado((requestId, receiptId) => {
    router.push(`/solicitud-certificados/finalizar?id=${encodeURIComponent(requestId)}&receipt=${encodeURIComponent(receiptId)}`)
  })
  const form = useForm<IFinalSchema>({ resolver: zodResolver(finalSchema), defaultValues: initialValues })
  const verificationText = findText(catalogs, 'TEXTO_1_FINAL')
    ?? 'Revise cuidadosamente los datos antes de registrar la solicitud.'
  const disclaimerText = findText(catalogs, 'TEXTO_1_DISCLAMER')
    ?? 'Conserve el cargo generado al finalizar el proceso.'

  const handleDialogOpenChange: React.Dispatch<React.SetStateAction<boolean>> = (nextValue) => {
    const nextOpen = typeof nextValue === 'function' ? nextValue(registration.open) : nextValue
    if (!nextOpen && (registration.loading || registration.dialogState === 'EMAIL_ERROR')) return
    registration.setOpen(nextOpen)
  }

  const onSubmit = async () => {
    if (!solicitud) {
      toast.add({ type: 'error', title: 'La solicitud no contiene todos los datos requeridos.' })
      return
    }
    await registration.submit(solicitud)
  }

  return (
    <div className="min-w-0 space-y-5">
      <MyAlert title="Verifica tus datos" description={verificationText} type="warning" />
      {solicitud ? <SolicitudSummary solicitud={solicitud} catalogs={catalogs} /> : (
        <MyAlert
          title="Solicitud incompleta"
          description="Complete los datos basicos y de pago antes de finalizar."
          type="warning"
        />
      )}
      <MyAlert title="Importante" description={disclaimerText} type="warning" />
      <FormProvider {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <SwithField
            name="info"
            label="Confirmo que los datos son correctos"
            control={form.control}
            description="Los datos consignados son correctos y el voucher adjunto es veridico."
          />
          <SwithField
            name="terminos"
            label="Acepto los terminos y condiciones"
            control={form.control}
            description="Declaro que conozco el reglamento respecto a certificados CIUNAC."
          />
          <div className="flex justify-end">
            <Link
              href="https://ciunac.unac.edu.pe/reglamento/"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center text-blue-500 underline"
            >
              Ver Reglamento <ExternalLink className="ml-1 h-4 w-4" />
            </Link>
          </div>
          <StepperControl
            activeStep={activeStep}
            steps={steps}
            setActiveStep={setActiveStep}
            type="submit"
            size="lg"
            disabled={registration.loading || Boolean(registration.savedRequestId)}
          />
        </form>
      </FormProvider>
      <GeneralDialog
        open={registration.open}
        setOpen={handleDialogOpenChange}
        title="Procesando solicitud de certificado"
        description={registration.dialogState === 'EMAIL_ERROR' ? 'Solicitud guardada; correo pendiente' : 'Espere por favor'}
      >
        <div className="flex items-center justify-between gap-6 p-4">
          <Image
            src={registration.dialogState === 'ERROR' || registration.dialogState === 'EMAIL_ERROR' ? '/images/error.png' : '/images/save-student.png'}
            alt="Estado del proceso"
            width={100}
            height={100}
          />
          <div className="flex flex-col items-center gap-4">
            {registration.loading ? <Loader2 className="h-12 w-12 animate-spin text-primary" /> : <p>{registration.message}</p>}
            {registration.dialogState === 'EMAIL_ERROR' ? (
              <Button type="button" onClick={registration.retryEmail} disabled={registration.loading}>Reintentar correo</Button>
            ) : null}
          </div>
        </div>
      </GeneralDialog>
    </div>
  )
}

function findText(catalogs: CertificateCatalogs, code: string): string | undefined {
  return catalogs.texts.find((item) => item.code === code)?.content
}
