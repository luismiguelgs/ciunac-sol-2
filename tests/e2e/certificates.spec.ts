import { readFile } from 'node:fs/promises'
import { expect, test, type Page, type Request } from '@playwright/test'

const processPath = '/solicitud-certificados/proceso'
const freeType = 'Certificado gratuito de prueba'
const paidType = 'Certificado digital de prueba'

async function verifyEmail(page: Page, email: string) {
  const headers = { origin: 'http://localhost:3100' }
  const request = await page.request.post('/api/security/otp/request', {
    headers, data: { email, purpose: 'CERTIFICADO', captchaToken: 'test-captcha-token' },
  })
  expect(request.status()).toBe(202)
  const mail = JSON.parse(await readFile('.next-e2e/test-mail.json', 'utf8'))
  expect(mail.email).toBe(email)
  const verify = await page.request.post('/api/security/otp/verify', {
    headers, data: { email, purpose: 'CERTIFICADO', code: mail.code },
  })
  expect(verify.ok()).toBe(true)
}

async function select(page: Page, label: string, option: string | RegExp) {
  await page.getByRole('combobox', { name: label, exact: true }).click()
  await page.getByRole('option', { name: option, exact: true }).click()
}

async function pickDate(page: Page, label: string, year?: string) {
  await page.getByRole('button', { name: new RegExp(label, 'i') }).click()
  if (year) {
    await select(page, 'Año', year)
    await select(page, 'Mes', 'Enero')
  }
  await page.getByRole('grid').getByRole('button', { name: /\b1 de / }).first().click()
}

async function chooseCertificate(page: Page, type: string) {
  await select(page, 'Solicitud', type)
  await select(page, 'Programa', 'Inglés')
  await select(page, 'Nivel', 'BÁSICO')
}

async function continueStep(page: Page) {
  await page.getByRole('button', { name: 'Siguiente', exact: true }).click()
}

async function confirmTerms(page: Page) {
  await page.getByRole('switch', { name: 'Confirmo que los datos son correctos' }).click()
  await page.getByRole('switch', { name: 'Acepto los terminos y condiciones' }).click()
}

test('TEST-SC-001/002/003: verifies access and registers a free request for an existing student', async ({ page }) => {
  await page.goto(processPath)
  await expect(page).toHaveURL(/\/solicitud-certificados$/)
  await verifyEmail(page, 'certificate-free@example.test')
  await page.goto(processPath)
  await chooseCertificate(page, freeType)
  await page.getByLabel('Número de documento', { exact: true }).fill('00000001')
  await page.getByRole('button', { name: 'Buscar Documento de Identidad' }).click()
  await expect(page.getByLabel('Apellidos', { exact: true })).toHaveValue('PRUEBA')
  await pickDate(page, 'Fecha de nacimiento', '2000')
  await page.getByRole('switch', { name: 'Marcar si es usted Alumno UNAC' }).click()
  await continueStep(page)
  await expect(page.getByRole('combobox', { name: 'Facultad', exact: true })).toHaveAttribute('aria-invalid', 'true')
  await select(page, 'Facultad', 'Facultad de prueba')
  await select(page, 'Escuela', 'Escuela pregrado')
  await page.getByLabel('Código', { exact: true }).fill('00000001')
  await continueStep(page)
  await expect(page.getByLabel('Numero de voucher', { exact: true })).toBeDisabled()
  await continueStep(page)

  const form = page.locator('form')
  const finalize = form.getByRole('button', { name: 'Finalizar', exact: true })
  await finalize.click()
  await expect(page.getByRole('switch', { name: 'Confirmo que los datos son correctos' })).toHaveAttribute('aria-invalid', 'true')
  await confirmTerms(page)
  const studentPatch = page.waitForRequest(request => request.method() === 'PATCH' && request.url().endsWith('/api/ciunac/estudiantes/certificate-free'))
  const certificatePost = page.waitForRequest(request => request.method() === 'POST' && request.url().endsWith('/api/ciunac/solicitudes'))
  await finalize.click()
  expect((await studentPatch).postDataJSON()).toMatchObject({ facultadId: 1, escuelaId: 10, numeroDocumento: '00000001' })
  expect((await certificatePost).postDataJSON()).toMatchObject({ pago: 0, alumnoCiunac: true, estudianteId: 'certificate-free' })
  await expect(page.getByRole('heading', { name: 'Proceso finalizado' })).toBeVisible()
})

