import 'server-only'

import { voucherFilePolicy } from '@/modules/shared/domain/voucher-file-policy'
import { validateFileUpload } from '@/modules/shared/infrastructure/server/file-upload-validation'
import { SecurityError } from './security-error'

const MAX_MULTIPART_BYTES = voucherFilePolicy.maxBytes + 256 * 1024

/** Lee y valida el multipart del voucher antes de reenviarlo. */
export async function readVoucherUpload(request: Request): Promise<FormData> {
  const contentType = request.headers.get('content-type') ?? ''
  if (!/^multipart\/form-data(?:\s*;|$)/i.test(contentType)) {
    throw new SecurityError('INVALID_REQUEST', 415, 'A multipart request is required')
  }
  if (Number(request.headers.get('content-length')) > MAX_MULTIPART_BYTES) {
    throw new SecurityError('INVALID_FILE', 413, 'Voucher upload is too large')
  }

  const reader = request.body?.getReader()
  if (!reader) throw new SecurityError('INVALID_FILE', 400, 'Voucher body is missing')
  const chunks: Uint8Array[] = []
  let size = 0
  let form: FormData
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > MAX_MULTIPART_BYTES) {
        await reader.cancel().catch(() => {})
        throw new SecurityError('INVALID_FILE', 413, 'Voucher upload is too large')
      }
      chunks.push(value)
    }
    form = await new Response(Buffer.concat(chunks, size), { headers: { 'content-type': contentType } }).formData()
  } catch (error) {
    if (error instanceof SecurityError) throw error
    throw new SecurityError('INVALID_REQUEST', 400, 'Invalid voucher multipart')
  } finally {
    reader.releaseLock()
  }

  const name = form.get('nombre')
  if ([...form.keys()].some((key) => key !== 'file' && key !== 'nombre')
    || form.getAll('file').length !== 1 || form.getAll('nombre').length > 1
    || (name !== null && typeof name !== 'string')) {
    throw new SecurityError('INVALID_REQUEST', 400, 'Unexpected voucher upload fields')
  }

  await validateFileUpload(form, voucherFilePolicy)
  return form
}
