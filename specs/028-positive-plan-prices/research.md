# Research: El precio de un plan debe ser mayor que 0

**Feature**: `028-positive-plan-prices` | **Date**: 2026-11-28 | **Plan**: [plan.md](plan.md)

Decisiones tomadas al planear, cada una con su razón y las alternativas descartadas. Los hechos del
formulario se leyeron en el código del Backoffice (rama `028-positive-plan-prices`, HEAD `ecd86e3`)
el 2026-11-28; los de la API, en la spec `016-positive-plan-prices` de `maily-system-api`, cuyo plan
aún se estaba escribiendo ese día. No hay preguntas de tecnología ni `NEEDS CLARIFICATION`: la
persona responsable ya respondió las tres dudas de negocio (spec, «Clarifications»).

## D1 — La regla «mayor que 0» va en el esquema del formulario, con `toCents`

**Decision**: `PRICE_INPUT_PATTERN` (`schemas/price.ts`) sigue siendo solo el **formato** del precio
(dígitos, punto decimal opcional, hasta dos decimales, hasta 99,999,999.99). El mínimo lo comprueba
`subscriptionFormSchema` con un esquema común a los dos precios:

```ts
const priceSchema = (required: string, invalid: string) =>
  z
    .string()
    .trim()
    .min(1, { error: required, abort: true })
    .regex(PRICE_INPUT_PATTERN, { error: invalid, abort: true })
    .refine((value) => toCents(value) > 0, { error: invalid });
```

`monthlyPrice` usa `priceSchema(text.priceRequired, text.priceInvalid)` y `annualPrice`,
`priceSchema(text.annualPriceRequired, text.annualPriceInvalid)`. `toCents` ya convierte sin coma
flotante y da 0 para «0», «00», «0.0» y «0.00», así que las cuatro formas se rechazan junto al campo
con el mensaje de precio inválido (FR-001); «0.01» da 1 y «00.50» da 50, que pasan. Con
`abort: true` en el formato, un precio mal escrito («4,500», «abc») da un solo error y no también el
del mínimo (que fallaría con `NaN`).

**Rationale**: separa las dos reglas como ya lo hacen los días de prueba (`regex` y luego `refine`
con el máximo) y deja intacto «el formato aceptado» que FR-004 pide no cambiar. `toCents` ya está
importado en `subscriptionForm.ts` y es la conversión exacta que usa el resto de la feature
(comparar al editar, ordenar el listado). El esquema común evita repetir las cuatro líneas en los
dos precios, igual que `clinicLimitSchema` con los cuatro límites.

**Alternatives considered**: excluir el 0 dentro de la expresión regular
(`^(?!0+(\.0{1,2})?$)\d{1,8}(\.\d{1,2})?$`): mezcla formato y rango en una línea difícil de leer, y
`PRICE_INPUT_PATTERN` dejaría de ser solo el formato que documenta. `Number(value) > 0`: funcionaría
para este umbral, pero el proyecto ya decidió no usar coma flotante con precios (`toCents`). Una
constante `MIN_PRICE_CENTS`: la spec deja fuera de alcance un mínimo distinto de 0.01 (YAGNI).

## D2 — Un solo texto nuevo, en `PRICE_RULE`, también para el rechazo de la API

**Decision**: `PRICE_RULE` (`src/shared/messages/es.ts`, línea 4) pasa a decir exactamente «Escribe
un importe de 0.01 a 99,999,999.99 solo con números y hasta dos decimales.». La constante ya la
comparten cuatro claves, y las cuatro cambian con ella:

| Clave | Cuándo se ve |
|---|---|
| `subscriptions.validation.priceInvalid` | el formulario rechaza el precio mensual (FR-001, FR-002) |
| `subscriptions.validation.annualPriceInvalid` | el formulario rechaza el precio anual (FR-001, FR-002) |
| `subscriptions.errors.fields.monthlyPrice` | la API rechaza `monthly_price` con 422 (FR-003) |
| `subscriptions.errors.fields.annualPrice` | la API rechaza `annual_price` con 422 (FR-003) |

**Rationale**: FR-002 fija un mensaje igual para los dos precios, y el texto del rechazo de la API
(FR-003, «con su propio texto») tiene que decir el mismo rango: si la API rechaza un precio, la
razón ya no puede ser «de 0 a…». Una sola constante mantiene los cuatro textos alineados, como hasta
ahora. Los textos de ayuda de los campos («Solo números y punto decimal, por ejemplo 4500 o
4500.50.») no mencionan el rango y no cambian.

**Alternatives considered**: un mensaje propio para el 0 («El precio debe ser mayor que 0»): la spec
pide un solo mensaje de precio inválido. Dejar el texto anterior en `errors.fields`: diría un rango
que ya no es cierto.

## D3 — El simulador de la API (MSW) no cambia

**Decision**: `src/test/handlers/subscriptionsCatalog/` (validación, modelo y catálogo sembrado) no
se toca. Sigue aceptando un precio de 0, como la API antes de su spec 016.

**Rationale**:

