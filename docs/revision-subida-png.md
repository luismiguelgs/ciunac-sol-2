# Revisión de subida PNG en alumno nuevo

2026-12-02, America/Lima. Base portal `738d293`; revisión documental pendiente de versionar.

Trazabilidad: [SPEC-003](../../ciunac-specs/specs/003-alumno-nuevo/spec.md), RF-AN-017 / CA-AN-031..033 / TEST-AN-031..033, TASK-AN-017; [plan](../../ciunac-specs/specs/003-alumno-nuevo/clasificacion-documento-plan.md). Alcance: revisión y pruebas del portal, sin cambio de contrato, política de archivos ni escrituras reales.

Reporte: PNG no se puede subir, indicado como inferior al límite anunciado; no se dispone aún del archivo, tamaño exacto, mensaje o respuesta HTTP. No atribuir causa al tamaño, al navegador o al backend sin evidencia.

Observado: PNG permitido en selección y servidor; extensión comparada sin distinguir mayúsculas; MIME requerido image/png; firma de ocho bytes comprobada. El servidor reenvía multipart conservando archivo y MIME a upload/DNIS. El envío ocurre al pulsar Subir documento y continuar. La validación del proveedor se simulaba principalmente con PDF; el E2E de PNG comprobaba vista previa y luego cambiaba a PDF antes de enviar. Esta brecha de cobertura no demuestra un defecto funcional.

Plan/tareas: probar PNG real en minúsculas/mayúsculas, conservación exacta de bytes/MIME/nombre en el reenvío, rechazo de firma falsa; probar selección, subida y avance a resumen con PNG en navegador aislado. Conservar las validaciones vigentes. Evidencia pendiente de ejecución; fallo reportado en producción aún no reproducido.

Límite operativo separado: el portal admite 8 MiB mientras Vercel aplica por defecto 4.5 MB al cuerpo completo, salvo configuración compatible de cuerpos grandes. [Límites](https://vercel.com/docs/functions/limitations), [opción de 20 MiB](https://vercel.com/changelog/vercel-functions-now-support-request-bodies-up-to-20mib). Sin comprobar configuración productiva ni tamaño del archivo no se atribuye el incidente a este límite.

## Evidencia ejecutada

- `node node_modules/vitest/vitest.mjs run tests/new-student-registration.test.ts`: 31/31 aprobadas; incluye dos altas de comprobante con PNG real (.png/.PNG), conservación exacta de bytes/nombre/MIME, y rechazo de firma falsa. Proveedor y cookies simulados.
- `node tests/e2e/start-server.mjs --build`: aprobado, incluido TypeScript, con proveedores ficticios y salida separada .next-e2e.
- `node node_modules/@playwright/test/cli.js test tests/e2e/auth.spec.ts --grep 'a PNG uploads|document selection'`: 2/2 aprobadas en Edge aislado, con backend simulado; PNG alcanza respuesta 200 y resumen. El primer intento en sandbox falló al iniciar Edge (Crashpad/TransactNamedPipe); se repitió fuera del sandbox con éxito, sin cambiar la configuración del navegador habitual.
- ESLint de ambos archivos de pruebas y `git diff --check`: aprobados.

Resultado: la ruta de PNG funciona bajo estas condiciones de prueba. No se confirmó la causa del reporte ni se cambió comportamiento productivo. Pendiente obtener archivo de muestra sin datos personales o respuesta/mensaje del intento fallido y comprobar el proveedor real; no se realizaron subidas, registros ni despliegues reales.
