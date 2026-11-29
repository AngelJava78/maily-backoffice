# Feature Specification: El precio de un plan debe ser mayor que 0

**Feature Branch**: `028-positive-plan-prices`

**Created**: 2026-11-28

**Status**: Draft

**Input**: User description: "No hay planes de $0. El precio de cualquier plan debe ser >$0." Lo confirmó la persona responsable el 2026-11-28 (ver «Clarifications»).

## Contexto

**El formulario de un plan hoy** (features 003 y 012). Al crear o editar una suscripción, el precio mensual y el precio anual aceptan un importe de 0 a 99,999,999.99, solo con números y hasta dos decimales; el mensaje de un precio inválido dice «Escribe un importe de 0 a 99,999,999.99 solo con números y hasta dos decimales.». La feature 003 declaró válido el precio mensual de 0 («precio a cotizar o plan histórico», mostrado como «$0.00/mes») y la 012 hizo lo mismo con el precio anual.

**Qué cambia en la API de suscripciones** (`maily-system-api`, spec `016-positive-plan-prices`): al crear o editar un plan rechaza con 422 un precio mensual o anual de 0 o menor, con el mismo error de campo que ya devuelve para un precio inválido, y la base de datos tampoco lo acepta. El Backoffice ya marca el campo que la API rechaza, con su propio texto. En Azure dev ningún plan tiene precio de 0 (7 planes, revisado el 2026-11-28).

**Qué cambia aquí.** El formulario deja de aceptar un precio de 0 y lo dice junto al campo, antes de enviar nada. Las piezas hermanas son la spec 016 del API de suscripciones y la spec `039-positive-plan-prices` del Frontend de clínicas (deja de manejar las cuentas «sin cobro»).

## Clarifications

### Session 2026-11-28

- Q: ¿Existen planes de 0.00? → A: No. El precio de cualquier plan debe ser mayor que 0.00.
- Q: ¿Aplica al precio mensual y al anual? → A: Sí, a los dos: los dos son obligatorios en cada plan.
- Q: ¿Hay un precio mínimo distinto? → A: No. El mínimo es 0.01 y el máximo sigue siendo 99,999,999.99.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - El operador no puede guardar un plan con precio de 0 (Priority: P1)

Al crear o editar una suscripción, si el operador escribe 0 en el precio mensual o en el anual, ve el error junto al campo y el formulario no se envía. El mensaje dice el rango aceptado, que ahora empieza en 0.01.

**Why this priority**: Es la regla que pidió la persona responsable. Sin ella, el operador escribiría un 0 que la API rechaza y vería un error genérico de formulario en lugar del motivo exacto.

**Independent Test**: En el alta y en la edición, escribir en cada precio «0», «0.00», «0.0», «00», «0.01» y «99999999.99», intentar guardar y comprobar cuáles muestran el error junto al campo y cuáles se envían.

**Acceptance Scenarios**:

1. **Given** el formulario de alta, **When** el operador escribe «0» en el precio mensual y guarda, **Then** ve junto al precio mensual «Escribe un importe de 0.01 a 99,999,999.99 solo con números y hasta dos decimales.» y no se envía nada.
2. **Given** el formulario de alta, **When** escribe «0.00» en el precio anual y guarda, **Then** ve el mismo mensaje junto al precio anual y no se envía nada.
3. **Given** el formulario de alta, **When** escribe «0.01» en los dos precios y completa el resto, **Then** la suscripción se crea.
4. **Given** el formulario de edición de una suscripción con precio mensual 499.00, **When** cambia el precio a «0» y guarda, **Then** ve el error junto al campo y no se envía nada.
5. **Given** un precio vacío, negativo, con comas o con «$», **When** guarda, **Then** se rechaza como hoy (obligatorio o inválido), y el mensaje de inválido es el del rango nuevo.
6. **Given** que la API rechaza un precio con 422 (por ejemplo, si el formulario aún no tenía esta regla), **When** el operador guarda, **Then** el campo queda marcado como hoy (features 003 y 012).

---

### Edge Cases

- **Un plan que ya tiene precio de 0** (posible solo en un ambiente distinto de Azure dev): al editarlo, el formulario lo precarga y marca el error al guardar, y el operador tiene que poner un precio mayor que 0 para guardar cualquier cambio.
- **Ceros a la izquierda o decimales en cero** («00», «0.0», «0.00»): son 0 y se rechazan. «00.50» sigue el formato de hoy.
- **La vista previa** muestra lo que el operador escribe mientras escribe, como hoy; el error aparece al guardar, como el resto de errores del formulario.
- **El ahorro anual**: con los dos precios mayores que 0, la regla de ahorro de la feature 012 no cambia.
- **Listado, detalle y Comparativo**: no tienen un caso propio para un precio de 0 y no cambian.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: El precio mensual y el precio anual DEBEN ser importes mayores que 0 y como máximo 99,999,999.99, escritos solo con dígitos y un punto decimal opcional con hasta dos decimales. Un precio que vale 0 en cualquiera de sus formas («0», «00», «0.0», «0.00») DEBE rechazarse junto al campo, sin enviar el formulario. Cambia el FR-006 de la feature 003 y el FR-012 de la feature 012.
- **FR-002**: El mensaje de un precio inválido DEBE decir el rango nuevo: «Escribe un importe de 0.01 a 99,999,999.99 solo con números y hasta dos decimales.», igual para el precio mensual y para el anual.
- **FR-003**: Si la API rechaza un precio con 422, el formulario DEBE marcar ese campo como hoy.
- **FR-004**: Todo lo demás del formulario NO DEBE cambiar: los mensajes de precio obligatorio, el formato aceptado, la vista previa, el ahorro anual y el envío solo de lo que cambió al editar.

### Key Entities

- **Suscripción** (features 003 y 012): su precio mensual y su precio anual son siempre mayores que 0.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: En el 100 % de las pruebas con un precio de 0 en cualquiera de sus formas, el formulario muestra el error junto al campo y no envía nada.
- **SC-002**: En las pruebas, ninguna solicitud de alta o edición llega a la API con un precio de 0.

## Assumptions

- La regla del formulario repite la de la API (spec 016 de `maily-system-api`), que es la que decide; el formulario solo avisa antes de enviar.
- El orden de despliegue no es delicado: si el formulario sale primero, solo es más estricto que la API; si la API sale primero, el formulario marca el campo con lo que la API rechace (FR-003).
- Los textos de la feature 003 («$0.00/mes» para un precio de 0) dejan de aplicar porque ya no puede haber planes de precio 0.
- **Fuera de alcance**: un precio mínimo distinto de 0.01; cambiar los precios de los planes existentes.
- **Dependencias**: `maily-system-api` `016-positive-plan-prices`.
