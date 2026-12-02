---

description: "Lista de tareas de la feature 029-license-reviews"
---

# Tasks: Revisión de cédulas por Soporte de Maily

**Input**: Design documents from `/specs/029-license-reviews/`

**Prerequisites**: plan.md (aprobado por Emanuel el 2026-12-01), spec.md, research.md (D1 a D18), data-model.md,
contracts/, quickstart.md y `.specify/memory/constitution.md` (v1.9.0, con la enmienda de esta feature aplicada en la
rama, sin commit)

**Tests**: Incluidas. La plantilla las marca como opcionales, pero la constitución (VII) exige pruebas automatizadas en
el mismo PR y pruebas primero en la lógica pura (políticas, mapeadores y esquemas Zod). Dentro de cada fase, las pruebas
se escriben ANTES de la implementación y DEBEN fallar al principio.

mailySoft-clinicas se simula a nivel de red con `src/test/handlers/licenseReviews/` (T014); los permisos salen del
simulador de usuarios (`createUsersDirectoryMock`). Nunca se simula `fetch` ni el cliente HTTP. Auth0 se simula con el
doble centralizado, y las pruebas de integración usan `renderApp`.

**Organization**: Tareas agrupadas por historia de usuario, en orden de prioridad: US1, US2 y US3 (P1) y US4 (P2). La
US2 necesita la bandeja de la US1 (se abre desde una fila), la US3 necesita la revisión de la US2 y la US4, las acciones
de la US3.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: se puede ejecutar en paralelo (archivos distintos y sin depender de tareas incompletas)
- **[Story]**: historia a la que pertenece la tarea (US1 a US4); solo en las fases de historias
- Cada descripción incluye las rutas exactas de los archivos

## Path Conventions

- **Proyecto único** en la raíz del repositorio: `src/`, `scripts/`, `e2e/`.
- **Idiomas**: código, nombres de archivo y mensajes de commit en inglés; documentación y textos de interfaz en español.
  Los textos viven solo en `src/shared/messages/es.ts`.
- **Importaciones**: alias `@/` → `src/`; `app → features → shared`; una feature solo importa a otra por su `index.ts`.
  - **`src/features/license-reviews` NO importa `@/features/auth`** (research D1; regla de ESLint de T002).
  - `src/features/auth` solo importa de `license-reviews` el tipo `LicenseReviewCapabilities` (`import type`).
- **ESLint**: sin `as` (salvo `as const`), sin `any`, sin `console.*`, sin `fetch` fuera de `src/shared/api/httpClient.ts`,
  componentes `.tsx` de 250 líneas como máximo y sin `Date.now()` en el render.
- **Claves y rutas**: las claves de TanStack Query salen de `licenseReviewKeys` (T019). Las rutas de Clínicas
  (`/api/v1/professional-reviews/pending`, `/api/v1/professional-profiles/…`) se aíslan en
  `src/features/license-reviews/api/licenseReviewsApi.ts`.
- **Cobertura**: los archivos nuevos de `api`, `policy`, `schemas`, `hooks` y `shared/api` cuentan para el umbral de 80 %.
- **Pruebas de integración** en `src/app/router/license-reviews/`: `beforeAll` con
  `configure({ asyncUtilTimeout: 10_000 })` e importación previa de `@/features/license-reviews`, `@/features/home` y
  `@/features/users` con tiempo límite de 90 s, como `src/app/router/subscriptions/capabilities.integration.test.tsx`;
  `describe(…, { timeout: 30_000 })`.
- **`URL.createObjectURL` y `revokeObjectURL`**: en este entorno de pruebas existen (los pone Node, comprobado el
  2026-12-01), y el `Blob` que devuelve `fetch` con MSW es el `Blob` global y se puede recortar y re-tipar. Las pruebas
  los espían con `vi.spyOn(URL, 'createObjectURL')` para afirmar que se crea y se revoca la misma dirección; no se
  agregan dobles a `src/test/setup.ts`.
- **Datos personales**: las semillas del simulador usan nombres y cédulas inventados (p. ej. «Ana López Ruiz»,
  `1234567`); ninguna prueba ni el `logger` imprime cuerpos de respuesta (FR-018).

## Prerrequisitos manuales (fuera de las tareas)

- **Avisar a Angel** (plan, «Lo que necesita aprobación» 4): la enmienda 1.9.0, la llamada directa a Clínicas
  (pregunta 23) con lo que pide en cada ambiente (`VITE_CLINICS_API_URL`, CORS, `frame-src blob:`) y el permiso
  `staff_reviews` de Azure.
- **Cambio al contrato 015**: que la sesión de Clínicas confirme si `ReviewWrite` acepta la institución y con qué forma.
  Se confirma en T013, antes del simulador, y T057 lo vuelve a comprobar antes del PR.
- **Para V9 a V13 del quickstart**: Clínicas 015 en `http://127.0.0.1:8003`, maily-system-api, una cuenta con el rol
  Support y doctoras de prueba de plan Individual con PDF de prueba (nunca constancias reales).

---

## Phase 1: Setup (Prerrequisitos y estructura)

**Purpose**: Medir la línea base del paquete antes de tocar nada (research D15) y preparar la feature, el proxy y la
configuración. Ninguna dependencia nueva (D18).

- [X] T001 Medir la línea base de la ruta de entrada con `npm run build && npm run size` sobre la rama sin cambios de
  código y anotarla en «Notas de implementación» al final de este archivo (la última publicada es 306,6 KB de 320, de la
  016)
- [X] T002 Crear `src/features/license-reviews/` con las carpetas `api`, `schemas`, `policy`, `hooks`, `components` y
  `pages`, y un `index.ts` vacío; agregar `forbidAuthImports('license-reviews', 'research D1 of 029')` en
  `eslint.config.js`, junto a la de `health`
- [X] T003 [P] Agregar el proxy `/proxy/clinics` en `vite.config.ts`: destino `env.CLINICS_API_PROXY_TARGET ??
  'http://127.0.0.1:8003'`, `changeOrigin: true` y `rewrite` que quita `/proxy/clinics`, como `/proxy/users`
  (research D2; contracts/environment.md)