- El formulario nunca envía un 0: las pruebas lo comprueban contando las solicitudes al simulador
  (`catalog.requestsTo('POST' | 'PATCH', …)` en 0), que es lo que mide SC-002.
- El rechazo de la API (FR-003, escenario 6) se prueba con una respuesta 422 escrita a mano
  (`server.use`), el patrón que ya usan las pruebas para lo que el formulario impide de antemano
  («The form never sends what the API would refuse here»). El Backoffice nunca muestra el texto de
  la API, así que no depende de él.
- El mensaje exacto de la API para el rango nuevo aún no está fijado (su plan 016 se estaba
  escribiendo el 2026-11-28); copiarlo ahora sería adivinarlo.
- Los dos planes sembrados a $0.00 (Enterprise, id 4, y Legacy full, id 6) siguen siendo útiles: son
  el edge case «un plan que ya tiene precio de 0» (D4) y los empates por precio que ya fijan las
  pruebas del orden del listado (feature 020).

**Alternatives considered**: alinear ya el simulador con la spec 016 (rechazar ≤ 0 con un mensaje
previsto y cambiar `create.test.ts`, que crea un plan con `monthly_price: 0`): ninguna prueba del
formulario lo necesita y el texto sería una suposición. Puede alinearse cuando la spec 016 se
fusione, sin cambiar ninguna prueba del formulario.

## D4 — Un plan que ya vale 0 no necesita código propio

**Decision**: la edición precarga el precio tal como llega (`toFormValues`, «0.00») y el esquema lo
rechaza al guardar, aunque el operador solo haya cambiado otro dato: ve el error junto al precio y no
se envía nada hasta que escriba un precio mayor que 0. También cubre el caso de guardar sin cambios:
la validación corre antes de comparar, así que en ese plan el operador ve el error del precio y no el
aviso «No había cambios que guardar».

**Rationale**: es lo que pide el edge case de la spec («tiene que poner un precio mayor que 0 para
guardar cualquier cambio») y no añade ninguna rama. En Azure dev no hay planes de 0 (spec,
«Contexto»), y la migración de la API 016 se detiene si encuentra uno, así que el caso es transitorio.

**Alternatives considered**: validar el precio solo si cambió: exigiría un esquema que conozca el
valor inicial (más complejidad) y contradice la spec.

## D5 — Lo que no cambia: lectura, vista previa, ahorro y listados

**Decision**: no se tocan `READ_PRICE_PATTERN` ni `subscriptionSchema` (la lectura del DTO acepta
«0.00»), ni la vista previa, ni `computeAnnualSavings`, ni el listado, el detalle o el Comparativo.

**Rationale**: la frontera (constitución II) valida la forma del dato, no la regla de negocio, que
decide la API (constitución IV); si la lectura rechazara un plan de 0, todo el catálogo dejaría de
cargarse en un ambiente que aún lo tenga. La vista previa muestra lo que se escribe mientras se
escribe y el error aparece al guardar (edge case de la spec). Con un precio mensual de 0,
`computeAnnualSavings` ya devuelve `null` (sin ahorro), y con los dos precios mayores que 0 su regla
no cambia. Las pruebas que leen un plan de «0.00» (`subscription.test.ts`,
`SubscriptionDetailFields.test.tsx`, `READ_PRICE_PATTERN`) siguen siendo válidas.

**Alternatives considered**: rechazar «0.00» al leer: rompería la carga del catálogo y la spec dice
que listado, detalle y Comparativo no cambian.

## D6 — Pruebas primero, en las capas que ya existen

**Decision**: test-first (constitución VII: esquemas Zod), en este orden:

1. `subscriptionForm.test.ts`: los dos precios rechazan «0», «00», «0.0», «0.00» y « 0 » con su
   mensaje de inválido y aceptan «0.01», «00.50» y «99999999.99»; un precio mal escrito da un solo
   error; y el mensaje es exactamente el de FR-002, igual para los dos. Fallan antes del cambio.
2. `price.test.ts`: `toCents` de «00», «0.0» y «0.01» (el fundamento de D1).
3. `SubscriptionCreatePage.test.tsx`: escenarios 1 a 3 (0 en el mensual, 0.00 en el anual, 0.01 en
   los dos se crea) y FR-003 con un 422 escrito a mano.
4. `SubscriptionEditPage.test.tsx`: escenario 4 (cambiar 4500.00 a 0) y el edge case del plan que ya
   vale 0 (Enterprise).

El escenario 5 (vacío, negativo, comas, «$») ya lo cubren las pruebas de la 003 y la 012, que leen
el mensaje por su clave y por eso pasan a comprobar el texto nuevo sin cambiar. Sin E2E nuevo: el e2e
de suscripciones escribe precios mayores que 0 y no se ve afectado.

**Rationale**: la regla es lógica pura y sus casos caben en el esquema; las pruebas de pantalla
cubren lo que ve el operador (el error junto al campo, nada enviado) sin repetir cada forma del 0.

**Alternatives considered**: repetir las cuatro formas del 0 en las pruebas de pantalla: cada una
llena el formulario completo y no prueba nada que el esquema no pruebe ya.
