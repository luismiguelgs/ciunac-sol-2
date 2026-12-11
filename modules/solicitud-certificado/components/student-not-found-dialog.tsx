import { MyAlertDialog } from '@/components/dialogs/alert-dialog'

const enrollmentEmail = 'ciunac.matricula@unac.edu.pe'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function StudentNotFoundDialog({ open, onOpenChange }: Props) {
  return (
    <MyAlertDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Ficha de estudiante no encontrada"
      description={(
        <>
          Comuníquese con el área de Matrícula en{' '}
          <a href={`mailto:${enrollmentEmail}`} className="break-all underline">{enrollmentEmail}</a>
          {' '}y envíe sus datos actualizados para poder continuar con su solicitud de certificado.
        </>
      )}
    />
  )
}
