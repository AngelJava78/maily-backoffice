# Quickstart: validar que el precio de un plan debe ser mayor que 0

**Feature**: `028-positive-plan-prices` | **Plan**: [plan.md](plan.md)

Parte de [../020-subscriptions-ui-improvements/quickstart.md](../020-subscriptions-ui-improvements/quickstart.md):
Auth0, las cuentas, el permiso `subscriptions:*` y el resto del formulario no cambian y no se
repiten aquí. Sin dependencias nuevas: `npm ci` basta.

## 1. Comprobaciones automáticas

```bash
npm run typecheck
npm run lint
npm run format:check
npm test
npm run build
npm run size
```

Esperado: todo en verde. Las pruebas de esta feature están en
`src/features/subscriptions/schemas/` (`subscriptionForm.test.ts`, `price.test.ts`) y
`src/features/subscriptions/components/` (`SubscriptionCreatePage.test.tsx`,
`SubscriptionEditPage.test.tsx`); se pueden correr solas con
`npm test -- src/features/subscriptions`. Sin E2E nuevo (research D6).

## 2. Recorrido manual

Con el Backoffice apuntando a una API de suscripciones cualquiera (con o sin su spec 016) y una
persona con `subscriptions:read`, `subscriptions:write` y `subscriptions:update`.

| # | Spec | Pasos | Resultado esperado |
|---|---|---|---|
| P1 | US1-1, FR-001, FR-002 | «Nueva suscripción»: completar todo con «0» en el precio mensual y pulsar «Guardar». | Junto al precio mensual: «Escribe un importe de 0.01 a 99,999,999.99 solo con números y hasta dos decimales.»; el foco va al primer campo con error y no se envía nada (pestaña Red sin `POST`). |
| P2 | US1-2, FR-001 | Igual, con «0.00» en el precio anual (y un mensual válido). Repetir con «00» y «0.0». | El mismo mensaje junto al precio anual; nada enviado. |
| P3 | US1-3 | Igual, con «0.01» en los dos precios. | La suscripción se crea y se abre su detalle con «$0.01/mes». |
| P4 | US1-4, FR-001 | Editar una suscripción con precio mensual mayor que 0, cambiarlo a «0» y guardar. | El error junto al precio mensual; nada enviado (sin `PATCH`). |
| P5 | US1-5, FR-004 | Probar «», «-1», «4,500» y «$4500» en cada precio. | Vacío: «El precio mensual es obligatorio.» / «El precio anual es obligatorio.», como hoy; los demás, el mensaje del rango nuevo. |
| P6 | Edge case | Solo si el ambiente aún tiene un plan de precio 0: editarlo, cambiar solo el nombre y guardar. | El error junto al precio; hay que escribir un precio mayor que 0 para guardar cualquier cambio. |
| P7 | FR-004, edge case | Mientras se escribe «0» en el precio mensual, mirar la vista previa. | Muestra lo escrito («$0.00/mes»), como hoy; el error aparece solo al guardar. |

El escenario 6 de la spec (la API rechaza un precio con 422 y el campo queda marcado) no se puede
provocar a mano desde el formulario, que ya no envía un 0: lo cubren las pruebas automáticas con una
respuesta 422 escrita a mano (research D3).
