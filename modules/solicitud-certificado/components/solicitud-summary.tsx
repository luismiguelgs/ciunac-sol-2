import Link from 'next/link'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { CertificateCatalogs, SolicitudCertificado } from '../model'

type Props = { solicitud: SolicitudCertificado; catalogs: CertificateCatalogs }

export default function SolicitudSummary({ solicitud, catalogs }: Props) {
  const { basicData, payment } = solicitud
  const requestType = catalogs.requestTypes.find((item) => item.id === basicData.typeId)?.name ?? String(basicData.typeId)
  const language = catalogs.languages.find((item) => item.id === basicData.languageId)?.name ?? String(basicData.languageId)
  const level = [{ id: 1, name: 'BASICO' }, { id: 2, name: 'INTERMEDIO' }, { id: 3, name: 'AVANZADO' }]
    .find((item) => item.id === basicData.levelId)?.name ?? String(basicData.levelId)
  const faculty = basicData.isUnacStudent
    ? catalogs.faculties.find((item) => item.id === basicData.facultyId)?.name ?? ''
    : 'No aplica'
  const school = basicData.isUnacStudent
    ? catalogs.schools.find((item) => item.id === basicData.schoolId)?.name ?? ''
    : 'No aplica'
  const rows = [
    ['Tipo de solicitud', requestType],
    ['Idioma', language],
    ['Nivel', level],
    ['Apellidos', basicData.lastNames.toLocaleUpperCase()],
    ['Nombres', basicData.names.toLocaleUpperCase()],
    ['Documento', `${basicData.documentType}: ${basicData.documentNumber}`],
    ['Celular', basicData.phone],
    ['Fecha de nacimiento', basicData.birthDate.split('-').reverse().join('/')],
    ['Correo', solicitud.email],
    ['Alumno UNAC', basicData.isUnacStudent ? 'Si' : 'No'],
    ['Facultad', faculty],
    ['Escuela', school],
    ['Codigo', basicData.isUnacStudent ? basicData.studentCode : 'No aplica'],
    ['Pago', `S/${payment.amount.toFixed(2)}`],
    ['Numero de voucher', payment.voucher?.number ?? 'No aplica'],
  ]

  return (
    <Card>
      <CardHeader>
        <h2 className="text-lg font-bold text-primary">Datos de la solicitud</h2>
        <Separator className="mt-2" />
      </CardHeader>
      <CardContent>
        <dl className="grid grid-cols-1 gap-4 text-sm md:grid-cols-2 md:text-base">
          {rows.map(([label, value]) => (
            <div key={label} className="grid min-w-0 gap-1 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-3">
              <dt className="font-semibold">{label}:</dt>
              <dd className="wrap-anywhere sm:text-right">{value}</dd>
            </div>
          ))}
          {payment.voucher ? (
            <div className="grid gap-1 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-3">
              <dt className="font-semibold">Voucher:</dt>
              <dd className="sm:text-right"><Link href={payment.voucher.url} target="_blank" rel="noopener noreferrer" className="text-blue-600 underline">Ver archivo</Link></dd>
            </div>
          ) : null}
        </dl>
      </CardContent>
    </Card>
  )
}
