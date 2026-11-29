---

description: "Task list template for feature implementation"
---

# Tasks: El precio de un plan debe ser mayor que 0

**Input**: Design documents from `/specs/028-positive-plan-prices/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [quickstart.md](./quickstart.md). Sin `contracts/`: el Backoffice no cambia lo que envía ni lo que lee de la API (plan.md, Project Structure).

**Tests**: incluidas. La constitución (principio VII) exige pruebas en el mismo PR y test-first en los esquemas Zod (research D6): las pruebas de T001, T003 y T004 se escriben antes que el cambio y DEBEN fallar al principio. El simulador MSW de la API no se toca (research D3).

**Organization**: una sola historia de usuario (US1, P1, la única de `spec.md`), más Polish. Sin fases de Setup ni Foundational: no hay dependencias, configuración ni piezas compartidas que preparar.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: se puede ejecutar en paralelo (archivos distintos y sin depender de tareas incompletas)
- **[Story]**: historia a la que pertenece la tarea (US1)
- Cada descripción incluye la ruta exacta del archivo

## Path Conventions

Proyecto único en la raíz del repositorio: `src/`. Solo se tocan `src/features/subscriptions/schemas/`, dos pruebas de `src/features/subscriptions/components/` y `PRICE_RULE` en `src/shared/messages/es.ts` (plan.md, Structure Decision). Ni `src/test/handlers`, ni `src/app`, ni otra feature. Código y mensajes de commit en inglés; textos de interfaz solo en `es.ts`.

---

## Phase 1: User Story 1 - El operador no puede guardar un plan con precio de 0 (Priority: P1) 🎯 MVP

**Goal**: al crear o editar una suscripción, un precio mensual o anual que vale 0 («0», «00», «0.0», «0.00») se rechaza junto al campo con «Escribe un importe de 0.01 a 99,999,999.99 solo con números y hasta dos decimales.» y no se envía nada; lo demás del formulario no cambia (FR-001 a FR-004).

**Independent Test**: en el alta y en la edición, escribir en cada precio «0», «0.00», «0.0», «00», «0.01» y «99999999.99», guardar y comprobar cuáles muestran el error junto al campo y cuáles se envían (spec, US1; quickstart P1 a P6).

### Tests for User Story 1 ⚠️

> Escribir estas pruebas primero y comprobar que fallan antes de implementar.

- [X] T001 [P] [US1] Ampliar `src/features/subscriptions/schemas/subscriptionForm.test.ts` (data-model.md; research D1, D2): en «the monthly price», quitar «0» de los aceptados y agregar «0.01» y «00.50»; nuevo `it.each(['0', '00', '0.0', '0.00', ' 0 '])` que espera `text.priceInvalid` («a price must be more than 0», FR-001). Lo mismo en «the annual price» con `text.annualPriceInvalid` (aceptados «0.01», «00.50», «45000», «99999999.99»). Nueva prueba: un precio mal escrito («4,500», «abc») da **un solo** issue en su ruta. Nueva prueba que fija FR-002: `text.priceInvalid` es exactamente «Escribe un importe de 0.01 a 99,999,999.99 solo con números y hasta dos decimales.» y `text.annualPriceInvalid` es el mismo texto.
- [X] T002 [P] [US1] Ampliar `src/features/subscriptions/schemas/price.test.ts`: casos de `toCents` `['00', 0]`, `['0.0', 0]` y `['0.01', 1]`, el fundamento de la regla de D1. (Pasan ya hoy: documentan la conversión de la que depende el esquema, no hace falta que fallen.)
- [X] T003 [P] [US1] Ampliar `src/features/subscriptions/components/SubscriptionCreatePage.test.tsx`: en «validating what is typed», (a) «0» en el precio mensual → `toHaveAccessibleDescription(text.validation.priceInvalid)` y `catalog.requestsTo('POST', PATH)` vacío (escenario 1); (b) «0.00» en el precio anual → `text.validation.annualPriceInvalid` junto al precio anual y nada enviado (escenario 2). En «creating the subscription», (c) «0.01» en los dos precios → se abre el detalle y el cuerpo del `POST` lleva `monthly_price: '0.01'` y `annual_price: '0.01'` (escenario 3). En «when the API refuses», (d) con `server.use` un 422 `validation_error` en `monthly_price` y `annual_price` → cada campo descrito con `text.errors.fields.monthlyPrice` / `.annualPrice`, sin el texto de la API (FR-003, escenario 6; research D3).
- [X] T004 [P] [US1] Ampliar `src/features/subscriptions/components/SubscriptionEditPage.test.tsx`: (a) en Pro (id 2, 4500.00), cambiar el precio mensual a «0» y guardar → `text.validation.priceInvalid` junto al precio y ningún `PATCH` a `/api/v1/subscriptions/2` (escenario 4); (b) en Enterprise (id 4, sembrado a 0.00), cambiar solo el nombre y guardar → el error junto al precio mensual y ningún `PATCH` a `/api/v1/subscriptions/4` (edge case, research D4).

### Implementation for User Story 1

- [X] T005 [US1] En `src/shared/messages/es.ts`, cambiar `PRICE_RULE` a «Escribe un importe de 0.01 a 99,999,999.99 solo con números y hasta dos decimales.» (research D2: cambia a la vez `validation.priceInvalid`, `validation.annualPriceInvalid`, `errors.fields.monthlyPrice` y `errors.fields.annualPrice`). Hace pasar la prueba de FR-002 de T001.
- [X] T006 [US1] En `src/features/subscriptions/schemas/subscriptionForm.ts`, agregar `priceSchema(required, invalid)`: `z.string().trim().min(1, { error: required, abort: true }).regex(PRICE_INPUT_PATTERN, { error: invalid, abort: true }).refine((value) => toCents(value) > 0, { error: invalid })` (research D1; data-model.md, «Orden de las comprobaciones»), y usarlo en `monthlyPrice` (`text.priceRequired`, `text.priceInvalid`) y `annualPrice` (`text.annualPriceRequired`, `text.annualPriceInvalid`). Sin tocar `toFormValues`, `toCreateSubscriptionBody` ni `toUpdateSubscriptionBody` (FR-004). Hace pasar T001, T003 y T004.
- [X] T007 [P] [US1] En `src/features/subscriptions/schemas/price.ts`, corregir el comentario de `PRICE_INPUT_PATTERN`: es el formato (dígitos, punto decimal opcional con hasta dos decimales, hasta 99,999,999.99); el mínimo de 0.01 lo comprueba `subscriptionFormSchema` con `toCents` (028). La expresión no cambia.
- [X] T008 [US1] Correr `npm test -- src/features/subscriptions src/app/router/subscriptions`: todo en verde, incluidas las pruebas de la 003 y la 012 que leen el mensaje de precio inválido por su clave (escenario 5, sin cambios en ellas). Resultado (2026-11-29): 58 archivos, 795 pruebas en verde.

**Checkpoint**: el formulario de alta y edición rechaza un precio de 0 junto al campo, sin enviar nada, y marca como hoy el precio que la API rechace.

---

## Phase 2: Polish & Cross-Cutting Concerns

**Purpose**: las puertas de calidad del repositorio y el cierre de la feature.

- [X] T009 Correr las verificaciones de `package.json`: `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test`, `npm run build` y `npm run size`; anotar los resultados (número de pruebas) en las notas de este archivo. Resultado (2026-11-29): typecheck, lint, formato y build sin errores; `size` 312.8 KB de 320 KB; `npm test` 419 archivos y 5108 pruebas: con la máquina cargada por otra suite, 14 pruebas de 3 archivos agotaron su tiempo (15 y 30 s); repetidos con la máquina libre, los 3 archivos pasan (41 pruebas), y la prueba W14 de módulos, que es la única que volvió a agotar su tiempo en esa repetición, pasa sola en esta rama y en `main`.
- [ ] T010 Recorrido manual de [quickstart.md](quickstart.md) §2 (P1 a P7) contra un ambiente con la API de suscripciones. Pendiente: el único ambiente disponible guarda en la base compartida de Azure dev, y P3 y P4 crean y editan planes reales; no se hizo sin el OK de la persona responsable. Lo que P1 a P7 comprueban del formulario lo cubren las pruebas de componentes de T001 a T004.

---

## Dependencies & Execution Order

### Phase Dependencies

- **User Story 1 (Phase 1)**: sin dependencias previas.
- **Polish (Phase 2)**: T009 depende de T008; T010, de un ambiente con la API (no de esta sesión).

### Within User Story 1

- T001, T003 y T004 se escriben primero y fallan; T002 documenta la base y ya pasa.
- T005 y T006 hacen pasar T001, T003 y T004 (T001 necesita los dos: el texto y la regla).
- T007 es solo un comentario y no bloquea nada.
- T008 al final de la historia.

### Parallel Opportunities

- T001, T002, T003 y T004: cuatro archivos de prueba distintos.
- T005, T006 y T007: tres archivos de producción distintos (T005 y T006 se validan juntos en T008).

---

## Parallel Example: User Story 1

```bash
# Las cuatro pruebas a la vez (archivos distintos):
Task: "T001 subscriptionForm.test.ts: las formas del 0, 0.01, un solo issue, texto de FR-002"
Task: "T002 price.test.ts: toCents de 00, 0.0 y 0.01"
Task: "T003 SubscriptionCreatePage.test.tsx: escenarios 1-3 y FR-003"
Task: "T004 SubscriptionEditPage.test.tsx: escenario 4 y el plan que ya vale 0"
```

---

## Implementation Strategy

### MVP First (User Story 1 — la única)

1. Pruebas T001 a T004; comprobar que T001, T003 y T004 fallan.
2. T005 a T007; T008 en verde.
3. T009: todas las puertas del repositorio en verde antes del commit.

### Incremental Delivery

No aplica con una sola historia: la Phase 1 entrega todo el valor; la Phase 2 solo verifica.

---

## Notes

- `[P]` = archivos distintos, sin dependencias pendientes entre sí.
- Decisiones tomadas al generar las tareas, sin preguntar (la opción más conservadora):
  - **Sin Setup ni Foundational**: no hay nada que preparar; agregarlas sería ceremonia sin contenido.
  - **Escenario 4 con Pro (4500.00)** en vez del plan de 499.00 del ejemplo de la spec: el catálogo
    sembrado del simulador no tiene un plan de 499.00 y el comportamiento es el mismo.
  - **El edge case del plan que ya vale 0 con Enterprise (id 4)**, ya sembrado a 0.00, sin cambiar
    el simulador (research D3).
  - **Escenario 5 sin pruebas nuevas**: las de la 003 y la 012 ya lo cubren y leen el mensaje por su
    clave, así que comprueban el texto nuevo sin cambios (research D6).
  - **T010 queda para la integración**: en esta sesión no se arrancan servidores de desarrollo ni se
    corre e2e contra servicios reales.