- [X] T004 [P] En `.env.example`, reemplazar `# VITE_CLINICS_API_URL=` por `VITE_CLINICS_API_URL=/proxy/clinics` con un
  comentario de la feature 029, y agregar `# CLINICS_API_PROXY_TARGET=http://127.0.0.1:8003` en «Solo desarrollo»

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: El cliente de Clínicas con respuestas binarias, los permisos, los esquemas, la lógica pura, el simulador,
la capa `api`, los textos y la sección con su ruta. Ninguna historia empieza antes.

### Cliente HTTP (research D2, D3)

- [X] T005 Ampliar `src/shared/api/httpClient.test.ts` (debe fallar primero) con `getBinary(path, { query, signal,
  accept, timeoutMs })`, simulando con MSW: envía `Accept` con el tipo pedido y el `Authorization` solo al origen de la
  base; un 2xx devuelve `{ blob, contentType }`; un `Content-Type` que no empieza con el tipo pedido da
  `ApiError.contract`; un 4xx o 5xx con cuerpo `{code, message, errors}` da el `ApiError` de siempre (código, estado y
  errores por campo); un 401 renueva el token una vez y, si vuelve, `SessionExpiredError`; el tiempo límite da
  `ApiError.timeout()` y la cancelación, el motivo de quien canceló
- [X] T006 Implementar `getBinary` en `src/shared/api/httpClient.ts` reutilizando `acquireToken`, el reintento ante 401 y
  `toTransportError`: en un 2xx leer `response.blob()`; en otro estado, `response.text()` y `ApiError.fromResponse`;
  validar el `Content-Type` con Zod (`/^application\/pdf(;|$)/i` cuando `accept` es `application/pdf`); agregarlo a la
  interfaz `HttpClient`
- [X] T007 Ampliar `src/app/providers/HttpClientsProvider.test.tsx` (debe fallar primero): con `VITE_CLINICS_API_URL`
  hay un cliente `clinics` con el token de la sesión; sin ella, `clinics` es `null`
- [X] T008 Agregar `clinics: HttpClient | null` a `HttpClients` en `src/shared/api/httpClientsContext.tsx` y crearlo en
  `src/app/providers/HttpClientsProvider.tsx` desde `env.VITE_CLINICS_API_URL` (con `getAccessToken` y
  `onSessionExpired` compartidos); crear `src/test/handlers/licenseReviews/baseUrl.ts`
  (`CLINICS_API_BASE_URL = 'http://localhost:8082/proxy/clinics'`); agregar la opción `clinics` a
  `src/test/renderWithProviders.tsx` y, en `src/test/renderApp.tsx`, `VITE_CLINICS_API_URL: CLINICS_API_BASE_URL` por
  defecto (sobrescribible con `undefined`)

### Permisos y capacidades (research D1, D10)

- [X] T009 [P] Escribir `src/features/auth/policy/licenseReviewCapabilities.test.ts` y ampliar
  `src/features/auth/policy/permissions.test.ts` (deben fallar primero): `staff_reviews` está en `SECTION_RESOURCES`;
  `hasAnythingToSee` es verdadero con solo `staff_reviews:read`; `canReview` exige `staff_reviews:read` y `write`;
  `canWithdraw` exige `read` y `delete`; sin `read` todo es falso; `operatorUserId` es el `id` del usuario de la
  plataforma del acceso
- [X] T010 Implementar: `staff_reviews` en `SECTION_RESOURCES` de `src/features/auth/policy/permissions.ts`; el tipo
  `LicenseReviewCapabilities { canReview: boolean; canWithdraw: boolean; operatorUserId: string }` en
  `src/features/license-reviews/policy/capabilities.ts` (exportado por su `index.ts`); `getLicenseReviewCapabilities`
  en `src/features/auth/policy/licenseReviewCapabilities.ts`, exportada por `src/features/auth/index.ts`

### Esquemas (data-model §1 a §4 y §8)

- [X] T011 [P] Escribir las pruebas de esquemas (deben fallar primero) en `src/features/license-reviews/schemas/`:
  - `pendingReviews.test.ts`: la página válida pasa a dominio (`userId`, `fullName`, `clinicId`,
    `certificateUploadedAt`, `pending[]`, `total`, `page`, `pageSize`); `fullName` une las partes no vacías y es
    `null` sin ninguna; `kind` fuera de `['degree', 'specialty']`, un UUID inválido, `pending` vacío
    (`z.array(...).min(1)`) o un campo faltante invalidan la respuesta;
  - `reviewedProfile.test.ts`: carreras primero y después especialidades, cada grupo en su orden; `institution`
    `{ id: string | null; name; shortName }` o `null`; `verification` con `scope.kind` `maily` u `organization` y
    `verifiedAt`, o `null`; **`verification` ausente invalida la respuesta** (Clínicas sin la 015, research D8);
    `photo_url` y `prescription_institutions` no llegan al dominio;
  - `reviewRead.test.ts`: `status`, `reason`, `license`, `reviewed_at` y `scope.kind` = `maily`;
  - `rejectReason.test.ts`: `z.string().trim().min(1).max(300)`: vacío, solo espacios y 301 caracteres fallan; 300
    pasan; el valor sale recortado;
  - `licenseReviewsLocation.test.ts`: `page` entero ≥ 1 (1 por defecto) y `page_size` ∈ {10, 25, 50} (10 por defecto);
    un valor inválido cae al de defecto
- [X] T012 Implementar en `src/features/license-reviews/schemas/` los esquemas `pendingReviewsPageSchema`,
  `reviewedProfileSchema`, `reviewReadSchema`, `rejectReasonSchema` y `licenseReviewsLocationSchema`, con la
  conversión a camelCase en el `transform` y los tipos inferidos (`PendingPerson`, `PendingCredential`, `PendingPage`,
  `ReviewedProfile`, `ReviewCredential`)

### Forma de la revisión en la 015 (analyze U1)

