# Research: Revisión de cédulas por Soporte de Maily (029)

Decisiones técnicas del plan. Cada una: qué se decidió, por qué y qué se descartó. Las rutas y DTO de
mailySoft-clinicas salen de [contracts/](contracts/); aquí solo se citan.

## D1. Una feature nueva que no importa `auth`

- **Decisión**:
  - Feature `src/features/license-reviews/` con `api`, `schemas`, `policy`, `hooks`, `components`, `pages` e
    `index.ts`, con `forbidAuthImports('license-reviews')` en ESLint, como `health` (D1 de la 016).
  - En `auth`: `staff_reviews` entra en `SECTION_RESOURCES` y un `getLicenseReviewCapabilities(access)` en el módulo
    de políticas devuelve `{ canReview, canWithdraw, operatorUserId }`: `can(staff_reviews, write)`,
    `can(staff_reviews, delete)` y el `id` del usuario de la plataforma que opera (FR-002, FR-003). El tipo
    `LicenseReviewCapabilities` lo define la feature y `auth` lo importa con `import type`, como `HealthCapabilities`.
  - Las rutas viven en `src/app/router/license-reviews/`, bajo `RequirePermission` con `staff_reviews:read`.
  - La sección «Revisión de cédulas» (icono `badge-check` de lucide-react, ya instalado) va después de Suscripciones y
    antes de Salud de servicios.
- **Por qué**: es el patrón vigente; la feature no sabe de sesiones ni de roles, solo recibe sus capacidades. El
  recurso se llama como el permiso que ya existe en Usuarios (`staff_reviews`, módulo «Revisión de cédulas»).
- **Descartado**: meterla en `users` (otra API, otro permiso) o un recurso `license_reviews` (no existe en Usuarios).

## D2. El cliente de mailySoft-clinicas y su configuración

- **Decisión**:
  - `VITE_CLINICS_API_URL` sigue **opcional** (ya la valida `optionalApiBase` en `env.ts` desde la 001).
    `HttpClients` gana `clinics: HttpClient | null`, creado con el token de la sesión como `users` y `subscriptions`.
  - Sin la variable, la página dice que la revisión de cédulas no está disponible en ese ambiente y no consulta nada
    (FR-017). La entrada del menú se sigue mostrando a quien tiene el permiso.
  - En desarrollo, el proxy de Vite `/proxy/clinics` → `CLINICS_API_PROXY_TARGET` (por defecto
    `http://127.0.0.1:8003`, el de Clínicas en la tabla de puertos del equipo; hasta el 2-dic decía 8001, que ahí es
    maily-system-api), igual que `/proxy/users` y `/proxy/subscriptions`:
    evita depender del CORS de Clínicas en local. `.env.example` propone `VITE_CLINICS_API_URL=/proxy/clinics`.
  - El token solo va al origen de esa base: ya lo garantiza el cliente (`url.origin === base.origin`).
- **Por qué**:
  - Obligatoria rompería el arranque de cualquier ambiente que todavía no tenga Clínicas configurada.
  - Ocultar la sección haría que Soporte no supiera por qué no la ve; el aviso lo explica.
  - El audience de Auth0 del Backoffice y el de Clínicas coinciden en local (comprobado el 1-dic comparando los dos
    archivos sin imprimir valores), así que el mismo token sirve. En cada ambiente hay que confirmarlo (quickstart).
- **Descartado**: pasar por maily-system-api (pregunta 23): no toca la base de Clínicas ni su almacenamiento, y la
  respuesta provisional de Angel es llamar directo.

## D3. Respuestas binarias en el cliente único

