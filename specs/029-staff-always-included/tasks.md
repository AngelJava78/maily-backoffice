# Tasks: Todo plan incluye Personal

**Input**: Design documents from `/specs/029-staff-always-included/`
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

- [ ] T007 Correr `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test`, `npm run build` y
  `npm run size`
- [ ] T008 Recorrido manual de [quickstart.md](quickstart.md) contra la API de suscripciones 4.3.0

## Dependencies & Execution Order

T001–T003 (pruebas) → T004 → T005 → T006 → T007 → T008.

## Implementation Strategy

Una sola historia, entregada en un PR junto con sus pruebas.