- [X] T013 **Antes del simulador y de la capa `api`**: confirmar con la sesión de mailySoft-clinicas 015 (por Emanuel o
  en la carpeta de notas compartida) si `ReviewWrite` acepta la institución y con qué forma, y leer (sin modificar)
  `ReviewWrite` en `mailySoft-clinicas/src/dtos/professional_credential.py`. Si la forma es la de consumo §4, seguir;
  si es otra, actualizar primero consumo §4 y data-model §4; si la 015 no la adopta, **detenerse**: lo decide Emanuel y
  se anota en Clarifications de la spec (FR-011, FR-012 y SC-004 hablan de la institución) antes de escribir T014,
  T018 y T038. Anotar el resultado en «Notas de implementación»

### Simulador de mailySoft-clinicas (research D16)

- [X] T014 Completar `src/test/handlers/licenseReviews/` como `subscriptionsCatalog/` (su `baseUrl.ts` es de T008):
  `index.ts` con `createLicenseReviewsMock`, `model.ts` (personas, credenciales, constancias y
  revisiones con alcance), `seed.ts` (nombres y cédulas inventados), `authorize.ts` (permisos del simulador de
  usuarios: `staff_reviews:*` de roles de Sistema), y los manejadores:
  - `GET /api/v1/professional-reviews/pending` con orden por fecha de constancia y `user_id`, `page` y `limit` (1 a
    100; 422 fuera de rango) y la regla de pendiente del contrato 015;
  - `GET /api/v1/professional-profiles/{user_id}` con `clinic_id` (404 sin perfil activo);
  - `GET …/license-certificate` (bytes `%PDF-1.7` con `Content-Type: application/pdf`, y una variante que no es PDF);
  - `PUT` y `DELETE …/maily-review` con 403 (sin permiso o su propia cédula), 404, 409 `request_in_progress` (número o
    institución distintos de los actuales), 422 `business_rule` (sin constancia o sin cédula), 422 `validation_error`
    con `field: "body"` para el motivo y las dos instituciones (como el validador de modelo de Clínicas) y con su campo
    para lo demás, y 503 a pedido;
  - un registro de peticiones (`requestLog`) y `defer()` para retener respuestas, de `src/test/handlers/shared/`.
- [X] T015 [P] Escribir las pruebas del simulador en `src/test/handlers/licenseReviews/*.test.ts` (bandeja, persona,
  constancia y revisiones): que el doble cumple el contrato antes de usarlo en las pruebas de la feature

### Lógica pura (data-model §5)

- [X] T016 [P] Escribir en `src/features/license-reviews/policy/` (deben fallar primero):
  - `describeCredential.test.ts`, con la tabla de data-model §5 en orden: sin `license` → `noLicense`; Maily →
    `verifiedByMaily`; organización → `verifiedByOrganization`; resto → `unverified`; la marca «Pendiente» solo si está
    en `pendingIds`, no en `reviewedHere` y no es `noLicense` ni `verifiedByMaily`;
  - `availableActions.test.ts`: `noLicense` → ninguna; `unverified` y `verifiedByOrganization` → `verify` y `reject`
    con `canReview`; `verifiedByMaily` → `withdraw` con `canWithdraw`; su propio perfil → ninguna;
  - `formatPersonName.test.ts`, `formatCertificateAge.test.ts` («hace 19 días» con `Intl.RelativeTimeFormat('es')`
    contra un `now` dado) y `clampPage.test.ts` (la última página que existe; 1 con `total` 0)
- [X] T017 Implementar `describeCredential.ts`, `availableActions.ts`, `formatPersonName.ts`,
  `formatCertificateAge.ts` y `clampPage.ts` en `src/features/license-reviews/policy/`

### Capa `api` y claves (contracts/license-reviews-consumption.md)

- [X] T018 Escribir `src/features/license-reviews/api/licenseReviewsApi.test.ts` y `licenseReviewErrors.test.ts` (deben
  fallar primero), contra el simulador:
  - `getPendingReviews({ page, pageSize })` pide `page` y `limit`;
  - `getReviewedProfile(userId, clinicId)` manda `clinic_id`;
  - `getLicenseCertificate(userId, clinicId, signal)` usa `getBinary` con `accept: 'application/pdf'`, exige `%PDF-` en
    los 5 primeros bytes (si no, error `not_a_pdf`) y devuelve un `Blob` con tipo `application/pdf` creado por el
    Backoffice;
  - `verifyCredential` y `rejectCredential` mandan `status`, el `license` de la credencial mostrada, `reason`
    (`null` al verificar, recortado al rechazar) y la institución: del catálogo → `institution_id` = `institution.id`
    e `institution_name` = `null`; escrita a mano → `institution_id` = `null` e `institution_name` =
    `institution.name`; sin institución → los dos `null` (consumo §4; T057 lo ajusta a la forma final de la 015);
  - `withdrawMailyReview` hace `DELETE` y acepta 204;
  - `describeLicenseReviewError(error, action)` da la clave de cada fila de research D11 (409, 422 de negocio, 422 de
    validación al rechazar —al campo del motivo— y al verificar —genérico—, 404, 403, 503, red, tiempo, contrato) y nunca
    devuelve `error.message`
- [X] T019 Implementar `src/features/license-reviews/api/licenseReviewsApi.ts`, `licenseReviewErrors.ts` y
  `src/features/license-reviews/hooks/licenseReviewKeys.ts` (`all`, `pending({ page, pageSize })`,
  `profile(userId, clinicId)` y `certificate(userId, clinicId)`, data-model §7)

### Textos, icono, sección y ruta (contracts/app-routes.md)

- [X] T020 [P] Agregar `messages.licenseReviews` (títulos, columnas, estados de credencial, marca «Pendiente»,
  diálogos, avisos de éxito, errores de research D11, aviso sin configuración y solo lectura) y
  `messages.nav.sections.licenseReviews` = «Revisión de cédulas» en `src/shared/messages/es.ts`; ningún texto viene del
  servidor
- [X] T021 [P] Agregar `licenseReviews` → `BadgeCheck` en `src/shared/ui/iconRegistry.ts`
- [X] T022 Ampliar `src/app/navigation/sections.test.ts` (debe fallar primero) y agregar en
  `src/app/navigation/sections.ts` la sección `{ id: 'license-reviews', path: '/license-reviews', labelKey:
  'licenseReviews', resource: 'staff_reviews', icon: 'licenseReviews' }` después de Suscripciones y antes de Salud de
  servicios
