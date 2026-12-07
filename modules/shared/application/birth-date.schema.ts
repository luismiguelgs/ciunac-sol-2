import { z } from 'zod'

const limaDate = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/Lima',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

export function todayInLima(): string {
  return limaDate.format(new Date())
}

export const birthDateSchema = z.iso.date('Ingrese una fecha de nacimiento válida.')
  .refine((value) => value <= todayInLima(), 'La fecha de nacimiento no puede ser futura.')
