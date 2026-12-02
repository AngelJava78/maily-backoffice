# Contrato de consumo: lo que el Backoffice pide a mailySoft-clinicas (029)

Qué rutas de mailySoft-clinicas usa la revisión de cédulas, con qué parámetros, qué valida y cómo reacciona a cada
respuesta. Las rutas y DTO son los de las fotos [clinics-015-license-verification-api.md](clinics-015-license-verification-api.md)
y [clinics-014-professional-profile-read.md](clinics-014-professional-profile-read.md); si difieren, mandan las fotos
(y el OpenAPI de Clínicas al publicarse). El paso de DTO a modelo está en [data-model.md](../data-model.md).

- **Base**: `VITE_CLINICS_API_URL` (en desarrollo `/proxy/clinics`) + `/api/v1`.
- **Token**: el de la sesión, solo a ese origen (research D2). Un 401 sigue el manejo de sesión de siempre: un intento
  de renovar y, si falla, la pantalla de acceso.
- **Errores**: cuerpo `{code, message, errors}`; `message` nunca se muestra (research D11).
- **Identificadores**: `user_id`, `clinic_id` y `credential_id` son UUID; se validan con Zod al leerlos y nunca se
  registran.

## 1. Bandeja

`GET /professional-reviews/pending?page={page}&limit={page_size}`

| Aspecto | Valor |
|---|---|
| Permiso que pide el servicio | `staff_reviews:read` (sistema), sin `clinic_id` |
| Cuándo se pide | Al entrar a `/license-reviews` y al cambiar `page` o `page_size`; con «Actualizar»; tras cada revisión |
| Reintentos | Hasta 2, solo red o 5xx (los de siempre en GET) |
| Respuesta 200 | `PendingReviewPage` (`items`, `total`, `page`, `limit`), validada con Zod |

| Respuesta | Reacción |
|---|---|
| 200 sin `items` | Estado vacío «No hay cédulas pendientes de revisión.» |
| 200 con `page` fuera de rango (por ejemplo, tras revisar la última persona de la última página) | Se lleva la URL a la última página que exista y se vuelve a pedir |
| 403 | «No tienes permiso para ver la revisión de cédulas.», sin cerrar sesión |
| 503 (system-api no respondió), otro 5xx, red, tiempo agotado, forma inesperada | Error genérico con «Reintentar» |

## 2. Lectura de la persona

`GET /professional-profiles/{user_id}?clinic_id={clinic_id}` (014; la 015 agrega `verification`)

| Aspecto | Valor |
|---|---|
| Permiso | `clinic_scoped(AnyOf("clinics:read", "staff_reviews:read"))` |
| `clinic_id` | El de la fila de la bandeja |
| Cuándo | Al abrir la revisión; tras cada acción; tras un 409 o un 422 |
| Se usa | `degrees` y `specialties` (`id`, `kind`, `name`, `license`, `institution`, `is_primary`, `verification`) |
| No se usa | `photo_url` (URL firmada: nunca se pinta ni se guarda), `prescription_institutions`, fechas de la credencial |

| Respuesta | Reacción |
|---|---|
| 404 | La revisión dice «Esta persona ya no se puede revisar desde aquí: dejó de estar activa en esa clínica.» y ofrece actualizar la bandeja |
| 403 | Sin permiso, sin cerrar sesión |
| 5xx, red, tiempo, forma inesperada (por ejemplo, Clínicas sin la 015: falta `verification`) | Error genérico con «Reintentar» dentro de la revisión |

## 3. Constancia

`GET /professional-profiles/{user_id}/license-certificate?clinic_id={clinic_id}`

| Aspecto | Valor |
|---|---|
| Permiso | `clinic_scoped(AnyOf("staff:update", "staff_reviews:read"))` |
| Petición | `Accept: application/pdf`, por `getBinary` del cliente (research D3) |
| Cuándo | Solo al abrir la revisión, una vez por apertura: sin precarga, sin reenfoque, `gcTime: 0` (research D5). Cada lectura queda en la bitácora de Clínicas |
| Validación | `Content-Type` que empieza con `application/pdf`; los 5 primeros bytes son `%PDF-` |
| Uso | `Blob` nuevo con tipo `application/pdf` → dirección `blob:` en un `iframe`, revocada al cerrar (research D4) |
| Se ignora | `Content-Disposition`: el archivo no se descarga como adjunto |

