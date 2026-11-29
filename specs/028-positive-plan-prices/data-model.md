# Data Model: El precio de un plan debe ser mayor que 0

**Feature**: `028-positive-plan-prices` | **Plan**: [plan.md](plan.md) | **Research**: [research.md](research.md)

Solo frontend: ninguna entidad nueva ni cambio de forma. Cambia una regla de validación de los
valores del formulario de una suscripción (`SubscriptionFormValues`, features 003 y 012). El modelo
de dominio que se lee de la API (`Subscription`, `subscriptionSchema`) no cambia (research D5).

## Valores del formulario: los dos precios

`features/subscriptions/schemas/subscriptionForm.ts` (`subscriptionFormSchema`). Los dos campos son
texto, se recortan los espacios al inicio y al final y se envían tal como se escribieron
(`toCreateSubscriptionBody`, `toUpdateSubscriptionBody`, sin cambios).

| Campo | Regla hasta hoy (003 FR-006, 012 FR-012) | Regla con esta feature (FR-001) |
|---|---|---|
| `monthlyPrice` | obligatorio; formato `PRICE_INPUT_PATTERN`; de 0 a 99,999,999.99 | obligatorio; formato `PRICE_INPUT_PATTERN`; **de 0.01** a 99,999,999.99 (`toCents(valor) > 0`) |
| `annualPrice` | igual que `monthlyPrice` | igual que `monthlyPrice` |

Orden de las comprobaciones de cada precio; la primera que falla es la única que se muestra:

| # | Comprobación | Mensaje (clave de `messages.subscriptions.validation`) |
|---|---|---|
| 1 | no vacío tras recortar | `priceRequired` / `annualPriceRequired` (sin cambios) |
| 2 | `PRICE_INPUT_PATTERN`: `^\d{1,8}(\.\d{1,2})?$` (sin cambios) | `priceInvalid` / `annualPriceInvalid` |
| 3 | `toCents(valor) > 0` (nueva) | `priceInvalid` / `annualPriceInvalid` |

`priceInvalid` y `annualPriceInvalid` valen `PRICE_RULE`: «Escribe un importe de 0.01 a
99,999,999.99 solo con números y hasta dos decimales.» (FR-002, research D2).

| Escrito | Resultado |
|---|---|
| «0», «00», «0.0», «0.00», « 0 » | inválido (3) |
| «0.01», «00.50», «4500», «99999999.99» | válido |
| «», «   » | obligatorio (1) |
| «-1», «4,500», «$4500», «12.345», «100000000» | inválido (2), como hoy |

## Rechazo de la API (sin cambios de forma)

Un 422 `validation_error` con `field: "monthly_price"` o `"annual_price"` se sigue poniendo junto a
ese campo con `messages.subscriptions.errors.fields.monthlyPrice` / `.annualPrice` (FR-003), que
también valen `PRICE_RULE` y por eso dicen el rango nuevo (research D2).
