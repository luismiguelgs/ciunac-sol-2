# Límites de campos de alumno nuevo

2026-11-10, America/Lima. Base `605e1eb` con cambios previos; revisión documental pendiente de versionar. SPEC-003 / RF-AN-012, CA-AN-016..019/030, TASK-AN-010/016; [plan vigente](../../ciunac-specs/specs/003-alumno-nuevo/clasificacion-documento-plan.md).

Brecha: código de alumno permitía hasta 50 caracteres. Decisión del usuario: máximo 10 caracteres. Plan/tarea: compartir el límite y schema entre formulario/dominio/BFF, usar Input y FieldDescription existentes y documentar la restricción del contrato observado del portal. Mantener caracteres alfanuméricos y signos aceptados; no convertirlo en un campo exclusivamente numérico ni exigir longitud exacta. Conservar null para PG y obligatoriedad PRE/POS. No truncar silenciosamente datos de borradores existentes al validar ni cambiar el contrato del proveedor externo.

El usuario confirmó mantener nombres/apellidos hasta 80, teléfono 9, DNI 8 y CE 9 caracteres. Se aplican maxLength mediante InputField existente y máscaras de @react-input/mask. Se corrige la discrepancia de máscaras de nombres (30/31 frente a los 80 del schema) y se usa una referencia independiente por campo. Documento cambia longitud y máscara según DNI/CE; no se recortan datos existentes al cambiar de tipo, que deben volver a validarse. No se modifican componentes compartidos ni el código de programa/idioma.

## Evidencia ejecutada

Lint de los componentes/schemas modificados y `pnpm test:build` (incluido TypeScript) aprobados. `pnpm test`: 65/65 aprobadas; los tres escenarios nuevos PG/PRE/POS aceptan código de 10 y rechazan 11 tanto en dominio como en schema de transporte del BFF.

`pnpm exec playwright test tests/e2e/auth.spec.ts --grep "New student text controls|PRE filters|POS has|academic and document"`: 4/4 aprobadas con Google/CAPTCHA/backend simulados. Se verificó inserción de cadenas completas de 81 letras en cada nombre/apellido (resultado 80), teléfono de 10 dígitos (resultado 9), DNI de 9 (resultado 8), CE alfanumérico largo (resultado 9), cambio DNI/CE, código de 11 (resultado 10) e intento de agregar un carácter al completar el máximo. El formulario permite avanzar con estos límites; PRE/POS, conservación al pasar por PG y móvil continúan funcionando.

Contrato observado actualizado en `ciunac-specs/contracts/portal-observado.openapi.yaml`: `codigo.maxLength` pasa de 50 a 10. Esta restricción corresponde al portal; no certifica ni modifica al proveedor. No se alteran los comprobantes de recuperación previamente emitidos. No se ejecutaron registros reales ni despliegue; revisión documental pendiente de versionar.

## Corrección del cambio entre DNI y carnet de extranjería

10 de diciembre de 2026, America/Lima. Base `7b25b02` con la refactorización local de Certificados. Revisión documental pendiente de versionar. [SPEC-003](../../ciunac-specs/specs/003-alumno-nuevo/spec.md), RN-AN-002 y CA/TEST-AN-003. [Plan](../../ciunac-specs/specs/003-alumno-nuevo/plan.md) y [TASK-AN-003](../../ciunac-specs/specs/003-alumno-nuevo/tasks.md). El formato de cada tipo ya está definido en el [contrato observado](../../ciunac-specs/contracts/portal-observado.openapi.yaml).

La prueba de límites reprodujo la brecha al reemplazar un DNI por un carnet. Playwright esperaba nueve caracteres alfanuméricos y el campo retuvo los dígitos anteriores con un carácter del valor nuevo. La máscara dinámica usa una selección guardada por temporizador al reconstruir el valor.

El campo de documento filtra el valor completo antes de entregarlo al formulario. Conserva el documento previo al cambiar de tipo para que se vuelva a validar y aplica el nuevo formato en la siguiente edición. La prueba existente comprueba el cambio en ambos sentidos y la navegación posterior.

- `node tests/e2e/start-server.mjs --build` aprobó, incluida la comprobación de TypeScript.
- `node node_modules/@playwright/test/cli.js test` aprobó las 31 pruebas en 57,6 s con Edge y proveedores simulados. La [prueba de límites](../tests/e2e/auth.spec.ts#L465) verifica la conservación del valor al cambiar de tipo, el rechazo del número de carnet al seleccionar DNI y el avance hasta Documento de identidad tras corregirlo.
- Vitest aprobó las 90 pruebas. ESLint aprobó los archivos de código y de prueba modificados.
