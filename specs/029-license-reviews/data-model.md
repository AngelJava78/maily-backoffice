# Data Model: Revisión de cédulas por Soporte de Maily (029)

El Backoffice no guarda datos: todo es estado de servidor en TanStack Query o estado de interfaz. Este documento fija
cómo cada DTO de mailySoft-clinicas pasa a modelo de dominio (constitución II: snake_case → camelCase en la capa
`api`), las claves de caché, los estados que se derivan y las reglas de validación.

## 1. Bandeja

DTO (`PendingReviewPage`, contrato 015) → dominio:

| DTO | Zod | Dominio |
|---|---|---|
| `items[].user_id` | `z.uuid()` | `PendingPerson.userId` |
| `items[].first_name`, `paternal_last_name`, `maternal_last_name` | `z.string().nullable()` cada uno | `PendingPerson.fullName`: las partes no vacías unidas por un espacio; si no queda ninguna, `null` (la vista dice «Sin nombre registrado») |
| `items[].clinic_id` | `z.uuid()` | `PendingPerson.clinicId` |
| `items[].license_certificate_uploaded_at` | `z.iso.datetime({ offset: true })` | `PendingPerson.certificateUploadedAt` (ISO; se formatea con `Intl` al mostrar) |
| `items[].pending[]` | `z.array(...).min(1)` | `PendingPerson.pending: PendingCredential[]` |
| `pending[].credential_id` | `z.uuid()` | `credentialId` |
| `pending[].kind` | `z.enum(['degree', 'specialty'])` | `kind` |
| `pending[].name` | `z.string().nullable()` | `name` |
| `pending[].license` | `z.string().min(1)` | `license` |
| `total`, `page`, `limit` | enteros ≥ 0, ≥ 1, ≥ 1 | `PendingPage { items, total, page, pageSize }` |

`kind` desconocido o un campo que falta invalidan la respuesta (error de contrato): la bandeja es para decidir y no se
muestra a medias.

## 2. La persona en revisión

DTO (`ProfessionalProfileRead`, 014 + `verification` de la 015) → dominio:

| DTO | Dominio |
|---|---|
| `user_id` | `ReviewedProfile.userId` |
| `degrees[]` y `specialties[]` (`CredentialRead`) | `ReviewedProfile.credentials: ReviewCredential[]`, carreras primero y después especialidades, cada grupo en el orden en que llega |
| `id` | `credentialId` |
| `kind` (`degree` / `specialty`) | `kind` |
| `name` | `name: string \| null` |
| `license` | `license: string \| null` |
| `institution` (`{ id \| null, name, short_name \| null }` o `null`) | `institution: { id: string \| null; name: string; shortName: string \| null } \| null` |
| `is_primary` | `isPrimary` |
| `verification` (`{ scope: { kind, organization_id, organization_name }, verified_at }` o `null`) | `verification: { scope: { kind: 'maily' \| 'organization'; organizationName: string \| null }; verifiedAt: string } \| null` |
| `photo_url`, `prescription_institutions`, `created_at`, `updated_at` | No se modelan (Zod los descarta) |

`verification` es obligatorio (puede ser `null`, no faltar): sin él la respuesta es de una Clínicas sin la 015 y se
trata como error de contrato (research D8).

## 3. Constancia

`getBinary` → `{ blob: Blob, contentType: string }`; Zod: `contentType` con `/^application\/pdf(;|$)/i` y `blob`
con `z.instanceof(Blob)`. La feature lee `blob.slice(0, 5)` y exige `%PDF-`; si pasa, devuelve
`LicenseCertificate { file: Blob }` con `new Blob([blob], { type: 'application/pdf' })`; si no, un error propio
`not_a_pdf` (FR-010).

## 4. Revisiones

