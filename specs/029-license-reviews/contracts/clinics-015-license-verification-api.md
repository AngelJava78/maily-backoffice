<!--
  FOTO del contrato de mailySoft-clinicas 015, copiada de nuevo el 2026-12-01 por la feature 029 del Backoffice
  (tarea T013), después de que la 015 adoptó la institución en la revisión.
  Origen: mailySoft-clinicas, rama 015-license-verification (sin commit),
          specs/015-license-verification/contracts/license-verification-api.md (sha256 91b5f5647656…).
  La primera foto (sha256 26289b095ab2…) no tenía la institución en ReviewWrite.
  Estado: aprobado por Emanuel el 1-dic, en implementación. La fuente de verdad sigue siendo ese archivo
  (y el OpenAPI de Clínicas cuando se publique); esta copia no se edita.
-->

# Contrato: constancia y verificación de cédulas por persona (015)

OpenAPI es la fuente de verdad (constitución II): esto es lo que se publica en él al implementar. Prefijo `/api/v1`.
Errores con el formato de la plataforma `{code, message, errors}`. `clinic_id` va en la consulta y es obligatorio
para todos, también para un rol de sistema (principio III). La única ruta sin clínica es la bandeja (research R16).

## Rutas nuevas

### La constancia de la propia persona

Política `clinic_scoped(MEMBER)`. Quien llama debe tener un perfil **activo** en `clinic_id`; si no, 404. Un rol de
sistema recibe 403.

| Método y ruta | Cuerpo | Respuesta |
|---|---|---|
| `PUT /professional-profiles/me/license-certificate` | `multipart/form-data`, `file` (PDF hasta 5 MB) | 200 `LicenseCertificateRead` |
| `GET /professional-profiles/me/license-certificate` | — | 200 `application/pdf` (cabeceras abajo); 404 sin constancia |
| `DELETE /professional-profiles/me/license-certificate` | — | 204 |

### La constancia de otra persona

| Método y ruta | Política | Respuesta |
|---|---|---|
| `GET /professional-profiles/{user_id}/license-certificate` | `clinic_scoped(AnyOf("staff:update", "staff_reviews:read"))` | 200 `application/pdf`; 404 sin constancia o sin perfil activo en `clinic_id` (mismo cuerpo que una persona que no existe) |

- Cabeceras del PDF: `Content-Type: application/pdf`, `Content-Disposition: attachment; filename="constancia.pdf"`,
  `Cache-Control: no-store` y `X-Content-Type-Options: nosniff`.
- Cada lectura por alguien que no es la persona queda en la bitácora.

### Revisiones (verificar, rechazar, retirar)

Para las dos familias de rutas:

- La persona debe tener un perfil **activo** en `clinic_id` (si no, 404).
- La credencial debe ser de esa persona (si no, 404).
- Quien llama no puede ser la persona (403).

| Método y ruta | Política | Cuerpo | Respuesta |
|---|---|---|---|
| `PUT /professional-profiles/{user_id}/credentials/{credential_id}/organization-review` | `clinic_scoped("staff:update")` | `ReviewWrite` | 200 `ReviewRead` con el alcance de la organización de `clinic_id` |
| `DELETE /professional-profiles/{user_id}/credentials/{credential_id}/organization-review` | `clinic_scoped("staff:update")` | — | 204; también si no había |
| `PUT /professional-profiles/{user_id}/credentials/{credential_id}/maily-review` | `clinic_scoped("staff_reviews:write")` | `ReviewWrite` | 200 `ReviewRead` con alcance Maily |
| `DELETE /professional-profiles/{user_id}/credentials/{credential_id}/maily-review` | `clinic_scoped("staff_reviews:delete")` | — | 204; también si no había |

Errores de `PUT`:

| Caso | Respuesta |
|---|---|
| La persona no tiene constancia | 422 `business_rule` |
| La credencial no tiene cédula | 422 `business_rule` |
| `organization-review` en una organización con plan Individual | 422 `business_rule` |
| La `license` o la institución del cuerpo no son las actuales (la escrita, sin importar mayúsculas) | 409 `request_in_progress`: «La cédula o su institución cambiaron mientras la revisabas; vuelve a cargarla.» (la institución, decidido por Emanuel con B4 el 1-dic) |
| maily-system-api no responde al leer el plan | 503 `dependency_unavailable` |

- `PUT` es idempotente: repetir la misma decisión deja una sola revisión. Cambiar `verified` por `rejected` (o al
  revés) reemplaza la revisión de ese alcance.
- `DELETE` quita la revisión de **su** alcance, verificada o rechazada; nunca la del otro alcance.
- Sin `Idempotency-Key` (constitución VI: reemplazos).

### Lista del personal de una clínica, con sus verificaciones

| Método y ruta | Política | Respuesta |
|---|---|---|
| `GET /professional-profiles?clinic_id=&profile_type=&pending=&page=&limit=` | `clinic_scoped("staff:update")` | 200 `ProfessionalStaffPage` |

