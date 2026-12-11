'use client'

import React from 'react'
import { toast } from '@/components/ui/toast'
import { Stepper } from '@/components/stepper'
import FinData, { type PaymentOption } from '@/modules/shared/presentation/fin-data'
import { normalizeAppError } from '@/modules/shared/application/errors/app-error'
import { IFinInfoSchema } from '@/modules/shared/schemas/fin-data.schema'
import { toPaymentFormValues } from '@/modules/shared/presentation/payment-form.mapper'
import type { CertificateBasicData, CertificateCatalogs, SolicitudCertificado } from '../model'
import { CertificateBasicDataFormValues } from './basic-data.schema'
import {
  findCertificatePrice,
  toCertificateBasicData,
  toCertificatePayment,
} from './certificate-form.mapper'
import BasicData from './basic-data'
import Register from './register'

const STEPS = ['Datos Básicos', 'Datos de Pago', 'Finalizar']

type Props = { email: string; catalogs: CertificateCatalogs }

export default function SolicitudCertificadoProcess({ email, catalogs }: Props) {
  const [activeStep, setActiveStep] = React.useState(0)
  const [draft, setDraft] = React.useState<{
    basicData: CertificateBasicData | null
    payment: SolicitudCertificado['payment'] | null
  }>({ basicData: null, payment: null })

  const { basicData, payment } = draft
  const solicitud = email && basicData && payment ? { email, basicData, payment } : null
  const selectedPrice = findCertificatePrice(basicData?.typeId, catalogs)
  const paymentOptions: PaymentOption[] = [{
    value: String(selectedPrice),
    label: `S/${selectedPrice.toFixed(2)} - precio normal`,
  }]

  const handleBasicData = (values: CertificateBasicDataFormValues) => {
    try {
      const next = toCertificateBasicData(values, catalogs)
      setDraft((previous) => ({
        basicData: next,
        payment: previous.basicData?.documentNumber === next.documentNumber && previous.basicData.typeId === next.typeId
          ? previous.payment
          : null,
      }))
      setActiveStep(1)
    } catch (error) {
      toast.add({ type: 'error', title: normalizeAppError(error, 'Los datos del certificado no son validos.').message })
    }
  }

  const handlePayment = (values: IFinInfoSchema) => {
    try {
      if (!basicData) return
      const nextPayment = toCertificatePayment(values, selectedPrice)
      setDraft({ basicData, payment: nextPayment })
      setActiveStep(2)
    } catch (error) {
      toast.add({ type: 'error', title: normalizeAppError(error, 'Los datos de pago no son validos.').message })
    }
  }

  return (
    <div className="px-2 py-6 sm:px-4 sm:py-8">
      <Stepper steps={STEPS} activeStep={activeStep} sectioned>
        <BasicData
          activeStep={activeStep}
          steps={STEPS}
          catalogs={catalogs}
          defaultData={basicData}
          setActiveStep={setActiveStep}
          handleNext={handleBasicData}
        />
        <FinData
          activeStep={activeStep}
          setActiveStep={setActiveStep}
          steps={STEPS}
          handleNext={handlePayment}
          documentNumber={basicData?.documentNumber ?? ''}
          defaultValues={toPaymentFormValues(payment)}
          paymentOptions={paymentOptions}
          paymentAttentionText={catalogs.texts.find((item) => item.code === 'TEXTO_1_PAGO')?.content}
        />
        <Register activeStep={activeStep} steps={STEPS} catalogs={catalogs} setActiveStep={setActiveStep} solicitud={solicitud} />
      </Stepper>
    </div>
  )
}