- **Decisión**:
  - El cliente gana `getBinary(path, { query, signal, accept, timeoutMs })`, que devuelve `{ blob, contentType }`.
    Usa la misma obtención del token, el reintento único ante 401, el tiempo límite y la normalización de errores que
    `request`: en un 2xx lee `response.blob()`; en otro estado lee el texto y arma el `ApiError` de siempre (el
    cuerpo de error de Clínicas es JSON).
  - Envía `Accept: application/pdf` y valida con Zod que `Content-Type` empiece con el tipo esperado; si no,
    `ApiError.contract` (constitución II).
  - La feature comprueba además que los primeros 5 bytes sean `%PDF-` y crea un `Blob` nuevo con tipo
    `application/pdf` fijado por el Backoffice (FR-010; D4 explica por qué importa).
- **Por qué**: la constitución IV exige un único cliente que encapsule el token, el tiempo y los errores; los
  componentes no llaman a `fetch`. Hoy el cliente solo lee texto JSON.
- **Descartado**:
  - `fetch` directo en la feature: lo prohíbe la constitución.
  - Un `ReadableStream` o descarga por partes: el archivo pesa a lo más 5 MB y llega en una sola respuesta.
  - Confiar solo en el `Content-Type` del servidor: la comprobación de bytes cuesta una línea y es la defensa si el
    almacenamiento devolviera otro archivo.

## D4. Cómo se muestra la constancia

- **Decisión**:
  - Dentro de la revisión, junto a las cédulas, en un `<iframe>` cuya fuente es una dirección `blob:` creada con
    `URL.createObjectURL` sobre el `Blob` tipado como `application/pdf`. El navegador la abre con su visor de PDF.
  - La dirección se crea en un efecto cuando llega el archivo y se revoca en su limpieza (al cerrar la revisión o
    cambiar de persona). Es sincronizar con un sistema externo (el almacén de blobs del navegador), el uso que la
    constitución I permite para `useEffect`.
  - El `iframe` lleva `title` con el nombre de la persona (FR-019) y **no** lleva `sandbox`.
  - Sin botón propio de descarga (FR-009). El visor del navegador puede ofrecer el suyo; no se puede impedir y no se
    intenta.
- **Por qué**:
  - Soporte compara a ojo la constancia con las cédulas: verlas lado a lado es el trabajo (SC-001).
  - Descargar deja una copia con datos personales en el equipo de Soporte; verla en el navegador, no.
  - El visor del navegador (PDFium en Chrome y Edge, pdf.js en Firefox, PDFKit en Safari) corre aislado de la página,
    y es una defensa razonable ante un PDF malicioso (riesgo R5 de la 015) frente a abrirlo en un lector de
    escritorio.
  - El tipo lo fija el Backoffice y los bytes se comprueban (D3): un archivo que no es PDF nunca se carga en el
    `iframe`. Esto importa porque un documento `blob:` tiene el **mismo origen** que el Backoffice: si fuera HTML,
    correría con acceso a la sesión.
- **Riesgos sin verificar (se comprueban en la implementación, quickstart V9)**:
  - **CSP**: el despliegue debe agregar `blob:` a `frame-src`. Además, un documento `blob:` hereda la política de
    quien lo crea, incluido `object-src 'none'`; **no sé con certeza** si algún navegador bloquea su visor de PDF por
    eso. Si pasa, las salidas, en este orden: permitir `object-src blob:` solo si el visor lo necesita, abrir la
    constancia en una pestaña nueva, o descargarla.
  - **`sandbox`**: en Chrome un `iframe` con `sandbox` no muestra PDF (por eso no se usa); confirmarlo en V9.
