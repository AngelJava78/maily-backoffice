# Implementation Plan: Revisión de cédulas por Soporte de Maily

**Branch**: `029-license-reviews` | **Date**: 2026-12-01 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/029-license-reviews/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command; its definition describes the execution workflow.

## Summary

El Backoffice gana la sección «Revisión de cédulas» (`/license-reviews`), la bandeja de Soporte de Maily para verificar
las cédulas de los doctores de plan Individual (D15 de mailySoft-clinicas). Es la **primera feature que llama a
mailySoft-clinicas**: directo, con el token de la sesión (pregunta 23, respuesta provisional). La bandeja lista a las
personas con constancia y cédulas sin revisar por Maily (`GET /professional-reviews/pending`); «Revisar» abre un
diálogo con sus cédulas (institución y estado, de la lectura de la 014) junto a su constancia (PDF que entrega
Clínicas, mostrado en el visor del navegador y descartado al cerrar), y desde ahí Soporte verifica, rechaza con motivo
o retira una verificación de Maily (`PUT`/`DELETE …/maily-review`), con los permisos `staff_reviews:read`, `write` y
`delete`. El contrato es el de Clínicas 015, aprobado el 1-dic y sin implementar: se construye contra dobles de red.

Enfoque técnico, con el detalle y las alternativas en [research.md](research.md):

1. **Estructura**: feature `license-reviews` que no importa `auth`; `staff_reviews` entra en `SECTION_RESOURCES` con
   `getLicenseReviewCapabilities` en el módulo de políticas; rutas en `app/router/license-reviews` (D1).
2. **Cliente**: `HttpClients.clinics` desde `VITE_CLINICS_API_URL` (opcional; sin ella la sección lo explica), proxy
   `/proxy/clinics` en desarrollo (D2), y `getBinary` en el cliente único para el PDF, con validación de tipo y de los
   bytes `%PDF-` (D3).
3. **La constancia**: `iframe` con dirección `blob:` tipada por el Backoffice, revocada al cerrar; consulta con
   `gcTime: 0`, sin reenfoque, una lectura auditada por apertura; sin botón de descarga (D4, D5). CSP:
   `frame-src blob:` y `frame-ancestors 'self'` (V9, 2-dic: Safari aplica `frame-ancestors` al documento `blob:`).
4. **Bandeja y revisión**: Data Grid de servidor con página en la URL (D6); la revisión es un diálogo sobre la bandeja
   porque el contrato no da una lectura de la persona con su nombre (D7, D8).
5. **Acciones**: tres mutaciones sin reintentos que envían la cédula y la institución que se ven; invalidan bandeja y
   persona; errores traducidos a textos propios; nada sobre las cédulas propias (D9 a D12).
6. **Constitución**: enmienda MINOR 1.9.0 (alcance y variante de cola de trabajo del principio VI), que aprueba
   Emanuel avisando a Angel, antes de `/speckit-tasks` (D14).
7. **Calidad**: simulador MSW del contrato 015, prueba primero en lo puro, axe, guarda de tamaño; sin dependencias
   nuevas (D15 a D18).

## Technical Context

**Language/Version**: TypeScript 6.0.3 (`strict`, `noUncheckedIndexedAccess`), React 19.3.1, Node.js 24 LTS. Sin
cambios.

**Primary Dependencies**: las instaladas, sin cambios: Vite 8.3.5, react-router 8.5.1, @tanstack/react-query 5.105.0,
@auth0/auth0-react 2.29.0, @mui/material 9.5.0, @mui/x-data-grid 9.16.0, react-hook-form 7.91.0 con
@hookform/resolvers 6.0.0, zod 4.6.7 y lucide-react 1.64.0 (`BadgeCheck`, comprobado en el paquete). **Ninguna
nueva** (D18).

**Storage**: N/A. Bandeja y persona en la caché de TanStack Query durante la sesión; la constancia solo mientras la
revisión está abierta (`gcTime: 0`) y su dirección `blob:` se revoca. Nada en el almacenamiento del navegador.