| Respuesta | Reacción |
|---|---|
| 200 que no es PDF (tipo o bytes) | No se muestra; «No se pudo abrir la constancia.» Las cédulas se siguen viendo |
| 404 | «La persona ya no tiene constancia o dejó de estar activa en esa clínica.»; se ofrece actualizar la bandeja |
| 403 | Sin permiso, sin cerrar sesión |
| 5xx, red, tiempo | Error en el panel de la constancia con «Reintentar» (otra lectura registrada) |

## 4. Verificar o rechazar

`PUT /professional-profiles/{user_id}/credentials/{credential_id}/maily-review?clinic_id={clinic_id}`

Cuerpo que envía el Backoffice:

```text
verificar  { "status": "verified", "license": "<la cédula que se ve>", "reason": null,
             "institution_id": <id> | null, "institution_name": "<nombre>" | null }
rechazar   { "status": "rejected", "license": "<la cédula que se ve>", "reason": "<1 a 300 caracteres, recortado>",
             "institution_id": <id> | null, "institution_name": "<nombre>" | null }
```

- `license`: el `license` de la credencial en la lectura de la persona (sección 2), tal como se muestra.
- **Institución (adoptada por la 015 el 1-dic, confirmada en T013)**: con institución del catálogo,
  `institution_id` = `institution.id` e `institution_name` = `null`; escrita a mano (`institution.id` nulo),
  `institution_id` = `null` e `institution_name` = `institution.name`; sin institución, los dos `null`. En la 015
  los dos campos son opcionales con `null` por omisión (omitirlos es «no tenía institución» y, si la credencial sí
  tiene, responde 409: falla cerrado); el Backoffice los manda siempre, explícitos. Los dos juntos dan 422
  `validation_error`. La institución escrita se compara sin importar mayúsculas.
- Sin `Idempotency-Key` (el `PUT` reemplaza). Sin reintentos.

| Respuesta | Reacción |
|---|---|
| 200 `ReviewRead` | Aviso de éxito («Verificaste la cédula 1234567 de Ana López Ruiz.» o «Rechazaste…»); se invalidan la bandeja y la persona |
| 409 `request_in_progress` | «La cédula o su institución cambiaron mientras la revisabas; vuelve a cargarla.»; se recarga la persona; el diálogo de confirmación se cierra |
| 422 `business_rule` | «Ya no se puede revisar esta cédula: la persona quitó su constancia o la cédula ya no tiene número.»; se recargan la persona y la bandeja |
| 422 `validation_error` al rechazar | «No se pudo guardar el motivo. Revísalo e inténtalo de nuevo.» bajo el campo del motivo, sea cual sea el `field`; el diálogo sigue abierto. Clínicas valida el motivo y la institución con un validador de todo el modelo: ese 422 llega con `field: "body"`, no `reason` (visto en su `error_handlers.py` el 1-dic) |
| 422 `validation_error` al verificar o retirar | Error genérico |
| 404 | «La persona ya no está activa en esa clínica o la cédula ya no existe. Actualiza la bandeja.» |
| 403 | «No tienes permiso para revisar cédulas.» (también si es su propia cédula, que el Backoffice no ofrece) |
| 503, otro 5xx, red, tiempo | Error genérico; la persona decide si vuelve a intentar |

## 5. Retirar una verificación de Maily

`DELETE /professional-profiles/{user_id}/credentials/{credential_id}/maily-review?clinic_id={clinic_id}`

- Solo se ofrece sobre una cédula cuya `verification.scope.kind` es `maily` en la lectura de la persona.
- 204 (también si ya no había): aviso «Retiraste la verificación de Maily de la cédula …»; se invalidan la bandeja y la
  persona. 404, 403 y 5xx como en la sección 4.

## Lo que el contrato 015 no da (para Emanuel)

| Hueco | Decisión del 1-dic |
|---|---|
| Encontrar a una persona que ya salió de la bandeja, y ver sus rechazos de Maily | Feature posterior de Clínicas y Backoffice (historial), antes de producción |
| El 409 no cubre la institución | Adoptado por la 015 (arriba) |
| La lectura de la persona no trae su nombre ni la fecha de la constancia | No hace falta mientras la revisión se abra desde la bandeja (research D7) |
