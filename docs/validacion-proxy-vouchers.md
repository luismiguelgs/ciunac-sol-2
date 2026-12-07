# Validación de vouchers en el proxy

Revisión local del 7 de diciembre de 2026, hora de Lima. Base `738d293` con cambios previos en el formulario de Certificados. Revisión documental pendiente de versionar. [SPEC-004, RF-SEG-009/010, CA-SEG-009/010 y GAP-SEG-001](../../ciunac-specs/specs/004-seguridad-portal/spec.md) · [Plan](../../ciunac-specs/specs/004-seguridad-portal/plan.md) · [TASK-SEG-004](../../ciunac-specs/specs/004-seguridad-portal/tasks.md) · [API-SEG-004](../../ciunac-specs/contracts/portal-observado.openapi.yaml).

Brecha comprobada. La rama de uploads devolvía `undefined`, por lo que el proxy enviaba el POST sin archivo al backend. El log local muestra un 503 `UPSTREAM_ERROR`. El transporte convierte respuestas 5xx del proveedor en 503 y no conserva el motivo del backend. La rama no ejecutaba ningún validador de Becas, Ubicación o Certificados.

Plan y criterios locales. Activar el multipart de vouchers con un solo `file` y el `nombre` opcional usado por el cliente. Acotar los bytes reales del formulario y reutilizar tamaño, MIME, extensión y firma de la política del voucher. El handler elige y ejecuta las validaciones de negocio de Certificados y Alumno nuevo. La validación común queda sin imports de módulos de trámites. Las escrituras con validador ausente se rechazan localmente con 403. Las reglas de sesión, origen y respuestas permanecen en el proxy. Verificar reenvío multipart y rechazo local, junto al registro de alumno nuevo y la creación de certificados con un proveedor simulado.

Evidencia local del 7 de diciembre de 2026.

- La prueba del handler reprodujo el 503 en los tres propósitos con un proveedor simulado que rechaza un POST sin `FormData`. Con el lector activo, la respuesta es 200 y el proveedor recibe el archivo y su nombre.
- `node node_modules/vitest/vitest.mjs run` aprobó 84 pruebas. La cobertura de CA-SEG-009/010 incluye archivo inválido, exceso de bytes sin `Content-Length`, tipo de cuerpo, sesión, origen, validación de tarifa de Certificados y bloqueo de escrituras pendientes. Las pruebas de alumno nuevo también pasaron.
- ESLint de los archivos modificados y `git diff --check` aprobaron. TypeScript global detectó tres imports inexistentes en el `server.ts` de Becas, un archivo previo sin seguimiento. TypeScript aprobó con una configuración temporal que excluye solo ese archivo.
- El [contrato observado](../../ciunac-specs/contracts/portal-observado.openapi.yaml) y el [inventario](../../ciunac-specs/docs/inventario-portal.md) reflejan la validación activa y los rechazos locales. La comprobación se limita a este workspace y a proveedores simulados.

Seguimiento del 7 de diciembre de 2026. TypeScript reprodujo los tres errores `TS2307` en `modules/solicitud-beca/server.ts`. Se comentaron las exportaciones del catálogo, la validación de la solicitud y la validación de documentos hasta incorporar sus archivos. El estado de los endpoints coincide con el contrato anterior.

| Trámite | Estado observado en el portal local |
| --- | --- |
| Solicitud de certificados | Pantalla y validación de creación activas. El proxy comprueba formato, tipo y tarifa. |
| Alumno nuevo | Pantalla y registro activos con Auth.js. Usa una ruta propia para el documento de identidad. |
| Solicitud de constancias | Pantalla y creación pendientes. El proxy comparte la subida de voucher para el propósito `CONSTANCIA`. |
| Solicitud de ubicación | Pantalla y escrituras propias pendientes. El proxy comparte la subida de voucher para el propósito `UBICACION`. La consulta de resultados es otro flujo. |
| Solicitud de beca | Pantalla y validadores pendientes. Las escrituras se bloquean con `403`. |

Después de comentar las exportaciones aprobaron TypeScript global sin exclusiones, ESLint del proxy y Becas y las 84 pruebas de Vitest con proveedores simulados. `node tests/e2e/start-server.mjs --build` también aprobó y confirmó las rutas compiladas de Certificados, Alumno nuevo y Consulta de ubicación.