**Testing**: Vitest 5.0.5 (jsdom, `TZ=UTC`), Testing Library, user-event, MSW 3.0.3, vitest-axe y Playwright 1.64.1.
Simulador nuevo `src/test/handlers/licenseReviews/` del contrato 015 y de la lectura de la 014, con los permisos del
simulador de Usuarios (D16). Cobertura de 80 % en `api`, `schemas`, `policy` y `hooks` de la feature y en lo nuevo de
`shared/api`. El visor de PDF real no se prueba en jsdom: V9 a mano. E2E solo cuando Clínicas 015 esté desplegada en un
ambiente de pruebas.

**Target Platform**: SPA estática; Chrome, Edge, Firefox y Safari (dos últimas versiones), de 1024 px a 320 px.

**Project Type**: aplicación web de solo frontend, proyecto único en la raíz (sin cambios).

**Performance Goals**:
- La bandeja es una consulta por página; Clínicas pregunta los planes a maily-system-api una vez por consulta (R12 de
  la 015), por eso no hay actualización periódica (D6).
- La revisión pide dos cosas en paralelo: la persona (JSON pequeño) y la constancia (hasta 5 MB). Las cédulas se ven
  sin esperar al PDF.
- SC-001 (menos de 2 minutos y 3 acciones por cédula) depende de la interfaz, no de la red.
- Ruta de entrada: menos de 1 KB gzip estimado (sección, textos del menú y política); todo lo demás es diferido (D15).

**Constraints**:
- **Contrato sin implementar**: Clínicas 015 existe solo como contrato aprobado; un cambio pedido (institución en la
  revisión) y la forma final de ese campo quedan por fijar en la 015.
- **Seguridad**: el token solo al origen de Clínicas; la constancia nunca se persiste, no se registra ni se enlaza; un
  archivo que no es PDF nunca se carga en el `iframe` (un `blob:` tiene el origen del Backoffice).
- **Contrato limitado**: la bandeja es la única forma de llegar a una persona; retirar solo con su revisión abierta.
- **Interfaz**: español, WCAG 2.1 AA, temas claro y oscuro.

**Scale/Scope**:
- **Uso**: pocas personas de Soporte; decenas de doctoras pendientes al inicio (prueba Titán), cientos a lo sumo.
- **Pantallas**: 1 ruta, 1 diálogo de revisión y 3 diálogos de acción.
- **Operaciones consumidas**: 5 (bandeja, persona, constancia, `PUT` y `DELETE` de la revisión de Maily).
- **Configuración**: 1 variable `VITE_*` que pasa a usarse y 1 variable de desarrollo nueva.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

Evaluado contra la constitución **v1.8.0** (2026-11-03). «Antes»: al iniciar la investigación (⚠️ dependía de una
decisión; ❌ desvío que hay que justificar o aprobar). «Después»: tras el diseño.