test('TEST-SC-001..004/006: finds a student without a phone, restores and clears payment, retries email and downloads the cargo', async ({ page }) => {
  const mutations: Request[] = []
  const references: string[] = []
  page.on('request', request => {
    if (request.method() !== 'GET' && /\/api\/ciunac\/(estudiantes(?:\/[^/]+)?|solicitudes)$/.test(request.url())) {
      mutations.push(request)
    }
    if (request.url().endsWith('/api/security/notifications')) references.push(request.postDataJSON().reference)
  })
  await verifyEmail(page, 'certificate-retry@example.test')
  await page.goto(processPath)
  await chooseCertificate(page, paidType)
  const studentLookupPath = '/api/ciunac/estudiantes/buscar/00000002'
  const initialLookup = page.waitForResponse(response => response.url().endsWith(studentLookupPath))
  const document = page.getByLabel('Número de documento', { exact: true })
  await document.fill('00000002')
  await page.getByRole('button', { name: 'Buscar Documento de Identidad' }).click()
  await expect(page.getByLabel('Apellidos', { exact: true })).toHaveValue('Existente')
  await expect(page.getByLabel('Nombres', { exact: true })).toHaveValue('Alumno')
  expect(await (await initialLookup).json()).toMatchObject({
    id: 'certificate-existing', celular: null, fechaNacimiento: null,
  })
  const phone = page.getByLabel('Celular', { exact: true })
  const birthDate = page.getByRole('button', { name: /Fecha de nacimiento/ })
  await expect(phone).toHaveValue('')
  await expect(birthDate).toContainText('Seleccionar fecha')
  await expect(phone).toHaveAccessibleDescription('Campo obligatorio de 9 dígitos.')
  await expect(birthDate).toHaveAccessibleDescription('Campo obligatorio.')
  await continueStep(page)
  await expect(phone).toHaveAttribute('aria-invalid', 'true')
  await expect(birthDate).toHaveAttribute('aria-invalid', 'true')
  await expect(birthDate).toHaveAccessibleDescription(/Ingrese una fecha de nacimiento válida/)
  await pickDate(page, 'Fecha de nacimiento', '2000')
  await continueStep(page)
  await expect(phone).toHaveAttribute('aria-invalid', 'true')
  await phone.fill('900000000')
  await continueStep(page)

  const voucher = page.getByLabel('Numero de voucher', { exact: true })
  const fillPayment = async () => {
    await select(page, 'Monto pagado', /S\/20\.00/)
    await voucher.fill('000000000000001')
    await pickDate(page, 'Fecha de Pago')
    await page.locator('input[type=file]').setInputFiles({
      name: 'test-voucher.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7\n'),
    })
    await expect(page.getByRole('button', { name: 'Reemplazar documento' })).toBeVisible()
    await continueStep(page)
    await expect(page.getByRole('heading', { name: 'Datos de la solicitud' })).toBeVisible()
  }
  const previous = page.getByRole('button', { name: 'Anterior', exact: true })

  await fillPayment()
  await previous.click()
  await previous.click()
  await expect(document).toHaveValue('00000002')
  await continueStep(page)
  await expect(voucher).toHaveValue('000000000000001')
  await previous.click()
  await select(page, 'Solicitud', freeType)
  await continueStep(page)
  await expect(voucher).toHaveValue('')
  await expect(voucher).toBeDisabled()
  await previous.click()
  await select(page, 'Solicitud', paidType)
  await continueStep(page)
  await fillPayment()
  await previous.click()
  await previous.click()
  await document.fill('00000001')
  await page.getByRole('button', { name: 'Buscar Documento de Identidad' }).click()
  await expect(page.getByLabel('Apellidos', { exact: true })).toHaveValue('PRUEBA')
  await continueStep(page)
  await expect(voucher).toHaveValue('')
  await previous.click()
  await document.fill('00000002')
  await page.getByRole('button', { name: 'Buscar Documento de Identidad' }).click()
  await expect(page.getByRole('button', { name: 'Buscar Documento de Identidad' })).toBeEnabled()
  await expect(phone).toHaveValue('')
  await phone.fill('900000000')
  await continueStep(page)
  await fillPayment()
  await confirmTerms(page)

  await page.locator('form').evaluate((form: HTMLFormElement) => {
    form.requestSubmit()
    form.requestSubmit()
  })
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText(/Su solicitud \d+ ya esta guardada/)).toBeVisible()
  await expect(page.locator('form').getByRole('button', { name: 'Finalizar', includeHidden: true })).toBeDisabled()
  await dialog.getByRole('button', { name: 'Reintentar correo' }).click()
  await expect(page.getByRole('heading', { name: 'Proceso finalizado' })).toBeVisible()
  await expect(page.getByText('El servicio acepto el correo de confirmacion.')).toBeVisible()
  expect(mutations.map(request => `${request.method()} ${new URL(request.url()).pathname}`)).toEqual([
    'PATCH /api/ciunac/estudiantes/certificate-existing',
    'POST /api/ciunac/solicitudes',
  ])
  const [studentUpdate, certificateCreate] = mutations
  const completedStudentData = { numeroDocumento: '00000002', celular: '900000000', fechaNacimiento: '2000-01-01' }
  expect(studentUpdate.postDataJSON()).toMatchObject(completedStudentData)
  expect(certificateCreate.postDataJSON()).toMatchObject({ estudianteId: 'certificate-existing' })
  const persistedStudent = await page.request.get(studentLookupPath)
  expect(persistedStudent.ok()).toBe(true)
  expect(await persistedStudent.json()).toMatchObject({ id: 'certificate-existing', ...completedStudentData })
  expect(references).toHaveLength(2)
  expect(references[1]).toBe(references[0])

  const downloadEvent = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Descargar Cargo' }).click()
  const download = await downloadEvent
  expect(download.suggestedFilename()).toBe(`CERTIFICADO-00000002-${references[0]}.pdf`)
  const filePath = await download.path()
  expect((await readFile(filePath)).subarray(0, 5).toString()).toBe('%PDF-')
})

