# Rutas y pantallas: Revisión de cédulas (029)

Lo que el Backoffice ofrece a quien opera. Textos exactos en `messages.licenseReviews` ([data-model.md](../data-model.md)
§6); aquí van los que fijan el comportamiento.

## Sección y ruta

| Elemento | Valor |
|---|---|
| Entrada del menú | «Revisión de cédulas», icono `badge-check`, después de «Suscripciones» y antes de «Salud de servicios» |
| Visible para | Quien tiene `staff_reviews:read` en un rol de tipo Sistema (`can()`); nadie más |
| Ruta | `/license-reviews`, diferida (`React.lazy`), bajo `ProtectedRoute` y `RequirePermission` (`staff_reviews:read`) |
| Sin permiso | Al Panel con el aviso habitual de sección no disponible; sin consultar Clínicas |
| Título de pestaña | «Revisión de cédulas — MailySoft Backoffice» |
| Encabezado | `h1` «Revisión de cédulas», con el foco al llegar |
| Parámetros | `?page=` (entero ≥ 1, por defecto 1) y `?page_size=` (10, 25 o 50; por defecto 10), validados con Zod; un valor inválido se reemplaza por el de defecto sin error |
| Fallback de la SPA | El servidor debe devolver `index.html` también en `/license-reviews` |

## Bandeja

| Estado | Lo que se ve |
|---|---|
| Sin `VITE_CLINICS_API_URL` | `Alert` informativo: «La revisión de cédulas no está disponible en este ambiente: falta configurar la API de clínicas.» Ninguna consulta |
| Cargando | El esqueleto del Data Grid |
| Vacía | «No hay cédulas pendientes de revisión.» |
| Error | `ErrorState` con «Reintentar» |
| Con datos | Data Grid de servidor: **Persona** (nombre completo), **Constancia** (fecha y «hace N días»), **Cédulas pendientes** (lista: «Carrera · Médico Cirujano · 1234567»; una sin nombre dice «Carrera sin nombre»), **Acción** («Revisar», con nombre accesible «Revisar a <persona>») |
| Barra | Total («12 personas pendientes») y «Actualizar» (deshabilitado mientras consulta) |

Sin orden, filtros ni selección de filas. Tamaños de página: 10, 25 y 50, en español (localización del Data Grid).

## Revisión (diálogo)

- Se abre con «Revisar». Ancho máximo `xl`; pantalla completa por debajo de 900 px. Rotulado por un `h2` con el nombre
  de la persona; el foco va ahí al abrir. Al cerrar («Cerrar» o Escape), vuelve al botón «Revisar» de esa fila.
- Bajo el nombre: «Constancia subida el 12 nov 2026».
- **Columna de cédulas** (lista): por credencial, primero carreras y después especialidades:
  - tipo y nombre («Carrera · Médico Cirujano»; «Principal» si `is_primary`);
  - «Cédula 1234567» o «Sin cédula»;
  - institución («UNAM» o el nombre escrito a mano) o «Sin institución»;
  - estado en texto con icono decorativo: «Sin verificar», «Verificada por Maily el 1 dic 2026», «Verificada por
    <organización> el …», «Sin cédula»;
  - marca «Pendiente» si la fila de la bandeja la traía pendiente y no se revisó en esta revisión;
  - tras rechazarla en esta revisión: «Rechazaste esta cédula: <motivo>».
  - acciones (D9 de research): «Verificar» y «Rechazar» (`staff_reviews:write`), «Retirar verificación»
    (`staff_reviews:delete`), con nombres accesibles que incluyen el número de cédula.
- **Columna de la constancia**: `iframe` con `title` «Constancia de situación profesional de <persona>», a toda la
  altura disponible. Estados: cargando, error con «Reintentar», «No se pudo abrir la constancia.» si no es PDF.
- **Solo lectura** si quien opera es la persona: aviso «Nadie revisa sus propias cédulas.» y ninguna acción.
- **Columna de cédulas mientras se lee la persona**: un indicador de carga en esa columna (el nombre y la fecha, que
  vienen de la fila, se ven desde el inicio); si la lectura falla por red, tiempo o un 5xx, `ErrorState` con
  «Reintentar», que vuelve a pedirla. La constancia tiene sus propios estados y no espera a esta lectura.
- **Persona que ya no se puede revisar** (404 de la lectura): aviso y «Actualizar la bandeja», que cierra el diálogo y
  vuelve a consultar.

## Diálogos de acción

| Acción | Diálogo | Botón de confirmar |
|---|---|---|
| Verificar | `ConfirmDialog`: «¿Verificar la cédula 1234567 (Carrera · Médico Cirujano) de Ana López Ruiz? La verificación de Maily vale en todas las clínicas de Maily.» | «Verificar» |
| Rechazar | Formulario con el título «Rechazar la cédula 1234567 (Carrera · Médico Cirujano) de Ana López Ruiz»: motivo (multilínea, obligatorio, 300 caracteres, contador «0 / 300»), con «Ana López Ruiz verá este motivo en Mi perfil. No incluyas datos personales.» | «Rechazar» (tono de peligro) |
| Retirar | `ConfirmDialog` de peligro: «¿Retirar la verificación de Maily de la cédula 1234567 de Ana López Ruiz? Quedará sin verificar donde no la haya verificado una organización.» | «Retirar verificación» |

Mientras la acción corre, el diálogo no se puede cerrar y sus botones están deshabilitados. Éxito y error se avisan
con `Notifications`; el error de campo del motivo va bajo el campo.