| Regla | Cómo se cumple | Antes | Después |
|---|---|---|---|
| I. Componentes de función; render puro; efectos solo con sistemas externos | La antigüedad se calcula contra `dataUpdatedAt`, nunca `Date.now()` en el render (D6). El único efecto nuevo crea y revoca la dirección `blob:` (almacén de blobs del navegador) (D4) | ⚠️ | ✅ |
| I. Estructura por features con límites en ESLint | `license-reviews` con `api`, `schemas`, `policy`, `hooks`, `components`, `pages` e `index.ts`; `forbidAuthImports('license-reviews')`; `auth` solo importa el tipo de las capacidades (D1) | ✅ | ✅ |
| I. Sin abstracciones especulativas; componentes de 250 líneas o menos | Sin Context ni store nuevos (se amplía `HttpClients`); el diálogo se divide en lista de cédulas, cédula, visor y diálogos de acción | ✅ | ✅ |
| II. TypeScript estricto; Zod en las fronteras; DTO → dominio en `api` | Esquemas de bandeja, persona, `ReviewRead`, parámetros de la URL y motivo; el binario se valida por `Content-Type` (Zod) y bytes (D3, data-model §1–4) | ⚠️ | ✅ |
| III. Estado de servidor en TanStack Query, sin copiarlo; factorías de claves | `licenseReviewKeys`; la constancia es una consulta con `gcTime: 0` (D5). **Pero** el diálogo recibe la fila de la bandeja como contexto (nombre, clínica, fecha y pendientes al abrir) porque el contrato no da otra lectura con esos datos, y guarda lo revisado en esta revisión (`reviewedHere`) (D7) | ❌ | ✅ (Complexity Tracking) |
| III. Formularios con RHF y Zod; errores por campo mapeados | Motivo del rechazo con `rejectReasonSchema`; un 422 de validación al rechazar va al campo del motivo, sin depender del `field` (D11, D12) | ✅ | ✅ |
| III. Estado navegable del listado en la URL | `?page=` y `?page_size=` (data-model §8) | ✅ | ✅ |
| III. Vaciar la caché al cerrar sesión; no persistirla | El `clear()` de la 001; la constancia ni siquiera sobrevive al diálogo (D5, D17) | ✅ | ✅ |
| IV. Todo por las APIs; sin reglas de negocio duplicadas | Las acciones por estado son de UX; el servicio decide y sus rechazos se muestran; tras cada acción se invalida en vez de recalcular (D9) | ✅ | ✅ |
| IV. URL base por entorno, validada; sin hosts en el código | `VITE_CLINICS_API_URL` con la regla existente; el proxy de desarrollo con `CLINICS_API_PROXY_TARGET` (D2) | ✅ | ✅ |
| IV. Cliente HTTP único; token solo a los hosts configurados; tiempo límite y cancelación | `getBinary` dentro del mismo cliente, con el mismo token, 401, tiempo y errores; la señal cancela la descarga al cerrar (D3) | ⚠️ | ✅ |
| IV. Reintentos solo en GET (≤ 2, red o 5xx); mutaciones sin reintento y deshabilitadas | Las tres lecturas con los de siempre; las tres mutaciones sin reintento y con botones deshabilitados (D9) | ✅ | ✅ |
| IV. Paginación en el servidor | `page` y `limit` de Clínicas, traducidos en `api` (D6) | ✅ | ✅ |
| IV. Errores uniformes; sin mensajes crudos | 401 de sesión; 403 sin cerrar sesión; 404, 409 y 422 con textos propios y por campo; red y 5xx genéricos con reintento (D11) | ✅ | ✅ |
| IV. Sin transacciones distribuidas | Cada acción es una sola llamada; sin «verificar todas» (D9) | ✅ | ✅ |
| IV. Contratos documentados; tipos derivados del OpenAPI (DEBERÍA) | Fotos del contrato 015 y del extracto 014 y el contrato de consumo en [contracts/](contracts/). Esquemas Zod a mano: Clínicas no ha publicado la 015 (D16) | ⚠️ | ✅ (Complexity Tracking) |
| IV. Fechas ISO 8601; formato con `Intl` | Fecha de la constancia y de cada verificación con `formatDateTime`; antigüedad con `Intl.RelativeTimeFormat` (data-model §5) | ✅ | ✅ |
| V. Auth0; tokens en memoria; sin secretos | Sin cambios; el mismo token, ningún `VITE_*` nuevo con secretos (D2) | ✅ | ✅ |
| V. Rutas protegidas; *fail closed* | `/license-reviews` bajo `ProtectedRoute` y `RequirePermission` (D1) | ✅ | ✅ |
| V. Autorización en un único módulo de políticas; 403 manejado | `can()` y `getLicenseReviewCapabilities`, con prueba primero; el 403 de cada operación (D1, D11) | ✅ | ✅ |
| V. Sin tokens ni datos personales en registros; sin `dangerouslySetInnerHTML` | Nada de la persona, la cédula, el motivo ni la constancia llega al `logger` (D17); el PDF va en un `iframe`, no en el DOM | ✅ | ✅ |
| V. HTTPS; CSP restrictiva (DEBERÍA) | `frame-src` gana `blob:` y `frame-ancestors` pasa de `'none'` a `'self'` (Safari, V9); `object-src 'none'` se queda (D4) | ⚠️ | ✅ Chrome y Safari (V9); Firefox sin probar |
| VI. MUI con el tema central; textos en el módulo de mensajes; localización | `Dialog`, `List`, `Chip`, Data Grid en español; `messages.licenseReviews` (data-model §6) | ✅ | ✅ |
| VI. Estados de carga, vacío, error y éxito; mutaciones notificadas | Tablas de [app-routes.md](contracts/app-routes.md); avisos de éxito y error en cada acción | ✅ | ✅ |
| VI. Patrón de recursos administrados | La bandeja no se crea, edita ni elimina: es una cola de trabajo. La enmienda 1.9.0 lo dice (D7, D14) | ❌ | ✅ (v1.9.0) |
| VI. Confirmación que nombra el recurso en acciones de alto impacto | Verificar (vale en toda la plataforma), rechazar y retirar nombran a la persona y la cédula ([app-routes.md](contracts/app-routes.md)) | ✅ | ✅ |
| VI. WCAG 2.1 AA; axe | Foco al abrir y cerrar, estados en texto, `title` del `iframe`, `ConfirmDialog`; axe en cada estado (D13) | ✅ | ✅ |
| VII. Pruebas en el mismo PR; prueba primero en lo puro; MSW; deterministas | Simulador de red del contrato; prueba primero en políticas, esquemas, mapeadores y `describeCredential`; sin `fetch` simulado (D16) | ✅ | ✅ |
| VII. Cobertura de 80 % | Las capas nuevas caen en el `include` actual de `vite.config.ts` | ✅ | ✅ |
| **Alcance del producto** | La 1.8.0 no incluye revisar cédulas ni llamar a Clínicas para eso. La enmienda MINOR 1.8.0 → 1.9.0 lo agrega (D14) | ❌ | ✅ (v1.9.0) |
| Stack: dependencias mínimas | Ninguna nueva (D18) | ✅ | ✅ |
| Configuración: `VITE_*` validadas y documentadas | `VITE_CLINICS_API_URL` ya se valida; `.env.example`, README y `environment.md` de la 001 se actualizan ([environment.md](contracts/environment.md)) | ✅ | ✅ |
| Rendimiento: rutas diferidas; presupuesto de 320 KB | Página y diálogo diferidos; guarda nueva en `check-entry-size.mjs`; la línea base se mide en la primera tarea (D15) | ⚠️ | ✅ |
| Observabilidad: `logger` y Error Boundaries | La ruta lleva `RouteErrorBoundary`; sin `console.*` | ✅ | ✅ |
| Flujo: spec → clarify → plan → tasks → implement | Las dudas de alcance se resolvieron con Emanuel el 1-dic (Clarifications de la spec); `/speckit-tasks` espera la aprobación de este plan y la enmienda | ✅ | ✅ |

