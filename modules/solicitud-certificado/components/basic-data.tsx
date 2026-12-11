import React from 'react'
import { FormProvider, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMask } from '@react-input/mask'
import { Loader2, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardDescription } from '@/components/ui/card'
import InputField from '@/components/forms/input.field'
import { DatePicker } from '@/components/forms/date-picker.new'
import { parseISO } from 'date-fns'
import { todayInLima } from '@/modules/shared/application/birth-date.schema'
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
const documentTypes = [
  { value: 'DNI', label: 'Documento de identidad (DNI)' },
  { value: 'CE', label: 'Carnet de extranjería' },
  { value: 'PASAPORTE', label: 'Pasaporte' },
]

type Props = {
  catalogs: CertificateCatalogs
  defaultData: CertificateBasicData | null
  handleNext: (values: CertificateBasicDataFormValues) => void
}

export default function BasicData({ catalogs, defaultData, handleNext }: Props) {
  const defaults = toCertificateBasicFormValues(defaultData)
  const form = useForm<CertificateBasicDataFormValues>({
    resolver: zodResolver(certificateBasicDataFormSchema),
    defaultValues: defaults,
  })
  const [searching, setSearching] = React.useState(false)
  const [lookupFailed, setLookupFailed] = React.useState(false)
  const [studentNotFoundOpen, setStudentNotFoundOpen] = React.useState(false)
  const lookupInProgress = React.useRef(false)
  const reviewHeading = React.useRef<HTMLHeadingElement>(null)
  const focusDocument = React.useRef(false)
  const selectedFaculty = useWatch({ control: form.control, name: 'facultad' })
  const studentId = useWatch({ control: form.control, name: 'estudianteId' })
  const isUnacStudent = useWatch({ control: form.control, name: 'estudiante' })
  const previousFaculty = React.useRef(defaults.facultad)
  const filteredSchools = catalogs.schools.filter((school) => school.facultyId === Number(selectedFaculty))
  const faculties = catalogs.faculties.filter((faculty) => faculty.code !== 'PAR')
  const alertText = catalogs.texts.find((item) => item.code === 'TEXTO_1_BASICO')?.content
    ?? 'Revisa tus nombres, apellidos y tildes. Así figurarán en tu certificado.'

  React.useEffect(() => {
    if (previousFaculty.current && previousFaculty.current !== selectedFaculty) {
      form.setValue('escuela', '')
    }
    previousFaculty.current = selectedFaculty
  }, [form, selectedFaculty])

  React.useEffect(() => {
    if (studentId) reviewHeading.current?.focus()
    else if (!searching && !studentNotFoundOpen && focusDocument.current) {
      focusDocument.current = false
      form.setFocus('dni')
    }
  }, [studentId, searching, studentNotFoundOpen, form])

  const searchStudent = async () => {
    if (lookupInProgress.current) return
    lookupInProgress.current = true
    setLookupFailed(false)
    try {
      if (!await form.trigger(['tipo_documento', 'dni'], { shouldFocus: true })) return

      const documentNumber = normalizeCertificateDocumentNumber(form.getValues('dni'))
      const documentType = form.getValues('tipo_documento')
      setSearching(true)
      const student = await findCertificateStudent(documentNumber)
      if (documentNumber !== normalizeCertificateDocumentNumber(form.getValues('dni'))
        || documentType !== form.getValues('tipo_documento')) return

      if (!student) {
        focusDocument.current = true
        setStudentNotFoundOpen(true)
        return
      }
      form.setValue('dni', documentNumber)
      form.setValue('apellidos', student.lastNames)
      form.setValue('nombres', student.names)
      form.setValue('celular', student.phone)
      form.setValue('fechaNacimiento', student.birthDate)
      form.setValue('estudianteId', student.id)
    } catch {
      focusDocument.current = true
      setLookupFailed(true)
    } finally {
      lookupInProgress.current = false
      setSearching(false)
    }
  }

  const changeDocument = () => {
    const { tipo_documento, dni, tipo_solicitud, idioma, nivel } = form.getValues()
    focusDocument.current = true
    setLookupFailed(false)
    form.reset({
      ...toCertificateBasicFormValues(null),
      tipo_documento,
      dni,
      tipo_solicitud,
      idioma,
      nivel,
    })
  }

  const phoneRef = useMask({ mask: '_________', replacement: { _: /\d/ } })
  const codeRef = useMask({ mask: '__________', replacement: { _: /\d/ } })
  const lastNamesRef = useMask({ mask: '______________________________', replacement: { _: /[a-zA-Z\u0027 \u00C0-\u00FF]/ } })
  const namesRef = useMask({ mask: '_______________________________', replacement: { _: /[a-zA-Z\u0027 \u00C0-\u00FF]/ } })

  return (
    <FormProvider {...form}>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (!studentId) {
            void searchStudent()
            return
          }
          void form.handleSubmit((values) => {
            if (values.estudianteId === studentId) handleNext(values)
          })(event)
        }}
        className="mx-auto w-full max-w-3xl space-y-6 lg:max-w-none [&_[data-slot=field]]:min-w-0 [&_[data-slot=field-label]]:text-sm [&_[data-slot=input]]:h-11! [&_[data-slot=input]]:text-base! [&_[data-slot=select-trigger]]:h-11! [&_[data-slot=select-trigger]]:text-base! [&_[data-slot=popover-trigger]]:h-11! [&_[data-slot=popover-trigger]]:text-base!"
        autoComplete="off"
      >
        {!studentId ? (
          <Card className="mx-auto max-w-xl rounded-xl [--card-spacing:--spacing(5)] sm:[--card-spacing:--spacing(6)]">
            <CardHeader>
              <h2 className="text-xl font-semibold">Busca tu ficha de estudiante</h2>
              <CardDescription className="text-sm">Ingresa el documento con el que te matriculaste.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <fieldset disabled={searching} className="grid min-w-0 gap-4">
                <MySelect name="tipo_documento" control={form.control} label="Tipo de documento" options={documentTypes} />
                <InputField
                  label="Número de documento"
                  name="dni"
                  control={form.control}
                  normalizeValue={(value) => value.replace(/[^A-Za-z0-9]/g, '').slice(0, 9)}
                />
                <Button type="submit" disabled={searching} className="min-h-12 w-full gap-2 rounded-xl px-6 text-base font-semibold">
                  {searching
                    ? <Loader2 aria-hidden="true" className="size-4 animate-spin" />
                    : <Search aria-hidden="true" className="size-4" />}
                  {searching ? 'Buscando…' : 'Buscar mi ficha'}
                </Button>
              </fieldset>
              <span role="status" className="sr-only">{searching ? 'Buscando tu ficha de estudiante.' : ''}</span>
              {lookupFailed && <p role="alert" className="text-sm text-destructive">No pudimos buscar tu ficha. Intenta de nuevo.</p>}
            </CardContent>
          </Card>
        ) : (
          <>
            <Card className="rounded-xl [--card-spacing:--spacing(5)] sm:[--card-spacing:--spacing(6)]">
              <CardHeader>
                <h2 ref={reviewHeading} tabIndex={-1} className="text-xl font-semibold focus:outline-none">Revisa tus datos personales</h2>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-lg bg-muted px-4 py-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">Ficha encontrada</p>
                    <p className="break-words text-sm text-muted-foreground">
                      {documentTypes.find((option) => option.value === form.getValues('tipo_documento'))?.label} · {form.getValues('dni')}
                    </p>
                  </div>
                  <Button type="button" variant="ghost" className="min-h-11 px-2 text-sm text-primary" onClick={changeDocument}>
                    Cambiar documento
                  </Button>
                </div>
                <MyAlert title="Nombres y apellidos" description={alertText} type="info" />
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
            <Card className="rounded-xl [--card-spacing:--spacing(5)] sm:[--card-spacing:--spacing(6)]">
              <CardHeader><h2 className="text-xl font-semibold">Elige tu certificado</h2></CardHeader>
              <CardContent className="grid items-start gap-4 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)]">
                <MySelect
                  name="tipo_solicitud"
                  control={form.control}
                  label="Tipo de certificado"
                  placeholder="Selecciona un tipo"
                  options={catalogs.requestTypes}
                  getOptionValue={(item) => String(item.id)}
                  getOptionLabel={(item) => item.name}
                />
                <MySelect
                  name="idioma"
                  control={form.control}
                  label="Idioma"
                  placeholder="Selecciona un idioma"
                  options={catalogs.languages}
                  getOptionValue={(item) => String(item.id)}
                  getOptionLabel={(item) => item.name}
                />
                <MySelect name="nivel" control={form.control} label="Nivel" placeholder="Selecciona un nivel" options={levelOptions} />
              </CardContent>
            </Card>
            <div className="space-y-4">
              <SwithField label="Soy estudiante de la UNAC" name="estudiante" control={form.control} />
              {isUnacStudent && (
                <div className="grid items-start gap-4 px-1 md:grid-cols-3">
                  <MySelect
                    name="facultad"
                    control={form.control}
                    label="Facultad"
                    placeholder="Selecciona una facultad"
                    options={faculties}
                    getOptionValue={(item) => String(item.id)}
                    getOptionLabel={(item) => item.name}
                  />
                  <MySelect
                    name="escuela"
                    control={form.control}
                    label="Escuela"
                    placeholder={selectedFaculty ? 'Selecciona una escuela' : 'Selecciona una facultad primero'}
                    options={filteredSchools}
                    disabled={!selectedFaculty}
                    getOptionValue={(item) => String(item.id)}
                    getOptionLabel={(item) => item.name}
                  />
                  <InputField label="Código de alumno" name="codigo" inputRef={codeRef} control={form.control} />
                </div>
              )}
            </div>
            <div className="flex justify-end">
              <Button type="submit" className="min-h-12 w-full rounded-xl px-6 text-base font-semibold sm:w-auto">
                Continuar al pago
              </Button>
            </div>
          </>
        )}
      </form>
      <StudentNotFoundDialog open={studentNotFoundOpen} onOpenChange={setStudentNotFoundOpen} />
    </FormProvider>
  )
}
