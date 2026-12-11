# Tasks: Todo plan incluye Personal

**Input**: Design documents from `/specs/030-staff-always-included/`
**Prerequisites**: plan.md, research.md, data-model.md, quickstart.md

## Phase 1: User Story 1 - «Personal» siempre marcado en el formulario del plan (Priority: P1) 🎯 MVP

**Goal**: «Personal» se comporta como «Pacientes» en el alta y en la edición.

**Independent Test**: `npm test -- src/features/subscriptions src/app/router/subscriptions`.

### Tests for User Story 1 ⚠️

- [X] T001 [P] [US1] `src/features/subscriptions/policy/clinicModuleSelection.test.ts`: `staff` se agrega cuando el
  catálogo lo ofrece y no cuando no; `patients` sigue igual
- [X] T002 [P] [US1] `src/features/subscriptions/components/ModulesField.test.tsx`: «Pacientes» y «Personal»
  marcados, deshabilitados y con «Siempre incluido»; el contador los cuenta
- [X] T003 [P] [US1] Pruebas de alta y edición (`SubscriptionCreatePage.test.tsx`, `SubscriptionEditPage.test.tsx` o
  las de `src/app/router/subscriptions`): el alta envía `patients` y `staff`; editar un plan sin `staff` lo envía
  (también `useCreateSubscription.test.tsx` y las pruebas del simulador `src/test/handlers/subscriptionsCatalog/`:
  `model`, `create`, `update` y `reads`)

### Implementation for User Story 1

- [X] T004 [US1] `src/features/subscriptions/schemas/clinicModule.ts`: `REQUIRED_MODULE_KEYS` e `isRequiredModule`
  (research D1)
- [X] T005 [US1] `policy/clinicModuleSelection.ts`, `components/ModulesField.tsx` y
  `components/SubscriptionCreatePage.tsx` usan la lista
- [X] T006 [US1] La simulación `src/test/handlers/subscriptionsCatalog/model.ts` guarda las dos claves (como la API
  4.3.0) y las pruebas que armaban el formulario con `REQUIRED_MODULE_KEY` usan la lista

## Phase 2: Polish & Cross-Cutting Concerns

- [X] T007 Correr `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test`, `npm run build` y
  `npm run size`

  **Resultado (2026-12-11)**: tipos, lint y formato limpios; build y size 312.8 de 320 KB; las 798 pruebas de
  suscripciones y las 195 del simulador pasan aquí. La suite completa local se vencía por tiempo (30 s) también en
  pantallas que esta spec no toca, por corridas de vitest encimadas en la misma máquina; la revisión «quality» de
  GitHub (`npm run test:coverage`, build, size y audit) pasó en el PR #27.
- [X] T008 Recorrido manual de [quickstart.md](quickstart.md) contra la API de suscripciones 4.3.0

  **Resultado (2026-12-11)**: los dos pasos pasan, con el Backoffice en 8082 desde `main` (46b45a0) y la API de
  suscripciones 4.3.0 en 8001, con Ana Admin.
  - Paso 1: en «Nueva suscripción», «Pacientes» y «Personal» salen marcados, deshabilitados y con «Siempre
    incluido». No se guardó nada.
  - Paso 2: en la edición de Luna, «Personal» está marcado y bloqueado, junto con sus otros 7 módulos. Al guardar
    sin tocar nada, el Backoffice avisa «No había cambios que guardar.» y no envía ninguna escritura. Luego vuelve a
    pedir Luna a la API (GET), y Luna sigue con Personal y con la misma «Última modificación» (26 nov 2026).
  - Para volver a ver el plan se usó «Editar» y el detalle, no la recarga del navegador: recargar cierra la sesión,
    porque el acceso se guarda solo en memoria.

## Dependencies & Execution Order

T001–T003 (pruebas) → T004 → T005 → T006 → T007 → T008.

## Implementation Strategy

Una sola historia, entregada en un PR junto con sus pruebas.