**Resultado**: sin violaciones sin justificar. Dos quedaron resueltas con la enmienda 1.9.0 (alcance y patrón del
principio VI), aprobada por Emanuel y aplicada el 2026-12-01; dos en Complexity Tracking (contexto del diálogo y esquemas a mano) y una por verificar en la
implementación (CSP y visor de PDF, V9).

### Revisión tras implementar (T052, 2026-12-01)

Repaso del Constitution Check contra lo construido (las cuatro historias, con dobles de red). Sin desvíos nuevos de un
DEBE; las diferencias con el diseño, todas dentro de la constitución:

- **I (efectos)**: dos efectos sincronizan con sistemas externos: la dirección `blob:` de la constancia
  (`useCertificateObjectUrl`, con la excepción de lint `set-state-in-effect` justificada, como en Módulos) y la corrección
  de una página que ya no existe en la URL (`PendingReviews`, como en Usuarios).
- **III (estado de servidor)**: el contexto de la fila y `reviewedHere` quedaron como dice Complexity Tracking; el motivo
  de un rechazo sale de lo que escribió Soporte. Una sola mutación con la acción en sus variables en vez de tres (D9).
- **IV (actualización)**: la bandeja no se vuelve a pedir al recuperar el foco de la ventana (FR-005; cada lectura hace que
  Clínicas pregunte los planes a maily-system-api).
