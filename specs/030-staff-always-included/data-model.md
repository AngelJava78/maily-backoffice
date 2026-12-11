# Data Model: Todo plan incluye Personal

Sin cambios en los DTO ni en los modelos. Cambia una regla del formulario:

| Concepto | Antes (021) | Desde 030 |
|---|---|---|
| Módulos obligatorios | `patients` | `patients` y `staff` |
| Selección efectiva (`resolveModuleSelection`) | selección ∩ catálogo + `patients` | selección ∩ catálogo + cada obligatoria del catálogo |
| Valor inicial del alta (`moduleKeys`) | `{patients}` | `{patients, staff}` |