- **Resultado de V9 (2-dic)**: un arnés local sirvió, con la CSP del README más `report-uri`, una página que crea el
  `iframe` como `CertificateViewer` (PDF de prueba, `Blob` tipado, sin `sandbox`, `referrerPolicy` no-referrer):
  - Chrome 158: la constancia se ve con la CSP del README y no hay reportes. Con `sandbox` no se ve (confirmado).
  - Safari 26.6: con `frame-ancestors 'none'` **no se ve**. El documento `blob:` hereda la política de quien lo crea y
    Safari le aplica `frame-ancestors` (llega un reporte `frame-ancestors`). Con `frame-ancestors 'self'` carga su visor
    (el documento es un `<embed>` de PDF) sin reportes.
  - `object-src 'none'` no estorba en ninguno de los dos. Un `<object>` en lugar del `iframe` da, en Safari,
    violaciones de `connect-src`: descartado.
  - **Decisión de Emanuel**: `frame-ancestors 'self'` en la CSP del despliegue (README, contracts/environment.md). Solo
    deja enmarcar desde el mismo origen, y quien controla ese origen ya tiene la sesión: contra el *clickjacking* desde
    otros sitios protege igual que `'none'`.
  - Firefox 157 (build de Playwright, con pdf.js), bajado a pedido de Emanuel: la constancia se ve con `'none'` y con `'self'`, sin reportes; con `sandbox`
    el visor abre vacío. Edge comparte motor con Chrome y no se probó aparte.
- **Descartado**:
  - pdf.js como dependencia: cientos de KB y control fino que no hace falta; la constitución pide dependencias
    mínimas. Se reconsidera solo si el visor del navegador falla en V9.
  - Pestaña nueva: pierde la vista lado a lado (queda como salida de emergencia).
  - `<object>` o `<embed>`: exigirían relajar `object-src`, que hoy es `'none'`.

## D5. La constancia en la caché

- **Decisión**: una consulta de TanStack Query (`licenseReviewKeys.certificate(userId, clinicId)`) habilitada solo con
  la revisión abierta, con `gcTime: 0`, `staleTime: Infinity`, `refetchOnWindowFocus: false` y los reintentos de
  siempre para GET (hasta 2, solo red o 5xx). Al cerrar la revisión se desmonta su observador y la caché la suelta;
  al cerrar sesión, el `clear()` de la 001 la borra.
- **Por qué**:
  - Constitución III: es estado de servidor, va en TanStack Query y no se copia a `useState`.
  - Cada lectura queda en la bitácora de Clínicas (FR-006 de la 015): con `staleTime: Infinity` y sin reenfoque, abrir
    una revisión es una lectura, aunque Soporte cambie de pestaña para buscar algo. Con los valores por defecto del
    Backoffice (`staleTime` de 30 s y reenfoque activo) cada vuelta a la pestaña sería otra lectura registrada.
  - `gcTime: 0` cumple FR-009 y SC-003: el archivo no sobrevive a la revisión.
- **Descartado**: `useMutation` para leerla (es una lectura, no un cambio) o guardarla en estado local (prohibido).

## D6. La bandeja

- **Decisión**:
  - `GET /professional-reviews/pending?page=&limit=` con `licenseReviewKeys.pending({ page, pageSize })`.
  - La URL usa `page` y `page_size`, como Usuarios; la capa `api` traduce `page_size` a `limit` (Clínicas acepta de
    1 a 100; el Backoffice ofrece 10, 25 y 50).
  - Data Grid con paginación de servidor (`paginationMode="server"`, `rowCount` = `total`), sin orden ni filtros (el
    orden lo fija el servicio) y con altura de fila automática porque cada persona trae varias cédulas.
  - «Actualizar» vuelve a consultar; sin actualización periódica (FR-005).
  - La antigüedad («hace 19 días») se calcula contra `dataUpdatedAt` de la consulta, no contra `Date.now()` en el
    render (constitución I), con `Intl.RelativeTimeFormat` en días.
- **Por qué**: es el patrón de listados del Backoffice (constitución IV y VI) y la ruta ya entrega la página hecha.
- **Descartado**: actualización periódica. La constitución la permite, pero la bandeja no es un tablero en vivo y
  cada consulta a Clínicas pregunta los planes a maily-system-api (R12 de la 015); «Actualizar» basta.

## D7. La revisión es un diálogo sobre la bandeja, no una ruta de detalle