- [X] T023 Crear `src/features/license-reviews/pages/LicenseReviewsPage.tsx` como esqueleto mínimo que compila (el
  `h1` «Revisión de cédulas» y el `Alert` de sección no disponible cuando `useHttpClients().clinics` es `null`),
  exportado por `src/features/license-reviews/index.ts`; registrar `/license-reviews` en `src/app/router/routes.tsx`
  como ruta diferida (`React.lazy`) bajo `RequirePermission` con `staff_reviews:read` y `RouteErrorBoundary`, en
  `src/app/router/license-reviews/LicenseReviewsRoute.tsx`, que solo pasa `getLicenseReviewCapabilities(access)` (como
  `HealthRoute.tsx`, la ruta pasa lo que la feature no puede leer sola; el cliente lo toman los hooks con
  `useHttpClients()`); agregar el título «Revisión de cédulas — MailySoft Backoffice» en
  `src/app/layouts/useRouteAccessibility.ts`. Así `typecheck` y `build` pasan desde la fase base (analyze I1, I2)

**Checkpoint**: cliente, permisos, esquemas, lógica, simulador, `api`, textos y ruta listos; empiezan las historias.

---

## Phase 3: User Story 1 - Ver la bandeja de cédulas pendientes (Priority: P1) 🎯 MVP

**Goal**: Soporte ve a quién revisar, en orden, con página en la URL (FR-001, FR-004 a FR-006, FR-017).

**Independent Test**: spec, US1 (30 personas simuladas, vacía, error, 503, sin permiso, sin configuración).

### Tests for User Story 1 ⚠️

- [X] T024 [P] [US1] Escribir `src/features/license-reviews/hooks/usePendingReviews.test.tsx` (debe fallar primero):
  lee `page` y `page_size` de la URL; cambiar el tamaño vuelve a la página 1; `placeholderData: keepPreviousData` al
  cambiar de página; con `page` fuera de rango lleva la URL a `clampPage` y vuelve a pedir
- [X] T025 [US1] Escribir `src/app/router/license-reviews/pendingReviews.integration.test.tsx` (debe fallar primero):
  - con `staff_reviews:read` la entrada «Revisión de cédulas» está en el menú, después de Suscripciones y antes de Salud
    de servicios; al elegirla, `h1` con el foco y el título de pestaña;
  - sin el permiso (aunque lo tenga en un rol de Clínica): sin entrada, `/license-reviews` lleva al Panel con el aviso
    habitual y el `requestLog` no tiene ninguna petición a Clínicas;
  - 30 personas: las 10 primeras en el orden del simulador con nombre, fecha y antigüedad de la constancia y sus
    cédulas pendientes («Carrera · Médico Cirujano · 1234567»; sin nombre, «Carrera sin nombre»); total; 25 y 50 por
    página y avanzar cambian la URL; recargar y Atrás conservan la página;
  - vacía: «No hay cédulas pendientes de revisión.»; 503, red y forma inesperada: error con «Reintentar», que vuelve a
    pedir;
  - «Actualizar» vuelve a pedir y se deshabilita mientras tanto;
  - `VITE_CLINICS_API_URL` sin definir: el aviso de sección no disponible y ninguna petición;
  - con la bandeja cargada y sin pulsar «Revisar», el `requestLog` no tiene ninguna petición a `license-certificate`
    ni a `/professional-profiles/{user_id}` (FR-008: cada lectura de la constancia queda en la bitácora; analyze G1);
  - axe sin violaciones en cargando, vacía, error, con datos y sin configurar

### Implementation for User Story 1

- [X] T026 [US1] Implementar `src/features/license-reviews/hooks/useLicenseReviewsLocation.ts` y `usePendingReviews.ts`
  (cliente de `useHttpClients().clinics`; consulta con `licenseReviewKeys.pending`, `keepPreviousData`, sin
  actualización periódica; sin cliente, la consulta no se habilita). Lo mismo vale para los hooks de la US2 a la US4
- [X] T027 [US1] Implementar `src/features/license-reviews/components/PendingReviewsGrid.tsx`: Data Grid con
  `paginationMode="server"`, `rowCount` = `total`, tamaños 10, 25 y 50, sin orden, filtros ni selección, altura
  automática, localización en español, columnas Persona, Constancia (con `formatCertificateAge` contra
  `dataUpdatedAt`), Cédulas pendientes y Acción («Revisar», nombre accesible «Revisar a <persona>»; abre la revisión en
  la US2)
- [X] T028 [US1] Completar `src/features/license-reviews/pages/LicenseReviewsPage.tsx` (el esqueleto de T023) con los
  estados de app-routes.md, la barra con total y «Actualizar» y `PendingReviewsGrid`. La página gana la prop
  `capabilities` en la US2 (T036), la primera que la usa; entonces `LicenseReviewsRoute.tsx` le pasa
  `getLicenseReviewCapabilities(useGrantedAccess())` (el lint no admite una prop sin usar)

**Checkpoint**: la bandeja funciona sola (V3 del quickstart).

---

## Phase 4: User Story 2 - Revisar a una persona con su constancia a la vista (Priority: P1)

**Goal**: La revisión muestra todas las cédulas con institución y estado junto a la constancia, sin conservarla al
cerrar (FR-007 a FR-010, FR-019, FR-020).

**Independent Test**: spec, US2.

### Tests for User Story 2 ⚠️

- [X] T029 [P] [US2] Escribir `src/features/license-reviews/hooks/useLicenseCertificate.test.tsx` (debe fallar
  primero): solo pide con `enabled`; perder y recuperar el foco de la ventana y esperar más de 30 s no vuelve a pedir
  (una petición por apertura, quickstart V8); al desmontar, la entrada `certificate` desaparece de la caché
  (`gcTime: 0`); la señal cancela la descarga
- [X] T030 [P] [US2] Escribir `src/features/license-reviews/hooks/useCertificateObjectUrl.test.tsx` (debe fallar
  primero): crea una dirección con `URL.createObjectURL` cuando llega el `Blob`, la revoca con `URL.revokeObjectURL` al
  cambiar de archivo y al desmontar (ver Path Conventions para definir esas funciones en jsdom)
