# Feature Specification: Todo plan incluye Personal

**Feature Branch**: `030-staff-always-included`

**Created**: 2026-12-11

**Status**: Draft

**Input**: User description: «Todos los planes, individual y empresarial incluyen Personal. Por ejemplo, el plan más pequeño, incluye por lo menos una asistente. Pero no me está apareciendo. Revisa y corrige esta situación.» Lo dijo la persona responsable el 2026-12-11 (ver «Clarifications»).

## Contexto

**El formulario de un plan hoy** (feature 021). Al crear o editar una suscripción, la lista de módulos sale del catálogo vigente de módulos de clínica; «Pacientes» aparece siempre marcado y deshabilitado, con la nota «Siempre incluido», y los demás se marcan o desmarcan libremente. En Azure dev, Luna, Tritón y Tierra se guardaron sin «Personal», y por eso los Dueños de esos planes no ven la sección Personal en el Frontend de clínicas.

**Qué cambia en la API de suscripciones** (`maily-system-api`, spec `017-staff-always-included`, versión 4.3.0): `module_keys` siempre incluye `patients` y `staff`, se envíen o no, y una migración agrega `staff` a los planes existentes (en los ambientes compartidos, `V53` de mailySoft-DB).

**Qué cambia aquí.** «Personal» se comporta como «Pacientes»: siempre marcado, deshabilitado y con «Siempre incluido», al crear y al editar, para que el formulario nunca muestre algo distinto de lo que la API guarda.

## Clarifications

### Session 2026-12-11

- Q: ¿Qué planes incluyen Personal? → A: Todos, Individual y Empresarial (lo dijo la persona responsable).
- Q: ¿Se puede quitar «Personal» de un plan? → A: No (opción recomendada, sin pregunta): la API lo vuelve a poner, así que el formulario lo muestra marcado y deshabilitado, igual que «Pacientes».

## User Scenarios & Testing *(mandatory)*

### User Story 1 - «Personal» siempre marcado en el formulario del plan (Priority: P1)

Quien administra el catálogo crea o edita un plan y ve «Personal» marcado, deshabilitado y con «Siempre incluido»; lo que guarda siempre lleva `staff`.

**Why this priority**: sin esto, el formulario dejaría desmarcar «Personal» y la API lo volvería a poner: el operador vería una cosa y se guardaría otra.

**Independent Test**: abrir el alta y la edición de un plan con el catálogo de módulos simulado.

**Acceptance Scenarios**:

1. **Given** el alta de un plan, **When** se abre el formulario, **Then** «Pacientes» y «Personal» aparecen marcados, deshabilitados y con «Siempre incluido».
2. **Given** la edición de un plan que no tiene `staff`, **When** se abre, **Then** «Personal» aparece marcado, y al guardar los módulos se envía `staff`.
3. **Given** el alta de un plan sin marcar nada más, **When** se guarda, **Then** se envían `patients` y `staff`.
4. **Given** un catálogo de módulos que no ofrece `staff`, **When** se abre el formulario, **Then** no aparece «Personal» ni se envía (igual que con «Pacientes»).

### Edge Cases

- El contador «N de M marcados» cuenta «Personal» como marcado.
- La vista previa del plan muestra «Personal» como cualquier otro módulo incluido.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: «Personal» (`staff`) MUST mostrarse siempre marcado, deshabilitado y con «Siempre incluido» en el formulario de alta y de edición, igual que «Pacientes», cuando el catálogo vigente lo ofrece.
- **FR-002**: Lo que se envía al crear o editar los módulos MUST incluir `staff` cuando el catálogo lo ofrece, aunque la selección no lo tuviera.
- **FR-003**: Ningún otro módulo cambia de comportamiento.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Ningún alta ni edición desde el Backoffice puede dejar un plan sin «Personal».
- **SC-002**: Lo marcado en el formulario coincide con lo que la API guarda (sin `staff` que reaparezca al recargar).

## Assumptions

- `staff` es un módulo activo de tipo Clínica en el catálogo de la API de usuarios.
- El número 029 lo usa la spec `029-license-reviews` (PR #25, abierto desde el 2026-12-02); por eso esta es la 030.
- La API de suscripciones 4.3.0 (spec 017) ya está en `main`; esta spec no depende de que esté desplegada para funcionar: solo deja de permitir desmarcar «Personal».