- Trae a las personas con perfil profesional **activo** en `clinic_id`, en el orden de `GET /staff-profiles` (fecha del
  perfil); el nombre viene del personal de la organización.
- `pending=true` deja solo a quien tiene constancia y alguna cédula sin verificar en esa clínica.

### Bandeja de Soporte

| Método y ruta | Política | Respuesta |
|---|---|---|
| `GET /professional-reviews/pending?page=&limit=` | `secured("staff_reviews:read")`, sin `clinic_id` | 200 `PendingReviewPage`; 503 si maily-system-api no responde |

- Trae a quien tiene perfil activo en una clínica de una organización con plan Individual, constancia y alguna
  credencial con cédula sin revisión de Maily.
- Orden: de la constancia más antigua a la más reciente, y después por `user_id`.

## Cambios a rutas existentes

| Ruta | Cambio |
|---|---|
| `GET /professional-profiles/me` | `MyProfessionalProfileRead` gana `license_certificate`; cada credencial gana `verification` y `reviews` |
| `GET /professional-profiles/{user_id}` y `/prescription-data` | Cada credencial (y cada cédula de la consulta de receta) gana `verification`: la que vale en `clinic_id` |
| `PATCH`/`DELETE` de `/professional-profiles/me/degrees/…` y `/specialties/…` | Cambiar `license` o la institución, o quitar la credencial, borra sus revisiones (y la marca del perfil si era la principal) |
| `GET /staff-profiles`, `/staff-profiles/me`, `/staff-profiles/{user_id}` | `license_verified_by` y `license_verified_at` vienen de la marca calculada (research R9); `specialties[].verified_by` y `verified_at`, de la verificación que vale en `clinic_id` (antes, nulos) |
| `POST` y `DELETE /staff-profiles/{user_id}/license-verification` | **Se quitan** (research R11) |

## DTO

```text
LicenseCertificateRead   { uploaded_at, size_bytes }

ReviewScope              { kind: "maily" | "organization", organization_id | null, organization_name | null }

CredentialVerification   { scope: ReviewScope, verified_at }              # la que vale en la clínica indicada

CredentialRead (014)     … + verification: CredentialVerification | null

ReviewRead               { scope: ReviewScope, status: "verified" | "rejected", reason | null, license, reviewed_at }

MyCredentialRead         CredentialRead + reviews: ReviewRead[]           # todas, de todos los alcances
MyProfessionalProfileRead (014)
                         … degrees y specialties como MyCredentialRead[]
                         + license_certificate: LicenseCertificateRead | null

ReviewWrite              { clinic_id (en la consulta), status: "verified" | "rejected",
                           license: str (^[A-Z0-9-]{4,20}$, en mayúsculas),
                           institution_id: uuid | null,     # la del catálogo que vio quien revisa
                           institution_name: str | null,    # o la escrita; las dos null si no tenía; las dos: 422
                           reason: str | null }   # 1 a 300 caracteres si rejected; prohibido si verified;
                                                  # extra="forbid"

ProfessionalStaffItem    { user_id, first_name | null, paternal_last_name | null, maternal_last_name | null,
                           profile_type, has_license_certificate,
                           credentials: StaffCredentialRead[] }
StaffCredentialRead      CredentialRead + organization_review: { status, reason | null, reviewed_at,
                                          reviewed_by_name | null } | null
                                        + maily_verified: bool
ProfessionalStaffPage    { items: ProfessionalStaffItem[], total, page, limit }

PendingReviewItem        { user_id, first_name | null, paternal_last_name | null, maternal_last_name | null,
                           clinic_id,                       # clínica Individual donde está activa: para las
                                                            # rutas de la persona
                           license_certificate_uploaded_at,
                           pending: { credential_id, kind, name | null, license }[] }
PendingReviewPage        { items: PendingReviewItem[], total, page, limit }
```

Reglas de los DTO:

- `reviewed_by` (el id) nunca sale en una respuesta.
- `reviewed_by_name` es el nombre en el personal de la organización de `clinic_id`, y solo aparece en las revisiones
  de esa organización; de Maily no hay nombre.
- El motivo de un rechazo lo ven la persona (en `reviews`) y quien revisa con ese alcance (en la lista del personal);
  nunca va a la bitácora.

## Permisos (RBAC)

| Permiso | Quién lo tiene | Para qué en la 015 |
|---|---|---|
| `staff:update` (Clínica) | Owner y ClinicAdmin | Ver la constancia y revisar con el alcance de su organización, en plan Empresarial |
| `staff_reviews:read` (Sistema) | Soporte (y Administrator, como en la 1.3.28) | Bandeja, constancia de cualquier persona |
| `staff_reviews:write` (Sistema) | Soporte (y Administrator) | Verificar o rechazar con alcance Maily |
| `staff_reviews:delete` (Sistema) | Soporte (y Administrator) | Retirar una revisión de Maily |

## Lo que lee mailySoft-pacientes

Sin cambio: `staff_profiles.license_verified_at` (y las demás columnas de la 014), ahora calculada con la verificación
que vale en cada clínica (FR-024).