- [X] T031 [P] [US2] Escribir `src/features/license-reviews/hooks/useReviewedProfile.test.tsx` (debe fallar primero):
  consulta con `licenseReviewKeys.profile(userId, clinicId)` y el `clinic_id` de la fila
- [X] T032 [US2] Escribir `src/app/router/license-reviews/reviewDialog.integration.test.tsx` (debe fallar primero):
  - «Revisar» abre el diálogo rotulado con el nombre, con el foco en su encabezado, y «Constancia subida el …»;
  - cada credencial (carreras primero) con tipo, nombre, «Principal», «Cédula …» o «Sin cédula», institución o «Sin
    institución» y su estado en texto («Sin verificar», «Verificada por Maily el …», «Verificada por <organización> el
    …»), y la marca «Pendiente» en las que trae la fila;
  - la constancia en un `iframe` con fuente `blob:` y `title` «Constancia de situación profesional de <persona>»; una
    respuesta que no es PDF muestra «No se pudo abrir la constancia.» sin `iframe` y las cédulas se siguen viendo;
  - un 404 de la constancia muestra «La persona ya no tiene constancia o dejó de estar activa en esa clínica.» con
    «Actualizar la bandeja»; un 503 o un fallo de red muestran el error del panel con «Reintentar», que pide la
    constancia una vez más (otra lectura registrada) y la muestra al responder (consumo §3; analyze G2);
  - mientras se lee la persona, la columna de cédulas muestra la carga (el nombre y la fecha de la fila ya se ven); un
    503, un fallo de red o una forma inesperada muestran `ErrorState` con «Reintentar», que vuelve a pedirla y, al
    responder, muestra las cédulas (constitución VI);
  - un 404 de la persona muestra que ya no se puede revisar y «Actualizar la bandeja» cierra y vuelve a pedir;
  - si quien opera es la persona: «Nadie revisa sus propias cédulas.» y ninguna acción;
  - cerrar (botón y Escape) devuelve el foco al «Revisar» de esa fila, revoca la dirección y quita la constancia de la
    caché; cerrar sesión borra bandeja, persona y constancia (FR-020);
  - axe sin violaciones con datos, cargando, error de constancia y solo lectura

### Implementation for User Story 2

- [X] T033 [US2] Implementar `src/features/license-reviews/hooks/useReviewedProfile.ts`, `useLicenseCertificate.ts`
  (`gcTime: 0`, `staleTime: Infinity`, `refetchOnWindowFocus: false`, `enabled` con la revisión abierta) y
  `useCertificateObjectUrl.ts` (el único `useEffect` nuevo: crea y revoca la dirección, research D4)
- [X] T034 [P] [US2] Implementar `src/features/license-reviews/components/CertificateViewer.tsx`: `iframe` sin
  `sandbox`, con `title` y `referrerPolicy="no-referrer"`, a toda la altura; estados cargando, error con «Reintentar» y
  «No se pudo abrir la constancia.»
- [X] T035 [P] [US2] Implementar `src/features/license-reviews/components/CredentialItem.tsx` y `CredentialList.tsx`
  (lista semántica; estado con icono decorativo y texto; marca «Pendiente»; espacio para las acciones de la US3)
- [X] T036 [US2] Implementar `src/features/license-reviews/components/LicenseReviewDialog.tsx`: recibe la fila de la
  bandeja como contexto (Complexity Tracking del plan) y el estado de interfaz `reviewedHere`; ancho `xl`, pantalla
  completa por debajo de 900 px; dos columnas; en la de cédulas, los estados de la lectura de la persona (carga,
  `ErrorState` con «Reintentar», 404 con «Actualizar la bandeja», app-routes.md); aviso de solo lectura con
  `operatorUserId === userId`; conectar
  «Revisar» de `PendingReviewsGrid.tsx` para abrirlo (no se precarga nada desde la bandeja, FR-008)

**Checkpoint**: la revisión funciona sola, sin acciones (V4 y V7 del quickstart).

---

## Phase 5: User Story 3 - Verificar o rechazar una cédula (Priority: P1)

**Goal**: Verificar con confirmación y rechazar con motivo, sobre la cédula y la institución que se ven (FR-011, FR-012,
FR-014, FR-015).

**Independent Test**: spec, US3.

### Tests for User Story 3 ⚠️

- [X] T037 [P] [US3] Escribir `src/features/license-reviews/hooks/useReviewActions.test.tsx` (debe fallar primero):
  `verify` y `reject` no se reintentan ante red ni 5xx; con éxito o error invalidan `['license-reviews', 'pending']` y
  `profile(userId, clinicId)`, nunca `certificate`; `isPending` mientras corren
- [X] T038 [US3] Escribir `src/app/router/license-reviews/reviewActions.integration.test.tsx` (debe fallar primero):
  - «Verificar» abre la confirmación con el texto de app-routes.md (persona, tipo, nombre, cédula y «vale en todas las
    clínicas de Maily»); al confirmar, el cuerpo registrado lleva el `license` y la institución mostrados; aviso de éxito
    y la cédula pasa a «Verificada por Maily»;
  - «Rechazar» abre el formulario rotulado «Rechazar la cédula <número> (<tipo> · <nombre>) de <persona>» (constitución
    VI: nombra el recurso), con el contador «0 / 300» y el aviso de que la persona lo verá; vacío, solo espacios y 301
    caracteres no se envían; al confirmar, `reason` va recortado; la cédula muestra «Rechazaste esta cédula: <motivo>» y
    pierde la marca «Pendiente»;
  - 409 **al verificar y al rechazar**, cada uno en su prueba (SC-004): «La cédula o su institución cambiaron mientras
    la revisabas; vuelve a cargarla.» y la revisión muestra el número nuevo; y el 409 por **institución** cambiada con
    el mismo número, que la 015 compara (confirmado en T013; analyze G3); 422 de
    negocio: su texto y se recargan persona y bandeja; 422 de validación al rechazar (con `field: "body"`, como
    Clínicas): el texto propio bajo el campo del motivo y el diálogo sigue abierto; 404: su texto; 403: «No tienes permiso para revisar cédulas.» y la sesión sigue abierta; 503: genérico;
  - un doble clic en confirmar manda una sola petición (`defer()`) y el diálogo no se cierra mientras corre;
  - con solo `staff_reviews:read` no hay «Verificar» ni «Rechazar»;
  - al revisar la última cédula pendiente y cerrar, la persona ya no está en la bandeja;
  - axe sin violaciones en los dos diálogos

