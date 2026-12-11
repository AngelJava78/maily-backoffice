# Implementation Plan: Todo plan incluye Personal

**Branch**: `029-staff-always-included` | **Date**: 2026-12-11 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/029-staff-always-included/spec.md`

## Summary

El único módulo obligatorio del formulario (`REQUIRED_MODULE_KEY = 'patients'`, feature 021) pasa a ser una lista,
`REQUIRED_MODULE_KEYS = ['patients', 'staff']`, con `isRequiredModule(key)` ([research](research.md) D1).
`resolveModuleSelection` agrega cada clave obligatoria que el catálogo ofrece, `ModulesField` deshabilita y marca
las dos con «Siempre incluido», y el alta empieza con las dos. La simulación del API de suscripciones
(`src/test/handlers/subscriptionsCatalog/model.ts`) se comporta como la 4.3.0: siempre guarda las dos claves.

## Technical Context

**Language/Version**: TypeScript 5 (estricto), React 19.

**Primary Dependencies**: las del proyecto (MUI, React Hook Form, Zod, TanStack Query), sin nuevas.

**Storage**: N/A.

**Testing**: Vitest + Testing Library + MSW (la simulación del API de suscripciones).

**Target Platform**: navegador (Backoffice).

**Project Type**: aplicación web (un frontend).

**Performance Goals**: sin cambio; sin código nuevo en la entrada (todo en el trozo de suscripciones).

**Constraints**: `npm run size` sin crecer de forma apreciable.

**Scale/Scope**: 4 archivos de `src/features/subscriptions`, la simulación y sus pruebas.

## Constitution Check

| Principio | Cumple | Nota |
|---|---|---|
| I (una feature no importa internos de otra) | Sí | Todo queda en `features/subscriptions`. |
| II (DTO → modelo) | Sí | Sin cambios de esquema de la API. |
| Pruebas antes del código | Sí | Las pruebas nuevas y ajustadas van antes del cambio. |
| Textos en español | Sí | Se reutiliza «Siempre incluido». |

## Project Structure

### Documentation (this feature)

```text
specs/029-staff-always-included/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── checklists/requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
src/features/subscriptions/schemas/clinicModule.ts           # REQUIRED_MODULE_KEYS, isRequiredModule
src/features/subscriptions/policy/clinicModuleSelection.ts   # agrega las claves obligatorias del catálogo
src/features/subscriptions/components/ModulesField.tsx       # marca y deshabilita las obligatorias
src/features/subscriptions/components/SubscriptionCreatePage.tsx  # el alta empieza con las dos
src/test/handlers/subscriptionsCatalog/model.ts              # la simulación guarda las dos, como la 4.3.0
```

## Complexity Tracking

Sin entradas.
