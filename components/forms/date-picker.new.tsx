'use client'

import { useEffect, useId, useRef, useState, type ComponentProps } from 'react'
import { format, getMonth, getYear, isValid, parseISO, setMonth, setYear } from 'date-fns'
import { es } from 'date-fns/locale'
import { Calendar as CalendarIcon } from 'lucide-react'
import { useController, type Control, type FieldValues, type Path } from 'react-hook-form'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Calendar, CalendarDayButton } from '@/components/ui/calendar'
import { Field, FieldLabel, FieldDescription, FieldError } from '@/components/ui/field'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

interface DatePickerProps<T extends FieldValues> {
  control: Control<T>
  name: Path<T>
  label: string
  description?: string
  startYear?: number
  endYear?: number
  disabled?: boolean
  valueFormat?: 'date' | 'iso-date'
  maxDate?: Date
}

const months = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
]
const monthItems = months.map((label) => ({ value: label, label }))

function DatePickerDayButton(props: ComponentProps<typeof CalendarDayButton>) {
  const ref = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (props.modifiers.focused) ref.current?.focus()
  }, [props.modifiers.focused])

  // CalendarDayButton forwards props but does not attach its own focus ref.
  const buttonProps = { ...props, ref }
  return <CalendarDayButton {...buttonProps} className={cn('text-sm', props.className)} locale={es} />
}

export function DatePicker<T extends FieldValues>({
  control, name, label, description, disabled, valueFormat = 'date', maxDate,
  startYear = getYear(new Date()) - 80,
  endYear = getYear(maxDate ?? new Date()),
}: DatePickerProps<T>) {
  const id = useId()
  const { field: { ref: fieldRef, ...field }, fieldState } = useController({ control, name, disabled })
  const value: unknown = field.value
  const fieldDate = valueFormat === 'iso-date' && typeof value === 'string' ? parseISO(value) : value
  const selectedDate = fieldDate instanceof Date && isValid(fieldDate) ? fieldDate : undefined
  const [currentMonth, setCurrentMonth] = useState<Date>(() => selectedDate ?? maxDate ?? new Date())
  const [open, setOpen] = useState(false)
  const years = Array.from({ length: Math.max(0, endYear - startYear + 1) }, (_, index) => String(startYear + index))
  const describedBy = [description && `${id}-description`, fieldState.error && `${id}-error`].filter(Boolean).join(' ') || undefined

  return (
    <Field data-invalid={fieldState.invalid} data-disabled={field.disabled} className="min-h-[70px]">
      <FieldLabel id={`${id}-label`} htmlFor={id}>{label}</FieldLabel>
      <Popover
        open={open && !field.disabled}
        onOpenChange={(nextOpen) => {
          setOpen(nextOpen)
          if (nextOpen) setCurrentMonth(selectedDate ?? maxDate ?? new Date())
          else field.onBlur()
        }}
      >
        <PopoverTrigger
          id={id}
          ref={fieldRef}
          disabled={field.disabled}
          onBlur={() => { if (!open) field.onBlur() }}
          aria-labelledby={`${id}-label ${id}-value`}
          aria-invalid={fieldState.invalid}
          aria-describedby={describedBy}
          render={<Button type="button" variant="outline"
            className={cn('w-full justify-start text-left font-normal', !selectedDate && 'text-muted-foreground')} />}
        >
          <CalendarIcon aria-hidden="true" className="mr-2 h-4 w-4" />
          <span id={`${id}-value`}>{selectedDate ? format(selectedDate, 'dd/MM/yyyy') : 'Seleccionar fecha'}</span>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-72 max-w-[calc(100vw-2rem)] gap-0 p-0" aria-labelledby={`${id}-label`}>
          <div className="grid grid-cols-2 gap-2 px-3 pt-3">
            <Select<string>
              items={monthItems}
              value={months[getMonth(currentMonth)]}
              onValueChange={(month) => {
                if (month == null) return
                const monthIndex = months.indexOf(month)
                if (monthIndex < 0) return
                setCurrentMonth(setMonth(currentMonth, monthIndex))
              }}
            >
              <SelectTrigger aria-label="Mes" className="w-full"><SelectValue placeholder="Mes" /></SelectTrigger>
              <SelectContent>
                {months.map((month) => <SelectItem key={month} value={month}>{month}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select<string>
              items={years.map((year) => ({ value: year, label: year }))}
              value={String(getYear(currentMonth))}
              onValueChange={(year) => {
                if (year == null || !years.includes(year)) return
                setCurrentMonth(setYear(currentMonth, Number(year)))
              }}
            >
              <SelectTrigger aria-label="Año" className="w-full"><SelectValue placeholder="Año" /></SelectTrigger>
              <SelectContent>
                {years.map((year) => <SelectItem key={year} value={year}>{year}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <Calendar
            className="w-full [--cell-size:2.25rem]"
            classNames={{ root: 'w-full' }}
            components={{ DayButton: DatePickerDayButton }}
            mode="single"
            selected={selectedDate}
            onSelect={(date) => {
              if (date) setCurrentMonth(date)
              field.onChange(valueFormat === 'iso-date' ? (date ? format(date, 'yyyy-MM-dd') : '') : (date ?? null))
              if (date) setOpen(false)
            }}
            month={currentMonth}
            onMonthChange={setCurrentMonth}
            startMonth={new Date(startYear, 0)}
            endMonth={maxDate ?? new Date(endYear, 11)}
            disabled={maxDate ? { after: maxDate } : undefined}
            autoFocus
            locale={es}
          />
        </PopoverContent>
      </Popover>
      {description && <FieldDescription id={`${id}-description`}>{description}</FieldDescription>}
      {fieldState.error && <FieldError id={`${id}-error`} errors={[fieldState.error]} />}
    </Field>
  )
}