### Implementation for User Story 3

- [X] T039 [US3] Implementar `verify` y `reject` en `src/features/license-reviews/hooks/useReviewActions.ts` (tres
  `useMutation` en total con la US4; sin reintentos; invalidaciones de data-model §7; tras un 409 o un 422 de negocio,
  recargar la persona)
- [X] T040 [P] [US3] Implementar `src/features/license-reviews/components/RejectDialog.tsx` con React Hook Form y
  `rejectReasonSchema`: título que nombra la cédula, su tipo y nombre y la persona (app-routes.md), contador ligado con
  `aria-describedby`, el 422 de validación al campo del motivo (sin depender del `field`) y botón de peligro
  deshabilitado mientras corre
- [X] T041 [US3] Conectar en `CredentialItem.tsx` y `LicenseReviewDialog.tsx` las acciones de `availableActions`:
  `ConfirmDialog` para verificar, `RejectDialog` para rechazar, avisos con `Notifications` y `reviewedHere` con el
  resultado de cada mutación: el resultado (`verified`, `rejected` o `withdrawn`) al terminar con éxito y el motivo
  tomado de lo que Soporte escribió (las `variables` de la mutación), nunca de la respuesta del servidor (Complexity
  Tracking del plan; analyze C3)

**Checkpoint**: Soporte verifica y rechaza (V5 y V6 del quickstart).

---

## Phase 6: User Story 4 - Retirar una verificación de Maily en la revisión abierta (Priority: P2)

**Goal**: Corregir una verificación de Maily mientras la revisión está abierta (FR-013, FR-016).

**Independent Test**: spec, US4.

### Tests for User Story 4 ⚠️

- [X] T042 [US4] Ampliar `useReviewActions.test.tsx` y `reviewActions.integration.test.tsx` (deben fallar primero):
  «Retirar verificación» solo en «Verificada por Maily» y con `staff_reviews:delete`; nunca en «Verificada por
  <organización>»; la confirmación nombra persona y cédula y advierte que queda sin verificar donde no la haya
  verificado una organización; `DELETE` con `clinic_id`; 204 → «Sin verificar» y aviso; 404, 403 y 503 como en la US3

### Implementation for User Story 4

- [X] T043 [US4] Implementar `withdraw` en `src/features/license-reviews/hooks/useReviewActions.ts` y su
  `ConfirmDialog` de peligro en `CredentialItem.tsx`

**Checkpoint**: las cuatro historias funcionan con dobles.

---

## Phase 7: Polish & Cross-Cutting Concerns

- [X] T044 [P] Agregar a `scripts/check-entry-size.mjs` la guarda de la 029: falla si `/professional-reviews/` aparece en
  la ruta de entrada o si deja de estar en algún fragmento diferido (como `HEALTH_MARKERS`)
- [X] T045 Correr `npm run build && npm run size` y anotar la medición en «Notas de implementación» (≤ 320 KB gzip;
  esperado: menos de 1 KB sobre la línea base de T001)
- [X] T046 [P] Actualizar `README.md`: «Qué hace hoy» (la sección Revisión de cédulas), la tabla de variables
  (`VITE_CLINICS_API_URL` ahora en uso y `CLINICS_API_PROXY_TARGET`), «Estructura» (`license-reviews/`) y «Despliegue»
  (`frame-src … blob:`, CORS de Clínicas con el origen del Backoffice, `fallback` de `/license-reviews` y la
  comprobación del audience), según contracts/environment.md
- [X] T047 [P] Actualizar `specs/001-auth-session-profile/contracts/environment.md` con las dos variables
- [X] T048 Revisar que ningún archivo nuevo use `console.*`, registre cuerpos, nombres, cédulas o motivos, ni guarde nada
  en `localStorage`/`sessionStorage` (FR-018, SC-003), y que ningún componente pase de 250 líneas
- [X] T049 Correr `npm run typecheck`, `npm run lint`, `npm run format:check` y `npm run test:coverage` (80 % en las capas
  de la feature y en `shared/api`) y dejar todo en verde
- [X] T050 Validar a mano V9 del quickstart: servir `dist/` con la CSP del README más `frame-src … blob:` y abrir la
  constancia en Chrome, Edge, Firefox y Safari; anotar el resultado. Si algún navegador la bloquea por `object-src
  'none'`, detenerse y decidir con Emanuel según research D4 antes de seguir. **2-dic**: Chrome 158 y Safari 26.6
  hechos con un arnés (research D4); Safari bloqueaba por `frame-ancestors 'none'` y Emanuel decidió `'self'`. Edge
  comparte motor con Chrome. Firefox 157 (build de Playwright, con pdf.js) también la muestra, con `'none'` y con `'self'`
- [X] T051 Quitar el «Sync Impact Report» del inicio de `.specify/memory/constitution.md` antes del commit (es temporal,
  como en las enmiendas anteriores)
