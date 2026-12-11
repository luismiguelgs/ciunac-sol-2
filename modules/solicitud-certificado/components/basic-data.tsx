import React from 'react'
import { FormProvider, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMask } from '@react-input/mask'
import { Loader2, Search } from 'lucide-react'
import { toast } from '@/components/ui/toast'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { StepperControl } from '@/components/stepper'
import InputField from '@/components/forms/input.field'
import { DatePicker } from '@/components/forms/date-picker.new'
import { parseISO } from 'date-fns'
import { todayInLima } from '@/modules/shared/application/birth-date.schema'
import { RadioGroupField } from '@/components/forms/radio-group.field'
import { MySelect } from '@/components/forms/myselect.field'
import SwithField from '@/components/forms/switch.field'
import MyAlert from '@/components/forms/myAlert'
import { findCertificateStudent } from '../client'
import {
  CERTIFICATE_LEVEL_IDS,
  CERTIFICATE_LEVEL_LABELS,
  normalizeCertificateDocumentNumber,
  type CertificateBasicData,
  type CertificateCatalogs,
} from '../model'
import {
  CertificateBasicDataFormValues,
  certificateBasicDataFormSchema,
} from './basic-data.schema'
import { toCertificateBasicFormValues } from './certificate-form.mapper'
import { StudentNotFoundDialog } from './student-not-found-dialog'

const levelOptions = CERTIFICATE_LEVEL_IDS.map((id) => ({ value: String(id), label: CERTIFICATE_LEVEL_LABELS[id] }))

type Props = {
  activeStep: number
  steps: string[]
  catalogs: CertificateCatalogs
  defaultData: CertificateBasicData | null
  setActiveStep: React.Dispatch<React.SetStateAction<number>>
  handleNext: (values: CertificateBasicDataFormValues) => void
}