- **IV (errores)**: un 422 de validación al rechazar va al campo del motivo sin depender del `field`, porque Clínicas lo
  responde en `body` (D11, corregido al escribir el simulador).
- **V (CSP)**: sigue ⚠️ hasta la prueba V9 en los cuatro navegadores (T050).
- **Rendimiento**: entrada en 314,0 KB de 320 (+1,6 KB sobre la línea base), con la guarda nueva de la 029.

## Lo que necesita aprobación

1. ~~**Este plan y sus contratos** (gate de la fase 2, Emanuel)~~: **aprobado por Emanuel el 2026-12-01**, con la
   enmienda.
2. ~~**Enmienda MINOR 1.8.0 → 1.9.0** de la constitución del Backoffice (FR-021, research D14)~~: **aprobada por
   Emanuel el 2026-12-01** (avisa a Angel) y aplicada con `/speckit-constitution` en esta rama, sin commit. Agrega (6)
   la revisión de cédulas al alcance, la variante de cola de trabajo al principio VI y el ejemplo local de Clínicas.
3. **Cambio al contrato 015** (decidido por Emanuel el 1-dic): la revisión recibe y compara también la institución. Lo
   implementa la sesión de la 015; la forma del campo la fija ella y esta feature solo ajusta su capa `api`. Nota en la
   carpeta compartida de las sesiones: `b4-backoffice-029-cambio-contrato-015.md`. **Al aprobar este plan**, el
   `ReviewWrite` que ya está en el código de la 015 (sin commit) aún no tiene la institución y prohíbe campos extra:
   mientras no la adopte, mandarla da 422. Las tareas lo tratan como dependencia.
4. **Avisar a Angel**: (a) la enmienda; (b) que el Backoffice llamará directo a Clínicas (respuesta provisional a la
   pregunta 23), lo que pide `VITE_CLINICS_API_URL`, CORS de Clínicas y `frame-src blob:` en cada ambiente; (c) el
   permiso `staff_reviews` que Emanuel dio de alta en Azure el 30-nov.
5. **Feature posterior** (antes de producción): historial de revisiones de Maily en Clínicas y en el Backoffice.

## Project Structure

### Documentation (this feature)

```text
specs/029-license-reviews/
├── plan.md              # Este archivo
├── research.md          # Fase 0: decisiones D1 a D18
├── data-model.md        # Fase 1: DTO → dominio, estados derivados, textos, caché y URL
├── quickstart.md        # Fase 1: validación V1 a V13
├── contracts/
│   ├── clinics-015-license-verification-api.md  # FOTO del contrato 015 (sin implementar)
│   ├── clinics-014-professional-profile-read.md # FOTO parcial de la 014: lectura de la persona
│   ├── license-reviews-consumption.md           # Qué pide el Backoffice y cómo reacciona a cada respuesta
│   ├── app-routes.md                            # Sección, ruta, bandeja, revisión y diálogos
│   └── environment.md                           # Variables, Auth0, CORS y CSP
├── checklists/
│   └── requirements.md
└── tasks.md             # Fase 2 (/speckit-tasks; no lo crea este comando)
```

### Source Code (repository root)

