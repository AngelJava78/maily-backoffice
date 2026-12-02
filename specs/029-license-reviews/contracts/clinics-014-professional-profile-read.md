<!--
  FOTO PARCIAL del contrato de mailySoft-clinicas 014 (fusionada en main), copiada el 2026-12-01 por la
  feature 029 del Backoffice: solo la lectura de una persona por la clínica, sus DTO y sus errores, que la
  revisión usa para mostrar la institución y el estado de cada cédula (research D8).
  Origen: mailySoft-clinicas, specs/014-professional-identity/contracts/professional-identity-api.md
          (sha256 4832cfe3d17d…). La 015 agrega a CredentialRead el campo «verification» (ver la otra foto).
  La fuente de verdad sigue siendo ese archivo y el OpenAPI de Clínicas; esta copia no se edita.
-->

# Contrato: identidad profesional por persona (014) — extracto

OpenAPI es la fuente de verdad (constitución II): esto es lo que se publica en él al implementar. Prefijo `/api/v1`.
Errores con el formato de la plataforma `{code, message, errors}`. `clinic_id` en la consulta (en el cuerpo en
`POST`), obligatorio para todos, también para la propia persona y para un rol de sistema (principio III).

### Lectura por la clínica

| Método y ruta | Política | Respuesta |
|---|---|---|
| `GET /professional-profiles/{user_id}` | `clinic_scoped(AnyOf("clinics:read", "staff_reviews:read"))` | 200 `ProfessionalProfileRead` |
| `GET /professional-profiles/{user_id}/prescription-data` | `clinic_scoped(SelfOr("clinics:read"))` | 200 `PrescriptionDataRead` |

- Las dos responden 404 si la persona no tiene un perfil **activo** en `clinic_id`, con el mismo cuerpo que una
  persona que no existe (FR-008).
- Nunca traen la firma.

## DTO

```text
InstitutionRead          { id, name, short_name | null, kind }
InstitutionPage          { items: InstitutionRead[], total, page, limit }

InstitutionRef           { id | null, name, short_name | null }   # id null: escrita a mano, sin logo

CredentialRead           { id, kind, name | null, license | null, institution: InstitutionRef | null,
                           is_primary, created_at, updated_at | null }

DegreeCreate             { clinic_id, name?, license?, institution_id?, institution_name?, is_primary? (true) }
DegreeUpdate             { name?, license?, institution_id?, institution_name?, is_primary? (solo true) }   # minProperties 1
SpecialtyCreate          { clinic_id, name, license?, institution_id?, institution_name? }
SpecialtyUpdate          { name?, license?, institution_id?, institution_name? }                             # minProperties 1

PrescriptionInstitutionRead   { position, institution: InstitutionRef }
PrescriptionInstitutionList   { items: PrescriptionInstitutionRead[] }
PrescriptionInstitutionsUpdate { items: [{ institution_id? | institution_name? }] }   # 0 a 5, en orden

ProfessionalProfileRead   { user_id, degrees: CredentialRead[], specialties: CredentialRead[],
                            prescription_institutions: PrescriptionInstitutionRead[],
                            photo_url | null }                      # URL firmada de 5 minutos
MyProfessionalProfileRead = ProfessionalProfileRead + { has_signature }

PrescriptionDataRead      { user_id,
                            licenses: [{ kind, name | null, license, institution_name | null }],   # solo credenciales con cédula
                            institutions: [{ position, name, short_name | null, logo_url | null }] }  # logo: URL firmada de 5 minutos
```

## Errores de las rutas nuevas

| HTTP | `code` | Cuándo |
|---|---|---|
| 409 | `duplicate_name` | Cédula ya registrada en la plataforma (sin decir de quién); título o especialidad repetidos en la persona |
| 422 | `validation_error` | Formato de la cédula; institución del catálogo y escrita a la vez; cuerpo vacío; archivo no válido |
| 422 | `invalid_reference` | `institution_id` que no existe o está inactiva; institución para la receta que no es de ninguna credencial propia |
| 422 | `business_rule` | Más de 5 instituciones para la receta, o repetidas |
| 404 | `not_found` | Sin perfil activo en la clínica; credencial ajena o inexistente; sin firma |
| 403 | `permission_denied` | Rol de sistema en `/me`; quien no es la persona en lo que solo ella hace |
| 503 | `authorization_unavailable`, `dependency_unavailable` | Usuarios o el almacenamiento no respondieron |

