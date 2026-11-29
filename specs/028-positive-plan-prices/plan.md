# Implementation Plan: El precio de un plan debe ser mayor que 0

**Branch**: `028-positive-plan-prices` | **Date**: 2026-11-28 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/028-positive-plan-prices/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command; its definition describes the execution workflow.

## Summary

El formulario de alta y edición de una suscripción deja de aceptar un precio mensual o anual de 0 en
cualquiera de sus formas («0», «00», «0.0», «0.00») y lo dice junto al campo, sin enviar nada, con el
mensaje nuevo «Escribe un importe de 0.01 a 99,999,999.99 solo con números y hasta dos decimales.».
Repite en la pantalla la regla que la API de suscripciones impone con su spec 016; lo demás del
formulario no cambia.

Enfoque técnico, con el detalle y las alternativas en [research.md](research.md):

1. **La regla va en el esquema del formulario** (D1): un `priceSchema` común a los dos precios
   comprueba, en este orden, que no esté vacío, el formato de siempre (`PRICE_INPUT_PATTERN`, sin
   cambios) y que `toCents(valor) > 0`. Un precio mal escrito sigue dando un solo error.
2. **Un solo texto nuevo** (D2): `PRICE_RULE` en `es.ts` dice el rango desde 0.01; lo comparten el
   rechazo del formulario y el de la API, para los dos precios.
3. **El simulador MSW no cambia** (D3): el formulario nunca envía un 0, y el rechazo de la API se
   prueba con un 422 escrito a mano, como otros rechazos que el formulario impide.
4. **Un plan que ya vale 0** (D4) se precarga y se rechaza al guardar, sin código propio.
5. **Lectura, vista previa, ahorro anual y listados no cambian** (D5).
6. **Pruebas primero** (D6): esquema, luego pantallas de alta y edición.

## Technical Context

**Language/Version**: TypeScript 6.0.3 (`strict`, `noUncheckedIndexedAccess`), React 19.3.1 y Node.js ≥ 24.15.0 (`engines`), sin cambios.

**Primary Dependencies**: las ya en uso, sin dependencias nuevas. Zod 4.6.7 (`refine` y `abort` en las comprobaciones, como ya usan los días de prueba y los límites), React Hook Form 7.91.0 con `@hookform/resolvers` 6.0.0.

**Storage**: N/A. Sin estado nuevo de servidor, de cliente ni en la dirección.

**Testing**: Vitest 5.0.5, Testing Library 16.3.3, user-event 14.6.8, vitest-axe 0.1.0 y MSW 3.0.3 con el simulador `subscriptionsCatalog`, sin cambios (D3). Sin E2E nuevo.

**Target Platform**: SPA estática en navegadores de escritorio actuales, sin cambios.

**Project Type**: aplicación web de solo frontend, proyecto único en la raíz del repositorio.

**Performance Goals**: sin impacto: una comprobación más por precio al guardar; ningún archivo de la ruta de entrada crece de forma apreciable (presupuesto de 320 KB gzip).

**Constraints**: FR-004: los mensajes de precio obligatorio, el formato aceptado, la vista previa, el ahorro anual y el envío solo de lo que cambió al editar no cambian; la lectura del DTO sigue aceptando «0.00» para no romper la carga del catálogo (D5); no tocar el simulador de la API (D3) ni otras features.

**Scale/Scope**: 3 archivos de producción (`subscriptionForm.ts`, el comentario de `price.ts` y `PRICE_RULE` en `es.ts`) y 4 archivos de pruebas ampliados (`subscriptionForm.test.ts`, `price.test.ts`, `SubscriptionCreatePage.test.tsx`, `SubscriptionEditPage.test.tsx`). Ninguna ruta, componente, hook ni llamada a la API nueva.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

Evaluado contra la constitución v1.8.0. Solo se listan las reglas que la feature toca. «Antes» es el
estado al iniciar la investigación y «Después», tras el diseño.