```text
src/
├── app/
│   ├── navigation/sections.ts              # + «Revisión de cédulas» (staff_reviews), antes de Salud de servicios
│   ├── layouts/useRouteAccessibility.ts    # + título de pestaña de /license-reviews
│   ├── providers/HttpClientsProvider.tsx   # + clinics (o null sin VITE_CLINICS_API_URL) (D2)
│   └── router/
│       ├── routes.tsx                      # + /license-reviews, diferida
│       └── license-reviews/                # NUEVO: LicenseReviewsRoute.tsx y sus *.integration.test.tsx
├── features/
│   ├── auth/
│   │   ├── policy/permissions.ts           # + 'staff_reviews' en SECTION_RESOURCES
│   │   ├── policy/licenseReviewCapabilities.ts  # NUEVO: getLicenseReviewCapabilities (prueba primero)
│   │   └── index.ts
│   └── license-reviews/                    # NUEVA feature (no importa auth)
│       ├── api/
│       │   ├── licenseReviewsApi.ts        # bandeja, persona, constancia, PUT y DELETE de la revisión de Maily
│       │   └── licenseReviewErrors.ts      # describeLicenseReviewError (D11)
│       ├── schemas/                        # pendingReviews, reviewedProfile, reviewRead, rejectReason, location
│       ├── policy/                         # describeCredential, availableActions, formatPersonName,
│       │                                   # formatCertificateAge, clampPage
│       ├── hooks/
│       │   ├── licenseReviewKeys.ts
│       │   ├── usePendingReviews.ts        # + ubicación del listado en la URL
│       │   ├── useReviewedProfile.ts
│       │   ├── useLicenseCertificate.ts    # gcTime 0, sin reenfoque (D5)
│       │   ├── useCertificateObjectUrl.ts  # crea y revoca la dirección blob: (D4)
│       │   └── useReviewActions.ts         # verificar, rechazar y retirar (D9)
│       ├── components/                     # PendingReviewsGrid, LicenseReviewDialog, CredentialList,
│       │                                   # CredentialItem, CertificateViewer, RejectDialog
│       ├── pages/LicenseReviewsPage.tsx
│       └── index.ts
├── shared/
│   ├── api/httpClient.ts                   # + getBinary (D3)
│   ├── api/httpClientsContext.tsx          # + clinics: HttpClient | null
│   ├── messages/es.ts                      # + licenseReviews y nav.sections.licenseReviews
│   └── ui/iconRegistry.ts                  # + licenseReviews → BadgeCheck
└── test/
    └── handlers/licenseReviews/            # NUEVO: simulador del contrato 015 y de la lectura de la 014 (D16)

vite.config.ts                              # + proxy /proxy/clinics (CLINICS_API_PROXY_TARGET)
eslint.config.js                            # + forbidAuthImports('license-reviews')
scripts/check-entry-size.mjs                # + guarda: /professional-reviews/ fuera de la entrada
.env.example, README.md                     # + VITE_CLINICS_API_URL=/proxy/clinics, CLINICS_API_PROXY_TARGET, CSP
specs/001-auth-session-profile/contracts/environment.md   # + las dos variables
.specify/memory/constitution.md             # 1.9.0, con /speckit-constitution tras la aprobación
```

**Structure Decision**: proyecto único de frontend en la raíz, como todas las features. Una feature nueva bajo
`src/features/license-reviews`, sus rutas en `src/app/router/license-reviews` y el cliente de Clínicas en los
proveedores de `app`.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|---|---|---|
| III: el diálogo recibe la fila de la bandeja (nombre, clínica, fecha de la constancia y cédulas pendientes al abrir) y la conserva mientras está abierto, aunque la bandeja se vuelva a consultar; y guarda en `reviewedHere` qué cédulas revisó Soporte en esta revisión, con el resultado y, en un rechazo, el motivo que escribió | El contrato 015 no da una lectura de la persona con su nombre ni la fecha de su constancia fuera de la bandeja, y al revisarla la persona sale de la bandeja: si el diálogo leyera la fila de la caché, se quedaría sin nombre a la mitad de la revisión. Lo vigente (cédulas, verificaciones, constancia) sí se lee del servicio (D7, D8). `reviewedHere` es el registro de lo que hizo quien opera en este diálogo: el motivo sale de lo que escribió (las `variables` de la mutación), no de la respuesta, y la lectura del servicio no informa los rechazos de Maily (D8) | Ruta de detalle: al recargar no hay con qué mostrar a quién se revisa. Pedir el nombre a Usuarios: exige `users:read`, que Soporte puede no tener, y una llamada más por persona. Leer el resultado de cada `useMutation`: hay una por acción y no por cédula, así que su `data` solo recuerda la última |
| IV (DEBERÍA): esquemas Zod a mano en vez de derivados del OpenAPI | Clínicas 015 no está implementada ni publicada; los esquemas salen de la foto del contrato, como en la 003 y la 016 (D16) | Esperar el OpenAPI: bloquea la feature hasta que la 015 se despliegue, contra el flujo de backend y frontend en paralelo |
