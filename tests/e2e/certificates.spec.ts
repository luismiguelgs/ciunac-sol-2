import { readFile } from 'node:fs/promises'
import { expect, test, type Locator, type Page, type Request } from '@playwright/test'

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
  await select(page, 'Tipo de certificado', type)
  await select(page, 'Idioma', 'Inglés')
  await select(page, 'Nivel', 'BÁSICO')
}

async function continueToPayment(page: Page) {
  await page.getByRole('button', { name: 'Continuar al pago', exact: true }).click()
}

async function continueStep(page: Page) {
  await page.getByRole('button', { name: 'Siguiente', exact: true }).click()
}

async function confirmTerms(page: Page) {
  await page.getByRole('switch', { name: 'Confirmo que los datos son correctos' }).click()
  await page.getByRole('switch', { name: 'Acepto los terminos y condiciones' }).click()
}

test('TEST-SC-001/002: centers all certificate steps and expands the desktop forms', async ({ page }, testInfo) => {
  const viewports = [
    { width: 390, height: 844, content: 350 },
    { width: 768, height: 1024, content: 712 },
    { width: 1024, height: 768, content: 968 },
    { width: 1366, height: 768, content: 1136 },
    { width: 1920, height: 1080, content: 1136 },
  ]

  const checkLayout = async (target: Locator, step: string, captureWidths: number[], maxWidth = Infinity) => {
    for (const { width, height, content } of viewports) {
      await test.step(`${step} a ${width} px`, async () => {
        await page.setViewportSize({ width, height })
        const bounds = await target.evaluate((element) => {
          const box = element.getBoundingClientRect()
          return { width: box.width, center: box.left + box.width / 2, scrollWidth: document.documentElement.scrollWidth }
        })
        expect(bounds.width).toBeCloseTo(Math.min(content, maxWidth))
        expect(bounds.center).toBeCloseTo(width / 2)
        expect(bounds.scrollWidth).toBeLessThanOrEqual(width)
        if (captureWidths.includes(width)) {
          await page.screenshot({ path: testInfo.outputPath(`certificados-${step}-${width}.png`), fullPage: true, animations: 'disabled' })
        }
      })
    }
  }

  await verifyEmail(page, 'certificate-layout@example.test')
  await page.goto(processPath)
  const cards = page.locator('[data-slot="card"]')
  const search = cards.filter({ has: page.getByRole('heading', { name: 'Busca tu ficha de estudiante' }) })
  await checkLayout(search, 'busqueda', [390], 576)
  await page.getByLabel('Número de documento', { exact: true }).fill('00000001')
  await page.getByRole('button', { name: 'Buscar mi ficha' }).click()
  await chooseCertificate(page, paidType)
  const review = cards.filter({ has: page.getByRole('heading', { name: 'Revisa tus datos personales' }) })
  await checkLayout(review, 'datos-basicos', [390, 1366])

  await continueToPayment(page)
  await select(page, 'Monto pagado', /S\/20\.00/)
  await page.getByLabel('Numero de voucher', { exact: true }).fill('000000000000001')
  await pickDate(page, 'Fecha de Pago')
  await page.locator('input[type=file]').setInputFiles({
    name: 'test-voucher.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7\n'),
  })
  await expect(page.getByRole('button', { name: 'Reemplazar documento' })).toBeVisible()
  const payment = page.locator('form').filter({ has: page.getByLabel('Numero de voucher', { exact: true }) })
  await checkLayout(payment, 'pago', [1366])
  await continueStep(page)
  const summary = cards.filter({ has: page.getByRole('heading', { name: 'Datos de la solicitud' }) })
  await checkLayout(summary, 'finalizar', [1366])
})