test('TEST-SC-007: requires a matching student and shows enrollment contact when none is found', async ({ page }) => {
  await verifyEmail(page, 'certificate-missing@example.test')
  await page.goto(processPath)
  await chooseCertificate(page, freeType)
  await page.getByLabel('Número de documento', { exact: true }).fill('00000009')
  await page.getByLabel('Apellidos', { exact: true }).fill('Prueba')
  await page.getByLabel('Nombres', { exact: true }).fill('Alumno')
  await page.getByLabel('Celular', { exact: true }).fill('900000000')
  await pickDate(page, 'Fecha de nacimiento', '2000')
  await continueStep(page)
  await expect(page.getByText('Pulse Buscar para verificar su documento antes de continuar.')).toBeVisible()

  await page.getByRole('button', { name: 'Buscar Documento de Identidad' }).click()
  const dialog = page.getByRole('alertdialog', { name: 'Ficha de estudiante no encontrada' })
  await expect(dialog.getByRole('link', { name: 'ciunac.matricula@unac.edu.pe' }))
    .toHaveAttribute('href', 'mailto:ciunac.matricula@unac.edu.pe')
  await expect(dialog).toContainText('envíe sus datos actualizados')
  await dialog.getByRole('button', { name: 'Cerrar' }).click()
  await continueStep(page)
  await expect(page.getByText('Pulse Buscar para verificar su documento antes de continuar.')).toBeVisible()
  await expect(page.getByLabel('Numero de voucher', { exact: true })).toBeHidden()
})

test('TEST-SC-007: shows the same contact message if the student is missing at finalization', async ({ page }) => {
  const writes: string[] = []
  page.on('request', request => {
    const path = new URL(request.url()).pathname
    if (request.method() !== 'GET' && /\/api\/ciunac\/(estudiantes(?:\/[^/]+)?|solicitudes)$/.test(path)) {
      writes.push(`${request.method()} ${path}`)
    }
  })
  await page.route('**/api/ciunac/estudiantes/certificate-free', route => route.fulfill({ status: 204 }))
  await verifyEmail(page, 'certificate-removed@example.test')
  await page.goto(processPath)
  await chooseCertificate(page, freeType)
  await page.getByLabel('Número de documento', { exact: true }).fill('00000001')
  await page.getByRole('button', { name: 'Buscar Documento de Identidad' }).click()
  await expect(page.getByLabel('Apellidos', { exact: true })).toHaveValue('PRUEBA')
  await pickDate(page, 'Fecha de nacimiento', '2000')
  await continueStep(page)
  await continueStep(page)
  await confirmTerms(page)
  await page.locator('form').getByRole('button', { name: 'Finalizar' }).click()

  const dialog = page.getByRole('alertdialog', { name: 'Ficha de estudiante no encontrada' })
  await expect(dialog.getByRole('link', { name: 'ciunac.matricula@unac.edu.pe' })).toBeVisible()
  expect(writes).toEqual(['PATCH /api/ciunac/estudiantes/certificate-free'])
})