| Operación | Entrada de dominio | DTO enviado |
|---|---|---|
| Verificar | `{ userId, clinicId, credential }` | `{ status: 'verified', license: credential.license, reason: null, institution_id, institution_name }` |
| Rechazar | `{ userId, clinicId, credential, reason }` | `{ status: 'rejected', license, reason: reason.trim(), institution_id, institution_name }` |
| Retirar | `{ userId, clinicId, credentialId }` | sin cuerpo |

- `institution_id` / `institution_name`: ver [license-reviews-consumption.md](contracts/license-reviews-consumption.md)
  §4. Una credencial sin `license` nunca llega aquí (no tiene acciones).
- Respuesta de `PUT` (`ReviewRead`): se valida (`status`, `reason`, `license`, `reviewed_at`, `scope.kind` = `maily`)
  y se usa solo para el aviso y la nota «Rechazaste esta cédula: <motivo>».

`rejectReasonSchema`: `z.string().trim().min(1).max(300)`, con mensajes de `messages.licenseReviews.reject`.

## 5. Estado derivado (funciones puras en `policy/`, con prueba primero)

`describeCredential(credential, { pendingIds, reviewedHere })` → `CredentialView`:

| Condición (en orden) | `status` | Marca «Pendiente» |
|---|---|---|
| `license` es `null` | `noLicense` | no |
| `verification?.scope.kind === 'maily'` | `verifiedByMaily` (con fecha) | no |
| `verification?.scope.kind === 'organization'` | `verifiedByOrganization` (con nombre y fecha) | si está en `pendingIds` y no en `reviewedHere` |
| resto | `unverified` | igual |

`reviewedHere` es un `Map<credentialId, { outcome: 'verified' \| 'rejected' \| 'withdrawn'; reason?: string }>` del
diálogo (estado de interfaz, research D7).

`availableActions(view, capabilities, isOwnProfile)`:

| `status` | Acciones (si no es su propio perfil) |
|---|---|
| `noLicense` | ninguna |
| `unverified`, `verifiedByOrganization` | `verify` y `reject` con `canReview` |
| `verifiedByMaily` | `withdraw` con `canWithdraw` |

`formatPersonName(parts)`, `formatCertificateAge(uploadedAt, now)` («hace 19 días», `Intl.RelativeTimeFormat('es')`
en días; `now` = `dataUpdatedAt` de la consulta) y `clampPage(page, total, pageSize)` (la última página que existe).

## 6. Textos

`messages.licenseReviews` en `src/shared/messages/es.ts` (y `messages.nav.sections.licenseReviews` = «Revisión de
cédulas»): títulos, columnas, estados de credencial, diálogos ([app-routes.md](contracts/app-routes.md)), avisos de
éxito con la persona y la cédula, y los errores de research D11. Ninguna clave guarda texto que venga del servidor.

## 7. Caché

```text
licenseReviewKeys.all                         = ['license-reviews']
licenseReviewKeys.pending({ page, pageSize }) = ['license-reviews', 'pending', { page, pageSize }]
licenseReviewKeys.profile(userId, clinicId)   = ['license-reviews', 'profile', userId, clinicId]
licenseReviewKeys.certificate(userId, clinicId) = ['license-reviews', 'certificate', userId, clinicId]
```

| Consulta | Opciones distintas de las de siempre |
|---|---|
| `pending` | `placeholderData: keepPreviousData` al cambiar de página |
| `profile` | ninguna |
| `certificate` | `gcTime: 0`, `staleTime: Infinity`, `refetchOnWindowFocus: false`, `enabled` solo con la revisión abierta (research D5) |

Cada mutación, al terminar, invalida `['license-reviews', 'pending']` y `profile(userId, clinicId)`; nunca la
constancia. Al cerrar sesión, el `clear()` de la 001 borra todo.

## 8. Ubicación del listado

`licenseReviewsLocationSchema`: `page` entero ≥ 1 (1 por defecto) y `page_size` ∈ {10, 25, 50} (10 por defecto),
desde `useSearchParams`; un valor inválido cae al de defecto. Cambiar el tamaño vuelve a la página 1.