- [X] T052 Repasar el Constitution Check de plan.md contra lo construido y anotar cualquier diferencia
- [ ] T053 Con Clínicas 015 en marcha: V1, V10, V11, V12 y V13 del quickstart, solo con personas y PDF de prueba.
  **Bloqueada el 2-dic**: la V34 está fusionada en mailySoft-DB (#22) pero Azure sigue en la V33 (sin
  `professional_verifications`), y la 015 sigue sin fusionar (clinicas#24): no hay contra qué probar. **2-dic (tarde)**:
  clinicas#24 fusionada y Azure en la V36. V1 hecha: el `AUTH0_AUDIENCE` del `.env` de Clínicas es igual al
  `VITE_AUTH0_AUDIENCE` del Backoffice (comparados sin imprimirlos). V11 a V13 siguen bloqueadas: en Azure ninguna
  persona tiene constancia (0 de 17 perfiles profesionales) y el `.env` local de Clínicas no tiene
  `STORAGE_ACCOUNT_URL` ni `STORAGE_ACCOUNT_KEY`, así que no se puede subir una. Subirla necesita además el «Mi
  perfil» del PR B de la 044 del frontend o el token de una doctora de prueba. V10 solo daría la bandeja vacía
- [X] T054 Anotar en «Notas de implementación» lo que quede para la feature posterior (historial de revisiones de Maily)
- [X] T055 Revisar que `contracts/clinics-015-license-verification-api.md` siga siendo igual al de Clínicas
  (`shasum -a 256` contra el sha de su cabecera); si cambió, comparar, ajustar esquemas, simulador y `api`, y copiar
  una foto nueva
- [X] T056 E2E (`e2e/license-reviews.spec.ts`): solo cuando exista un ambiente de pruebas con Clínicas 015 y una cuenta
  con `staff_reviews:*`; mientras no exista, se omite como las demás pruebas E2E sin variables. **2-dic**: escrita
  (V10, y V11 con V12 verificando y retirando la misma cédula, sin rechazar); hoy se omite sin las cuentas `A1`
- [X] T057 **Antes del PR**: volver a leer (sin modificar) `ReviewWrite` en
  `mailySoft-clinicas/src/dtos/professional_credential.py` y confirmar que sigue como se acordó en T013. Si cambió,
  ajustar `licenseReviewsApi.ts`, el simulador, sus pruebas y consumo §4 antes de abrir el PR (con `extra="forbid"`, un
  campo de más o de menos da 422 a toda revisión). **2-dic**: sin cambios contra `148f4a0`, la cabeza de clinicas#24
  (el contrato conserva el sha 91b5f5647656)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: sin dependencias; T001 primero, antes de cambiar código.
- **Foundational (Phase 2)**: depende de Setup y bloquea todas las historias. Dentro: T005 → T006; T007 → T008 (necesita
  T006 solo para tipos); T009 → T010; T011 → T012; **T013 antes de T014 y T018**; T014 → T015; T016 → T017; T018
  necesita T012, T013, T014 y T006 → T019;
  T022 y T023 necesitan T010 y T020.
- **US1 (Phase 3)**: después de la Foundational.
- **US2 (Phase 4)**: necesita la bandeja (T027) para abrirse desde una fila.
- **US3 (Phase 5)**: necesita la revisión (T035, T036).
- **US4 (Phase 6)**: necesita `useReviewActions.ts` y las acciones de la US3.
- **Polish (Phase 7)**: al final; T057 antes del PR y T053 cuando Clínicas 015 esté en marcha.

### Within Each User Story

- Las pruebas se escriben primero y DEBEN fallar.
- Hooks antes que componentes; componentes antes de conectarlos en la página o el diálogo.

### Parallel Opportunities

- Setup: T003 y T004.
- Foundational: T009, T011, T016, T020 y T021 en paralelo; T013 en paralelo con todo lo anterior (es una consulta, no
  código); T005 y T007 en paralelo.
- US2: T029, T030 y T031 en paralelo; después T034 y T035 en paralelo.
- US3: T037 en paralelo con T038; T040 en paralelo con T039.
- Polish: T044, T046 y T047.

---

## Parallel Example: Foundational

```bash
Task: "Pruebas de capacidades en src/features/auth/policy/licenseReviewCapabilities.test.ts"   # T009
Task: "Pruebas de esquemas en src/features/license-reviews/schemas/*.test.ts"                   # T011
Task: "Pruebas de lógica pura en src/features/license-reviews/policy/*.test.ts"                 # T016
Task: "Textos en src/shared/messages/es.ts"                                                     # T020
```

## Parallel Example: User Story 2

```bash
Task: "useLicenseCertificate.test.tsx"     # T029
Task: "useCertificateObjectUrl.test.tsx"   # T030
Task: "useReviewedProfile.test.tsx"        # T031
```

---

## Implementation Strategy

### MVP

1. Phase 1 y Phase 2.
2. US1 (la bandeja) y US2 (la revisión con la constancia): Soporte ya ve a quién revisar y compara.
3. US3: verificar y rechazar. **Aquí la feature da su valor** (SC-001 de la 015); se valida con V3 a V8.
4. US4: retirar.
5. Polish, con T050 (visor y CSP) y T057 (forma final de la 015) antes del PR.

### Orden de despliegue

Clínicas 015 desplegada (después del V31) → Backoffice con la 029 y `VITE_CLINICS_API_URL`, CORS y CSP en el ambiente.
Desplegar el Backoffice antes solo deja la sección con errores de contrato.

---

## Notas de implementación

- (T001) Línea base de la ruta de entrada, 2026-12-01, rama 029 sin cambios de código (sobre origin/main 0c22e7e):
  **312,4 KB gzip de 320** (margen de 7,6 KB). Las features 017 a 028 subieron 5,8 KB desde los 306,6 de la 016.
  Medido con Node 26.0.0 (el `.nvmrc` pide 24): la compilación pasa igual.
- Fase base sin T013 a T015, T018 y T019 (2026-12-01): ruta de entrada en **314,0 KB** (+1,6 KB sobre la línea base;
  el estimado de D15 era menos de 1 KB: casi todo son los textos de `messages.licenseReviews`, que viven en la
  entrada como los de las demás features). Suite completa: 430 archivos y 5 193 pruebas en verde; cobertura total
  98,84 % de líneas y los archivos nuevos de la feature al 100 %. `formatPersonName` (de T016 y T017) se adelantó
  porque el esquema de la bandeja la usa. `Intl.RelativeTimeFormat('es')` dice «anteayer» a los 2 días.
- Fase base completa (T001 a T023), 2026-12-01: suite de 434 archivos y 5 249 pruebas en verde, cobertura total 98,65 %
  con los archivos nuevos de la feature al 100 %, entrada en 314,1 KB de 320. El simulador (`src/test/handlers/licenseReviews/`)
  sigue el código de la 015 en el checkout de Clínicas: errores de campo cruzado en `body`, institución escrita sin
  mayúsculas y `ReviewWrite` con `extra="forbid"`. Cliente de pruebas en `src/test/clinicsClient.ts`.
- US1 (2026-12-01): los hooks se probaron en dos archivos (`useLicenseReviewsLocation.test.tsx` y
  `usePendingReviews.test.tsx`); la corrección de una página que ya no existe vive en `components/PendingReviews.tsx`,
  como en Usuarios, y la prueba la integración. Se agregaron `credentialLabel`, `formatCertificateDate` y
  `describeInboxError` (403 frente a cualquier otro fallo), con prueba. La bandeja no se vuelve a pedir al recuperar
  el foco de la ventana (FR-005): cada lectura hace que Clínicas pregunte los planes a maily-system-api.
- US2 (2026-12-01): la prueba de integración no repite «cerrar sesión borra bandeja, persona y constancia»: el
  `clear()` de toda la caché al cerrar sesión ya lo prueba la 001 y `renderApp` no expone la caché; la salida de la
  constancia de la caché al cerrar la revisión se prueba en `useLicenseCertificate.test.tsx`. Se agregaron
  `describeProfileError`, `describeCertificateError` (un `Content-Type` ajeno también es «no es PDF»),
  `ReviewedCredentials.tsx` (la columna de cédulas con sus estados) y `useRefreshInbox`. La dirección `blob:` se
  fija en un efecto con la excepción de lint `set-state-in-effect` justificada (sistema externo, StrictMode).
- US3 (2026-12-01): una sola mutación (`useReviewActions`) con la acción en sus variables, en vez de tres: solo corre
  una decisión a la vez y la invalidación queda en un lugar; la US4 agrega `withdraw` a la misma unión. Un fallo de red
  o un 5xx deja abierto el diálogo (con el motivo escrito) para volver a intentar; los demás rechazos lo cierran y se
  avisan. Las acciones de cada cédula viven en `components/CredentialActions.tsx`. `RejectDialog` usa `useWatch` para
  el contador: el compilador de React no acepta `watch()`.
- (T044, T045) Guarda de la 029 en `scripts/check-entry-size.mjs` (`/api/v1/professional-reviews/pending` fuera de la
  entrada y dentro de un fragmento diferido; comprobado que falla con un marcador inexistente). Medición final:
  **314,0 KB gzip de 320**, 1,6 KB sobre la línea base de T001 (el estimado de D15 era menos de 1 KB: son los textos).
- (T055, 2026-12-01) El contrato 015 de Clínicas sigue igual a la foto (sha256 91b5f5647656…) y ya tiene commit en su
  rama (`fc12843`). Revisado también lo de T057 en esa fecha: `ReviewWrite` sin cambios (status, license,
  institution_id, institution_name, reason; `extra="forbid"`). T057 se repite justo antes del PR.
- (T054) Para la feature posterior del historial de revisiones de Maily (Clínicas y Backoffice, antes de producción):
  - **Clínicas**: una lectura de las personas con revisiones de Maily, con su estado (`verified` o `rejected`), el
    motivo y la fecha por credencial, paginada; como la bandeja, sin clínica, así que la excepción del principio III
    de Clínicas (R16 de la 015, constitución 1.11.0) tendría que ampliarse. Hoy la lectura de la persona solo trae la
    verificación que vale en la clínica y nunca un rechazo de Maily.
  - **Backoffice**: una pestaña «Revisadas» que reutilice `PendingReviewsGrid` y `LicenseReviewDialog`; con los
    rechazos en la lectura, `reviewedHere` podría salir del servicio en vez de ser estado del diálogo, y «Retirar»
    podría ofrecerse también sobre un rechazo.
  - Pendiente aparte (N8 de la bitácora): resolver una cédula duplicada necesita buscar a una persona fuera de la
    bandeja, que ninguna ruta de Clínicas permite hoy a Soporte.
- (T013) Forma de la institución, confirmada el 2026-12-01: la sesión de la 015 la adoptó tal como la propone consumo
  §4 (respuesta en la nota compartida `b4-backoffice-029-cambio-contrato-015.md`) y su `ReviewWrite` ya tiene
  `institution_id: UUID | None` e `institution_name` (opcionales, `null` por omisión; juntos, 422). El 409 cubre número
  o institución (la escrita, sin importar mayúsculas). Foto del contrato renovada (sha256 91b5f5647656…). El texto propio
  del 409 pasó a «La cédula o su institución cambiaron mientras la revisabas; vuelve a cargarla.» (cierra el bajo A1).
- (T014) Al escribir el simulador apareció que Clínicas responde las reglas del motivo y de las dos instituciones con
  `field: "body"` (validador de todo el modelo), no `field: "reason"`. El Backoffice ya no depende del `field`: un 422 de
  validación al rechazar va al campo del motivo con un texto propio. Corregidos consumo §4, research D11 y D12, el plan,
  T014, T018, T038 y T040.
- `speckit-analyze` (2026-12-01): corregidos C1 (el rechazo nombra la cédula), C2 (estados de la lectura de la
  persona), U1 (T013), I1 e I2 (esqueleto de la página y clientes por `useHttpClients()`), C3 (Complexity Tracking de
  `reviewedHere`) y G1 a G3 (pruebas). Quedan abiertos los bajos, a criterio de quien implemente: G4 (combinación
  `read` + `delete` sin `write`, ya cubierto en T042), G5 («Sin nombre registrado» en T025), G6 (sin botón propio de descarga en
  T032), G7 (prueba que espíe el `logger`), G8 (recorrido solo con teclado), F1 (marca [P] de T015), T1 (estructura del
  plan sin `useLicenseReviewsLocation.ts` ni `policy/capabilities.ts`) y A1 (cerrado con T013).
- (2-dic) Puerto de Clínicas en desarrollo: el valor por defecto de `CLINICS_API_PROXY_TARGET` decía 8001 y que era «el
  puerto de `levantar.sh clinics`», pero ese script levanta Clínicas en el 8003 (tabla de puertos del equipo) y el 8001
  es maily-system-api: el proxy le habría pegado al servicio equivocado. Pasó a 8003 en `vite.config.ts`,
  `.env.example`, el README, los dos `environment.md`, research D2, el quickstart y T003, T004.
- (2-dic, T050) La CSP del despliegue cambia `frame-ancestors 'none'` por `'self'`: Safari aplica `frame-ancestors` al
  documento `blob:` del visor (research D4). Es un cambio para quien despliega (Angel), igual que `frame-src blob:`.