- **Decisión**:
  - «Revisar» abre un diálogo amplio (pantalla completa por debajo de 900 px) con dos columnas: las cédulas a la
    izquierda y la constancia a la derecha.
  - El diálogo recibe la fila elegida de la bandeja como **contexto** de la revisión: qué persona, con qué clínica, su
    nombre, la fecha de su constancia y qué cédulas estaban pendientes al abrirla. Lo vigente (cédulas, institución,
    verificaciones y la constancia) se lee del servicio (D8, D5).
  - El diálogo guarda solo estado de interfaz: qué cédulas se revisaron en esta revisión y con qué resultado, para
    quitarles la marca «Pendiente» y mostrar «Rechazaste esta cédula: <motivo>». El motivo sale de lo que escribió
    Soporte (las `variables` de la mutación), no de la respuesta del servidor. Va en Complexity Tracking junto con la
    fila de contexto (analyze C3).
- **Por qué**:
  - El contrato no da una lectura de la persona con su nombre y la fecha de su constancia fuera de la bandeja: la
    lectura del perfil (D8) no trae nombre. Una ruta `/license-reviews/:userId` recargada no tendría con qué mostrar
    a quién se revisa.
  - Soporte trabaja la bandeja en orden: revisar, decidir, cerrar, siguiente. Un diálogo conserva la página.
- **Descartado**:
  - Ruta de detalle (motivo arriba). Si un historial (feature posterior) agrega una lectura por persona, se reconsidera.
  - Pedir el nombre a la API de usuarios: exige `users:read`, que Soporte puede no tener, y otra llamada por persona.
- **Constitución**: la bandeja no es un «recurso administrado» (no se crea, edita ni elimina nada), así que el patrón
  Listar-Mostrar-Crear-Modificar-Eliminar del principio VI no le aplica tal cual. La enmienda 1.9.0 (D14) lo dice
  expresamente, como la 1.8.0 hizo con la variante de Roles.

## D8. La lectura de la persona

- **Decisión**: `GET /professional-profiles/{user_id}?clinic_id=` (014, política
  `clinic_scoped(AnyOf("clinics:read", "staff_reviews:read"))`), con `licenseReviewKeys.profile(userId, clinicId)` y
  los valores por defecto. Se usan `degrees` y `specialties` (`CredentialRead` con `institution` y, desde la 015,
  `verification`). `photo_url` y `prescription_institutions` no se usan ni se modelan.
- **Por qué**: la bandeja solo trae las cédulas pendientes con nombre y número; Soporte necesita también la
  institución (la constancia la trae) y el estado de las demás. Es la única lectura del contrato que Soporte puede
  hacer y que la trae.
- **Consecuencias**:
  - `verification` es la que vale en esa clínica; si hubiera una de Maily y otra de la organización, Clínicas informa
    la más antigua (R6 de la 015). En plan Individual solo existe la de Maily, salvo que la organización haya sido
    Empresarial antes: en ese caso Soporte vería «Verificada por <organización>» y no podría retirar desde aquí una
    de Maily más reciente. Se acepta: es un caso raro y el historial posterior lo cubre.
  - Un rechazo de Maily no se ve en esta lectura: la cédula aparece «Sin verificar» (spec, FR-007).
  - El esquema exige `verification`: si Clínicas tiene la 014 sin la 015, la respuesta falla como desvío de contrato,
    con el error genérico, en vez de mostrar estados falsos.

## D9. Verificar, rechazar y retirar