| Regla | Cómo se cumple | Antes | Después |
|---|---|---|---|
| I. Estructura por features; sin abstracciones especulativas | Todo en `features/subscriptions/schemas`; `priceSchema` es una función local con dos usos reales, como `clinicLimitSchema` (D1); sin constante de mínimo (YAGNI) | ✅ | ✅ |
| II. Formularios validados con Zod; un esquema por entidad | La regla vive en `subscriptionFormSchema`, el único esquema del formulario; la lectura (`subscriptionSchema`) valida la forma y no cambia (D5) | ✅ | ✅ |
| III. React Hook Form con resolver Zod; errores de la API por campo | El error del 0 sale del resolver, junto al campo; el 422 de la API se sigue mapeando a `monthlyPrice`/`annualPrice` (FR-003, D2) | ✅ | ✅ |
| IV. El backend es la fuente de verdad; sin reglas autoritativas duplicadas | La regla repite la de la API 016 solo para avisar antes de enviar; la API sigue decidiendo (spec, Assumptions) | ✅ | ✅ |
| VI. Textos en español y centralizados | Un solo texto, `PRICE_RULE` en `es.ts` (D2); sin literales en JSX | ✅ | ✅ |
| VI. WCAG 2.1 AA | El error usa el mismo `helperText` asociado al campo (`aria-describedby`, `aria-invalid`) que los demás; la prueba de `axe` con errores ya existe | ✅ | ✅ |
| VII. Pruebas en el mismo PR; test-first en esquemas; MSW sin mockear `fetch` | D6: primero el esquema, luego las pantallas; el rechazo de la API con `server.use` (MSW); cobertura de `schemas` sin bajar | ✅ | ✅ |
| Stack y presupuesto de bundle | Ninguna dependencia nueva | ✅ | ✅ |

Filas no listadas (Auth0, cliente HTTP, estado navegable, observabilidad, patrón de recursos): sin
cambios.

**Resultado**: PASS antes y después del diseño. Nada que registrar en Complexity Tracking.

## Project Structure

### Documentation (this feature)

```text
specs/028-positive-plan-prices/
├── plan.md              # This file (/speckit-plan command output)
├── research.md          # Phase 0 output (/speckit-plan command)
├── data-model.md        # Phase 1 output: la regla de los dos precios del formulario
├── quickstart.md        # Phase 1 output (/speckit-plan command)
├── checklists/
│   └── requirements.md
└── tasks.md             # Phase 2 output (/speckit-tasks command - NOT created by /speckit-plan)
```

No se genera `contracts/`: el Backoffice no cambia lo que envía ni lo que lee de la API, y el rechazo
de un precio (422 `validation_error` en `monthly_price`/`annual_price`) ya está en los contratos de la
003 y la 012. El contrato que cambia es el de la API, y lo documenta su spec 016.

### Source Code (repository root)

```text
src/
├── features/subscriptions/
│   ├── schemas/
│   │   ├── subscriptionForm.ts           # priceSchema: vacío → formato → toCents > 0 (D1)
│   │   ├── subscriptionForm.test.ts      # las formas del 0, 0.01, un solo error, texto de FR-002 (D6)
│   │   ├── price.ts                      # solo el comentario de PRICE_INPUT_PATTERN: es el formato (D1)
│   │   └── price.test.ts                 # toCents de «00», «0.0» y «0.01» (D6)
│   └── components/
│       ├── SubscriptionCreatePage.test.tsx  # escenarios 1-3 y FR-003 con 422 a mano (D6)
│       └── SubscriptionEditPage.test.tsx    # escenario 4 y el plan que ya vale 0 (D4, D6)
└── shared/messages/es.ts                 # PRICE_RULE: «de 0.01 a 99,999,999.99» (D2)
```

**Structure Decision**: se mantiene la estructura por features (`app → features → shared`). Solo
cambian el esquema del formulario de `features/subscriptions` y un texto de `shared/messages`; no se
toca `src/test/handlers` (D3), `src/app` ni otra feature. **Archivo compartido con otro trabajo**
(posible conflicto al fusionar): `src/shared/messages/es.ts`, solo la constante `PRICE_RULE`.

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

Ninguna violación que justificar.