test('TEST-SC-001/002/003/006: registers a free request using the student’s stored birth date', async ({ page }, testInfo) => {
  await page.goto(processPath)
  await expect(page).toHaveURL(/\/solicitud-certificados$/)
  await verifyEmail(page, 'certificate-free@example.test')
  await page.goto(processPath)
  await expect(page.getByRole('heading', { name: 'Busca tu ficha de estudiante' })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('busqueda-escritorio.png'), fullPage: true, animations: 'disabled' })
  await page.getByLabel('Número de documento', { exact: true }).fill('00000001')
  await page.getByRole('button', { name: 'Buscar mi ficha' }).click()
  await expect(page.getByLabel('Apellidos', { exact: true })).toHaveValue('PRUEBA')
  await expect(page.getByRole('button', { name: /Fecha de nacimiento/ })).toContainText('29/02/2000')
  await chooseCertificate(page, freeType)
  await expect(page.getByRole('combobox', { name: 'Facultad', exact: true })).toHaveCount(0)
  const unacStudent = page.getByRole('switch', { name: 'Soy estudiante de la UNAC' })
  await unacStudent.click()
  await continueToPayment(page)
  await expect(page.getByRole('combobox', { name: 'Facultad', exact: true })).toHaveAttribute('aria-invalid', 'true')
  await select(page, 'Facultad', 'Facultad de prueba')
  await select(page, 'Escuela', 'Escuela pregrado')
  const studentCode = page.getByLabel('Código de alumno', { exact: true })
  await studentCode.fill('00000001')
  await unacStudent.click()
  await expect(studentCode).toHaveCount(0)
  await unacStudent.click()
  await expect(studentCode).toHaveValue('00000001')
  await page.screenshot({ path: testInfo.outputPath('revision-escritorio.png'), fullPage: true, animations: 'disabled' })
  await continueToPayment(page)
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
  expect((await studentPatch).postDataJSON()).toMatchObject({
    facultadId: 1, escuelaId: 10, numeroDocumento: '00000001', fechaNacimiento: '2000-02-29',
  })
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
  const studentLookupPath = '/api/ciunac/estudiantes/buscar/00000002'
  const initialLookup = page.waitForResponse(response => response.url().endsWith(studentLookupPath))
  const document = page.getByLabel('Número de documento', { exact: true })
  await document.fill('00000002')
  await page.getByRole('button', { name: 'Buscar mi ficha' }).click()
  await expect(page.getByLabel('Apellidos', { exact: true })).toHaveValue('Existente')
  await expect(page.getByLabel('Nombres', { exact: true })).toHaveValue('Alumno')
  expect(await (await initialLookup).json()).toMatchObject({
    id: 'certificate-existing', celular: null, fechaNacimiento: null,
  })
  await chooseCertificate(page, paidType)
  const phone = page.getByLabel('Celular', { exact: true })
  const birthDate = page.getByRole('button', { name: /Fecha de nacimiento/ })
  await expect(phone).toHaveValue('')
  await expect(birthDate).toContainText('Seleccionar fecha')
  await expect(phone).toHaveAccessibleDescription('Campo obligatorio de 9 dígitos.')
  await expect(birthDate).toHaveAccessibleDescription('Campo obligatorio.')
  await continueToPayment(page)
  await expect(phone).toHaveAttribute('aria-invalid', 'true')
  await expect(birthDate).toHaveAttribute('aria-invalid', 'true')
  await expect(birthDate).toHaveAccessibleDescription(/Ingrese una fecha de nacimiento válida/)
  await pickDate(page, 'Fecha de nacimiento', '2000')
  await continueToPayment(page)
  await expect(phone).toHaveAttribute('aria-invalid', 'true')
  await phone.fill('900000000')
  await continueToPayment(page)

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
  await expect(page.getByText(/Documento de identidad \(DNI\) · 00000002/)).toBeVisible()
  await expect(phone).toHaveValue('900000000')
  await expect(birthDate).toContainText('01/01/2000')
  await expect(page.getByRole('combobox', { name: 'Tipo de certificado', exact: true })).toContainText(paidType)
  await continueToPayment(page)
  await expect(voucher).toHaveValue('000000000000001')
  await previous.click()
  await select(page, 'Tipo de certificado', freeType)
  await continueToPayment(page)
  await expect(voucher).toHaveValue('')
  await expect(voucher).toBeDisabled()
  await previous.click()
  await select(page, 'Tipo de certificado', paidType)
  await continueToPayment(page)
  await fillPayment()
  await previous.click()
  await previous.click()
  const changeDocument = page.getByRole('button', { name: 'Cambiar documento' })
  await changeDocument.click()
  await expect(document).toBeFocused()
  await expect(phone).toHaveCount(0)
  await expect(birthDate).toHaveCount(0)
  await document.fill('00000001')
  await document.press('Enter')
  await expect(page.getByLabel('Apellidos', { exact: true })).toHaveValue('PRUEBA')
  await expect(page.getByRole('heading', { name: 'Revisa tus datos personales' })).toBeFocused()
  await expect(birthDate).toContainText('29/02/2000')
  await continueToPayment(page)
  await expect(voucher).toHaveValue('')
  await previous.click()
  await changeDocument.click()
  await document.fill('00000002')
  await expect(document).toHaveValue('00000002')
  await page.getByRole('button', { name: 'Buscar mi ficha' }).click()
  await expect(phone).toHaveValue('')
  await expect(birthDate).toContainText('Seleccionar fecha')
  await phone.fill('900000000')
  await pickDate(page, 'Fecha de nacimiento', '2000')
  await continueToPayment(page)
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
  await page.setViewportSize({ width: 390, height: 844 })
  await verifyEmail(page, 'certificate-missing@example.test')
  await page.goto(processPath)
  const document = page.getByLabel('Número de documento', { exact: true })
  const search = page.getByRole('button', { name: 'Buscar mi ficha' })
  await expect(page.getByRole('heading', { name: 'Busca tu ficha de estudiante' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Anterior', exact: true })).toHaveCount(0)
  await expect(page.getByLabel('Apellidos', { exact: true })).toHaveCount(0)
  await document.fill('00000009')
  await search.click()
  const dialog = page.getByRole('alertdialog', { name: 'Ficha de estudiante no encontrada' })
  await expect(dialog.getByRole('link', { name: 'ciunac.matricula@unac.edu.pe' }))
    .toHaveAttribute('href', 'mailto:ciunac.matricula@unac.edu.pe')
  await expect(dialog).toContainText('envíe sus datos actualizados')
  await dialog.getByRole('button', { name: 'Cerrar' }).click()
  await expect(document).toHaveValue('00000009')
  await expect(document).toBeFocused()
  await expect(page.getByRole('button', { name: 'Continuar al pago' })).toHaveCount(0)
  await expect(page.getByLabel('Numero de voucher', { exact: true })).toBeHidden()
})

test('TEST-SC-001/006/007: guides the mobile lookup, retries a connection failure, and restores the reviewed data', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await verifyEmail(page, 'certificate-search@example.test')
  await page.goto(processPath)
  const document = page.getByLabel('Número de documento', { exact: true })
  const search = page.getByRole('button', { name: 'Buscar mi ficha' })

  await search.click()
  await expect(document).toBeFocused()
  await expect(document).toHaveAttribute('aria-invalid', 'true')
  await document.fill('00000001')

  let finishRequest!: () => void
  const pendingRequest = new Promise<void>(resolve => { finishRequest = resolve })
  await page.route('**/api/ciunac/estudiantes/buscar/00000001', async (route) => {
    await pendingRequest
    await route.abort('failed')
  }, { times: 1 })
  await document.press('Enter')
  try {
    await expect(page.getByRole('button', { name: 'Buscando…', exact: true })).toBeDisabled()
    await expect(page.getByLabel('Apellidos', { exact: true })).toHaveCount(0)
  } finally {
    finishRequest()
  }
  await expect(page.getByRole('alert').filter({ hasText: 'No pudimos buscar tu ficha.' })).toBeVisible()
  await expect(document).toHaveValue('00000001')
  await expect(document).toBeEditable()
  await expect(document).toBeFocused()
  await page.screenshot({ path: testInfo.outputPath('busqueda-movil.png'), fullPage: true, animations: 'disabled' })

  await document.press('Enter')
  await expect(page.getByRole('heading', { name: 'Revisa tus datos personales' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Cambiar documento' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByLabel('Apellidos', { exact: true })).toBeFocused()
  await chooseCertificate(page, freeType)
  await pickDate(page, 'Fecha de nacimiento', '2000')
  await expect(page.getByRole('combobox', { name: 'Facultad', exact: true })).toHaveCount(0)
  const next = page.getByRole('button', { name: 'Continuar al pago', exact: true })
  expect((await next.boundingBox())!.height).toBeGreaterThanOrEqual(48)
  expect(await page.evaluate(() => globalThis.document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: testInfo.outputPath('revision-movil.png'), fullPage: true, animations: 'disabled' })
  await continueToPayment(page)
  await expect(page.getByLabel('Numero de voucher', { exact: true })).toBeDisabled()
  await page.getByRole('button', { name: 'Anterior', exact: true }).click()
  await expect(page.getByLabel('Apellidos', { exact: true })).toHaveValue('PRUEBA')
  await expect(page.getByRole('combobox', { name: 'Tipo de certificado', exact: true })).toContainText(freeType)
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
  await page.getByLabel('Número de documento', { exact: true }).fill('00000001')
  await page.getByRole('button', { name: 'Buscar mi ficha' }).click()
  await expect(page.getByLabel('Apellidos', { exact: true })).toHaveValue('PRUEBA')
  await chooseCertificate(page, freeType)
  await pickDate(page, 'Fecha de nacimiento', '2000')
  await continueToPayment(page)
  await continueStep(page)
  await confirmTerms(page)
  await page.locator('form').getByRole('button', { name: 'Finalizar' }).click()

  const dialog = page.getByRole('alertdialog', { name: 'Ficha de estudiante no encontrada' })
  await expect(dialog.getByRole('link', { name: 'ciunac.matricula@unac.edu.pe' })).toBeVisible()
  expect(writes).toEqual(['PATCH /api/ciunac/estudiantes/certificate-free'])
})