- **Decisión**:
  - Tres `useMutation`: `PUT …/maily-review` con `status: "verified"`, `PUT` con `status: "rejected"` y `reason`, y
    `DELETE …/maily-review`, siempre con el `clinic_id` de la fila.
  - El cuerpo lleva el `license` y la institución **tal como se ven en pantalla** (los de D8), no los de la bandeja.
    La institución va como `institution_id` (catálogo) o `institution_name` (escrita a mano), o ninguna si la cédula
    no tiene. Es el cambio que Emanuel pidió a la 015 el 1-dic; la forma final la fija la 015 y solo cambia la capa
    `api` (ver [contracts/license-reviews-consumption.md](contracts/license-reviews-consumption.md)).
  - Sin reintentos (constitución IV); botones deshabilitados mientras tanto; al terminar, con éxito o error, se
    invalidan la bandeja (todas sus páginas) y la lectura de la persona.
  - Las acciones por estado de la cédula: «Sin verificar» y «Verificada por <organización>» ofrecen Verificar y
    Rechazar; «Verificada por Maily» ofrece Retirar verificación; «Sin cédula», nada. Ninguna en las cédulas de quien
    opera (FR-003).
- **Por qué**: `PUT` es idempotente y reemplaza la revisión del mismo alcance (contrato 015); invalidar en vez de
  actualizar a mano evita duplicar reglas del servicio (constitución IV).
- **Descartado**: verificar todas las cédulas de la persona con un botón. Serían varias llamadas sin transacción, con
  fallos parciales que explicar (constitución IV); y cada cédula se compara por separado.

## D10. Las cédulas propias

- **Decisión**: si `operatorUserId` (el `id` de `GET /authorization/me` de Usuarios) es igual al `user_id` de la fila,
  la revisión se abre de solo lectura y explica que nadie revisa sus propias cédulas.
- **Por qué**: el `user_id` de Clínicas es el `users.id` de Usuarios (R3 de la 015), el mismo UUID. El servicio
  responde 403 de todos modos; esto evita ofrecer una acción que va a fallar.

## D11. Errores y textos

- **Decisión**: `describeLicenseReviewError(error, action)` traduce cada `ApiError` a una clave de
  `messages.licenseReviews`, sin mostrar nunca `message` del servidor (constitución IV):

  | Respuesta | Texto y reacción |
  |---|---|
  | 409 `request_in_progress` | «La cédula o su institución cambiaron mientras la revisabas; vuelve a cargarla.» Se recarga la lectura de la persona |
  | 422 `business_rule` | «Ya no se puede revisar esta cédula: la persona quitó su constancia o la cédula ya no tiene número.» Se recargan la persona y la bandeja |
  | 422 `validation_error` | Al rechazar: «No se pudo guardar el motivo. Revísalo e inténtalo de nuevo.» bajo el campo del motivo, sin depender del `field` (Clínicas valida el motivo y la institución con un validador de todo el modelo: ese 422 llega con `field: "body"`, no `reason` (visto en su `error_handlers.py` el 1-dic)); al verificar o retirar: genérico |
  | 404 | «La persona ya no está activa en esa clínica o la cédula ya no existe. Actualiza la bandeja.» |
  | 403 | «No tienes permiso para revisar cédulas.» Sin cerrar sesión |
  | 503, otro 5xx, red, tiempo agotado, desvío de contrato | Genérico, con «Reintentar» en las lecturas |
  | 401 | El manejo de sesión de siempre |

- **Por qué**: varios casos comparten código (dos 422 de regla de negocio); un texto que cubre ambos es honesto y no
  depende del texto del servidor.

## D12. El formulario del rechazo

- **Decisión**: React Hook Form con `rejectReasonSchema` de Zod: texto recortado de 1 a 300 caracteres. Contador
  visible ligado al campo con `aria-describedby`; el aviso de que la persona lo verá y de no incluir datos personales
  va en el diálogo. Un 422 de validación al rechazar va al campo del motivo con un texto propio, sin depender del
  `field` (D11).
- **Por qué**: constitución III (formularios con RHF y Zod) y las reglas de `ReviewWrite` de la 015. El servicio sigue
  siendo la autoridad: la validación del navegador es de UX.

## D13. Accesibilidad

