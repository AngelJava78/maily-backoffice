# Research: Todo plan incluye Personal

## D1 - Una lista de módulos obligatorios en lugar de una clave

- **Decision**: `REQUIRED_MODULE_KEYS = ['patients', 'staff']` e `isRequiredModule(key)` en
  `schemas/clinicModule.ts`; todos los usos de `REQUIRED_MODULE_KEY` pasan a la lista.
- **Rationale**: es la misma regla de la API de suscripciones (`ALWAYS_INCLUDED_KEYS`, spec 017) y deja un solo
  lugar que la decide.
- **Alternatives considered**: una segunda constante `STAFF_MODULE_KEY` con su propio caso en cada componente
  (dos reglas iguales escritas dos veces).

## D2 - Qué pasa si el catálogo no ofrece `staff`

- **Decision**: igual que con `patients`: solo se agrega si el catálogo vigente lo ofrece.
- **Rationale**: el formulario nunca muestra ni envía una clave que no está en el catálogo (feature 021, FR-005).