export default function BasicData({ activeStep, steps, catalogs, defaultData, setActiveStep, handleNext }: Props) {
  const defaults = toCertificateBasicFormValues(defaultData)
  const form = useForm<CertificateBasicDataFormValues>({
    resolver: zodResolver(certificateBasicDataFormSchema),
    defaultValues: defaults,
  })
  const [searching, setSearching] = React.useState(false)
  const [studentNotFoundOpen, setStudentNotFoundOpen] = React.useState(false)
  const selectedFaculty = useWatch({ control: form.control, name: 'facultad' })
  const documentNumber = useWatch({ control: form.control, name: 'dni' })
  const isUnacStudent = useWatch({ control: form.control, name: 'estudiante' })
  const previousFaculty = React.useRef(defaults.facultad)
  const identifiedDocument = React.useRef(defaultData?.existingStudentId ? defaultData.documentNumber : '')
  const filteredSchools = catalogs.schools.filter((school) => school.facultyId === Number(selectedFaculty))
  const faculties = catalogs.faculties.filter((faculty) => faculty.code !== 'PAR')
  const alertText = catalogs.texts.find((item) => item.code === 'TEXTO_1_BASICO')?.content
    ?? 'Complete cuidadosamente los datos solicitados antes de continuar.'

  React.useEffect(() => {
    if (previousFaculty.current && previousFaculty.current !== selectedFaculty) {
      form.setValue('escuela', '')
    }
    previousFaculty.current = selectedFaculty
  }, [form, selectedFaculty])

  React.useEffect(() => {
    if (form.getValues('estudianteId') && normalizeCertificateDocumentNumber(documentNumber) !== identifiedDocument.current) {
      form.setValue('estudianteId', '')
      identifiedDocument.current = ''
    }
  }, [documentNumber, form])

  const searchStudent = async () => {
    const validDocument = await form.trigger(['tipo_documento', 'dni'])
    if (!validDocument) {
      toast.add({ type: 'warning', title: 'Ingrese un documento valido antes de buscar.' })
      return
    }

    const document = normalizeCertificateDocumentNumber(form.getValues('dni'))
    setSearching(true)
    form.setValue('estudianteId', '')
    identifiedDocument.current = ''
    try {
      const student = await findCertificateStudent(document)
      if (document !== normalizeCertificateDocumentNumber(form.getValues('dni'))) return
      if (!student) {
        setStudentNotFoundOpen(true)
        return
      }
      form.setValue('apellidos', student.lastNames)
      form.setValue('nombres', student.names)
      form.setValue('celular', student.phone)
      form.setValue('estudianteId', student.id)
      identifiedDocument.current = document
    } catch {
      toast.add({ type: 'error', title: 'No se pudieron consultar los datos del estudiante.' })
    } finally {
      setSearching(false)
    }
  }

  const submitBasicData = (values: CertificateBasicDataFormValues) => {
    if (searching) return
    if (!values.estudianteId || normalizeCertificateDocumentNumber(values.dni) !== identifiedDocument.current) {
      form.setError('dni', {
        type: 'studentLookup',
        message: 'Pulse Buscar para verificar su documento antes de continuar.',
      }, { shouldFocus: true })
      return
    }
    handleNext(values)
  }

  const phoneRef = useMask({ mask: '_________', replacement: { _: /\d/ } })
  const codeRef = useMask({ mask: '__________', replacement: { _: /\d/ } })
  const documentRef = useMask({ mask: '_________', replacement: { _: /[\da-zA-Z]/ } })
  const lastNamesRef = useMask({ mask: '______________________________', replacement: { _: /[a-zA-Z\u0027 \u00C0-\u00FF]/ } })
  const namesRef = useMask({ mask: '_______________________________', replacement: { _: /[a-zA-Z\u0027 \u00C0-\u00FF]/ } })

  return (
    <FormProvider {...form}>
      <form
        onSubmit={(event) => void form.handleSubmit(submitBasicData)(event)}
        className="space-y-6 [&_[data-slot=field]]:min-w-0 [&_[data-slot=field-label]]:text-sm [&_[data-slot=field-legend]]:text-sm [&_[data-slot=input]]:h-11! [&_[data-slot=input]]:text-sm! [&_[data-slot=select-trigger]]:h-11! [&_[data-slot=select-trigger]]:text-sm! [&_[data-slot=popover-trigger]]:h-11! [&_[data-slot=popover-trigger]]:text-sm!"
        autoComplete="off"
      >
        <MyAlert title="Atencion" description={alertText} type="warning" />
        <Card>
          <CardHeader><CardTitle className="text-lg font-bold text-primary">Información de la solicitud</CardTitle></CardHeader>
          <CardContent className="grid items-start gap-6 md:grid-cols-3">
            <MySelect
              name="tipo_solicitud"
              control={form.control}
              label="Solicitud"
              description="Seleccione su tipo de certificado."
              placeholder="Selecciona una solicitud"
              options={catalogs.requestTypes}
              getOptionValue={(item) => String(item.id)}
              getOptionLabel={(item) => item.name}
            />
            <MySelect
              name="idioma"
              control={form.control}
              label="Programa"
              description="Seleccione el idioma."
              placeholder="Selecciona un programa"
              options={catalogs.languages}
              getOptionValue={(item) => String(item.id)}
              getOptionLabel={(item) => item.name}
            />
            <MySelect name="nivel" control={form.control} label="Nivel" placeholder="Selecciona un nivel" options={levelOptions} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-lg font-bold text-primary">Información personal</CardTitle></CardHeader>
          <CardContent className="space-y-6">
            <input type="hidden" {...form.register('estudianteId')} />
            <div className="grid items-start gap-6 md:grid-cols-3">
              <RadioGroupField
                label="Tipo de Documento"
                name="tipo_documento"
                options={[
                  { value: 'DNI', label: 'Documento de Identidad (DNI)' },
                  { value: 'CE', label: 'Carnet de Extranjeria' },
                  { value: 'PASAPORTE', label: 'Pasaporte' },
                ]}
                control={form.control}
              />
              <div className="min-w-0 md:col-span-2">
                <InputField
                  label="Número de documento"
                  name="dni"
                  inputRef={documentRef}
                  control={form.control}
                  trailingAction={
                    <Button
                      type="button"
                      onClick={searchStudent}
                      disabled={searching}
                      aria-label="Buscar Documento de Identidad"
                      aria-busy={searching}
                      className="h-11 min-w-24 gap-2 px-3 text-sm"
                    >
                      {searching ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}
                      {searching ? 'Buscando…' : 'Buscar'}
                    </Button>
                  }
                />
              </div>
            </div>
            <div className="grid items-start gap-6 sm:grid-cols-2">
              <InputField label="Apellidos" name="apellidos" inputRef={lastNamesRef} control={form.control} />
              <InputField label="Nombres" name="nombres" inputRef={namesRef} control={form.control} />
              <InputField
                label="Celular"
                description="Campo obligatorio de 9 dígitos."
                name="celular"
                type="tel"
                inputRef={phoneRef}
                control={form.control}
              />
              <DatePicker
                label="Fecha de nacimiento"
                description="Campo obligatorio."
                name="fechaNacimiento"
                valueFormat="iso-date"
                maxDate={parseISO(todayInLima())}
                control={form.control}
              />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-lg font-bold text-primary">Información académica</CardTitle></CardHeader>
          <CardContent className="space-y-6">
            <div className="max-w-sm">
              <SwithField label="Marcar si es usted Alumno UNAC" name="estudiante" control={form.control} />
            </div>
            <div className="grid items-start gap-6 md:grid-cols-3">
              <MySelect
                name="facultad"
                control={form.control}
                label="Facultad"
                placeholder="Selecciona una facultad"
                options={faculties}
                disabled={!isUnacStudent}
                getOptionValue={(item) => String(item.id)}
                getOptionLabel={(item) => item.name}
              />
              <MySelect
                name="escuela"
                control={form.control}
                label="Escuela"
                placeholder={selectedFaculty ? 'Selecciona una escuela' : 'Selecciona una facultad primero'}
                options={filteredSchools}
                disabled={!isUnacStudent || !selectedFaculty}
                getOptionValue={(item) => String(item.id)}
                getOptionLabel={(item) => item.name}
              />
              <InputField label="Código" name="codigo" disabled={!isUnacStudent} inputRef={codeRef} control={form.control} />
            </div>
          </CardContent>
        </Card>
        <StepperControl activeStep={activeStep} steps={steps} setActiveStep={setActiveStep} type="submit" size="lg" disabled={searching} />
      </form>
      <StudentNotFoundDialog open={studentNotFoundOpen} onOpenChange={setStudentNotFoundOpen} />
    </FormProvider>
  )
}