- **Decisión**:
  - El diálogo se rotula con el nombre de la persona y el foco va a su encabezado al abrir; al cerrar, MUI lo devuelve
    al botón «Revisar» de esa fila.
  - Cada cédula es un elemento de lista con su tipo, nombre, número, institución y estado en texto (y un icono
    decorativo); la marca «Pendiente» también es texto.
  - Los diálogos de confirmación usan `ConfirmDialog` (el foco empieza en «Cancelar»).
  - Los avisos de éxito y error van por `Notifications`.
  - axe en la bandeja (cargando, vacía, error, con datos, sin configurar) y en la revisión (cargando, con datos, error
    de constancia, solo lectura).
- **Límite**: jsdom no dibuja PDF; las pruebas comprueban el `iframe` (fuente `blob:`, `title`) y el visor real se
  revisa a mano en V9.

## D14. Enmienda MINOR de la constitución (1.8.0 → 1.9.0)

- **Decisión**: antes de `/speckit-tasks`, con `/speckit-constitution`, y la aprueba Emanuel (avisando a Angel)
  (Clarifications de la spec, FR-021). **Aprobada y aplicada el 2026-12-01** en esta rama, sin commit:
  - **Alcance del producto**: un punto «Incluye también la revisión de las cédulas profesionales que hace Soporte de
    Maily…» después del monitoreo de salud (no como «(6)» de lo que se administra: revisar no es Listar-Mostrar-Crear-
    Modificar-Eliminar), y en los ejemplos de desarrollo, que se sirve desde la API de clínicas por `/proxy/clinics`.
  - **Principio VI**: la cola de revisión de cédulas como patrón propio (listado de servidor, revisión en diálogo,
    acciones con confirmación, sin alta, edición ni eliminación), sin Complexity Tracking; y verificar, rechazar o
    retirar la revisión de una cédula entre las acciones de alto impacto que piden confirmación.
- **Por qué**: la 016 hizo lo mismo con la salud de servicios (1.6.0); la gobernanza pide enmienda para cambios
  permanentes. Ningún principio se redefine: MINOR.
- **Descartado**: registrar la bandeja como desvío en Complexity Tracking: es permanente, no puntual.

## D15. Tamaño de la ruta de entrada

- **Decisión**: la página y el diálogo son diferidos (`React.lazy`); el Data Grid ya está en un fragmento aparte. A la
  entrada solo llegan la sección, sus textos de navegación y la política (estimado: menos de 1 KB gzip). Una guarda
  nueva en `scripts/check-entry-size.mjs` falla si `/professional-reviews/` aparece en la entrada.
- **Riesgo**: la última medición publicada es de la 016 (306,6 KB de 320); las features 017 a 028 no la actualizaron.
  La primera tarea mide la línea base.

## D16. Dobles de red

- **Decisión**: simulador `src/test/handlers/licenseReviews/` del contrato 015 (más la lectura de la 014): bandeja con
  orden y páginas, lectura de la persona, constancia (unos bytes `%PDF-1.7` y una variante que no es PDF),
  revisiones con estado y los casos 403, 404, 409, 422 y 503. Toma los permisos del simulador de Usuarios, como el de
  suscripciones, y la base `http://localhost:8082/proxy/clinics`. Nada simula `fetch` ni el cliente (constitución VII).
- **Por qué**: Clínicas 015 no existe todavía (contrato aprobado el 1-dic); es como se construyeron la 003 y la 016.

## D17. Lo que no se registra ni se guarda

- **Decisión**: ni el `logger` ni los Error Boundaries reciben cuerpos de respuesta, nombres, cédulas, motivos ni el
  `user_id` (FR-018). Nada va al almacenamiento del navegador; la constancia vive solo mientras la revisión está
  abierta (D5) y su dirección `blob:` se revoca (D4).

## D18. Dependencias

- **Decisión**: ninguna nueva. MUI (`Dialog`, `List`, `Chip`), el Data Grid, React Hook Form, Zod, TanStack Query y
  lucide-react (`BadgeCheck`) ya están.
