# Quickstart: validar la Revisión de cédulas (029)

Guía para comprobar la feature. Mientras mailySoft-clinicas no tenga la 015, solo aplican V2 a V8 (pruebas con dobles
de red). V9 a V13 necesitan Clínicas 015 en marcha.

> **Cuidado con Azure.** `levantar.sh` arranca los servicios contra la base de Azure: verificar o rechazar desde aquí
> escribe datos reales. Usa solo personas de prueba y PDF de prueba (nunca una constancia real) hasta que exista el
> almacenamiento endurecido (pregunta 26, hallazgo C6). Ningún paso de esta guía usa `psql`.

## Requisitos

| Qué | Detalle |
|---|---|
| Node y dependencias | Node 24 LTS (`.nvmrc`) y `npm ci` |
| Cuenta de Soporte | Un usuario con un rol de tipo Sistema con `staff_reviews:read`, `write` y `delete` (el rol Support ya los tiene en Azure desde el 30-nov) |
| Cuentas para permisos parciales | Un rol de Sistema solo con `staff_reviews:read`, y otro sin `staff_reviews` |
| Clínicas (V9 en adelante) | mailySoft-clinicas con la 015 en `http://127.0.0.1:8003` (`levantar.sh clinics`) y maily-system-api (`levantar.sh system`), porque la bandeja le pregunta los planes |
| Datos de prueba (V9 en adelante) | Dos doctoras de un plan Individual con constancia (PDF de prueba) y cédulas sin revisar, y una sin constancia. Se cargan desde «Mi perfil» del frontend (044) o con la API de Clínicas y el token de cada doctora |

## Configuración

En `.env.local`:

```text
VITE_CLINICS_API_URL=/proxy/clinics
# CLINICS_API_PROXY_TARGET=http://127.0.0.1:8003   # solo si Clínicas corre en otro puerto
```

## Validación

| # | Qué | Cómo | Resultado esperado |
|---|---|---|---|
| V1 | Audience y permisos del ambiente | Comparar `VITE_AUTH0_AUDIENCE` del Backoffice con `AUTH0_AUDIENCE` de Clínicas **sin imprimir los valores** (por ejemplo, un script que solo diga «iguales» o «distintos») | Iguales. Si no, Clínicas responde 401 a todo |
| V2 | Calidad | `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm run test:coverage`, `npm run build` y `npm run size` | Todo en verde; cobertura ≥ 80 % en `api`, `schemas`, `policy` y `hooks` de la feature y en `shared/api`; la ruta de entrada ≤ 320 KB gzip y sin `/professional-reviews/` |
| V3 | Bandeja con dobles | Pruebas de integración de `src/app/router/license-reviews/` | Orden del servicio, páginas en la URL, vacío, error con «Reintentar», sin configuración, axe sin violaciones (US1) |
| V4 | Revisión con dobles | Ídem | Cédulas con institución y estado, marca «Pendiente», `iframe` con `blob:` y `title`, «No se pudo abrir la constancia» con un archivo que no es PDF, 404 de la persona, solo lectura con su propio perfil (US2) |
| V5 | Acciones con dobles | Ídem | Verificar, rechazar con motivo (contador, 0 y 301 caracteres) y retirar; 409 recarga; 422 de negocio y de campo; 404; 403 sin cerrar sesión; doble clic sin doble envío (US3, US4) |
| V6 | Permisos con dobles | Ídem, con `read`; `read` + `write`; `read` + `delete`; sin `staff_reviews` | Cada acción solo con su permiso; sin `read`, ni menú ni consultas (SC-002) |
| V7 | La constancia no se queda | Prueba: abrir y cerrar la revisión; cerrar sesión | Sin entrada `certificate` en la caché, `URL.revokeObjectURL` llamado con la dirección creada, nada en `localStorage`/`sessionStorage` (SC-003) |
| V8 | Una lectura por apertura | Prueba: abrir la revisión, perder y recuperar el foco de la ventana, esperar más de 30 s | Una sola petición de la constancia (D5) |
| V9 | Visor de PDF real y CSP | `npm run build` y servir `dist/` con la CSP del README más `frame-src … blob:` (la del ambiente de pruebas o un servidor local que agregue la cabecera); abrir una revisión en Chrome, Edge, Firefox y Safari | La constancia se ve dentro del diálogo en los cuatro, sin errores de CSP en la consola. **2-dic**, con un arnés que crea el `iframe` como `CertificateViewer` bajo esta CSP: Chrome 158 y Firefox 157 (build de Playwright, con pdf.js) la muestran; Safari 26.6 la bloqueaba con `frame-ancestors 'none'` y la muestra con `'self'` (research D4). Edge comparte motor con Chrome |
| V10 | Bandeja real | Entrar como Soporte a `/license-reviews` | Las dos doctoras con constancia, la más antigua primero; la que no tiene constancia no aparece |
| V11 | Verificar de punta a punta | Revisar a la primera, comparar, verificar su carrera | «Verificada por Maily»; al cerrar, si no le quedan pendientes, ya no está en la bandeja; en «Mi perfil» de la doctora se ve verificada |
| V12 | Rechazar y retirar | Rechazar una especialidad de la segunda con un motivo; verificar otra y retirarla con la revisión abierta | La doctora ve el rechazo con su motivo en «Mi perfil»; la retirada vuelve a «Sin verificar» y la persona vuelve a la bandeja |
| V13 | Cambio durante la revisión | Con la revisión abierta, cambiar desde «Mi perfil» el número (y, con el cambio pedido a la 015, la institución) de una cédula; después verificarla | 409: «La cédula o su institución cambiaron mientras la revisabas; vuelve a cargarla.» y la revisión muestra lo nuevo |

## Despliegue (resumen)

Ver [contracts/environment.md](contracts/environment.md): `VITE_CLINICS_API_URL` en `https`, CORS de Clínicas con el
origen del Backoffice, `frame-src … blob:` en la CSP, el *fallback* de la SPA en `/license-reviews` y la comprobación
V1 en cada ambiente.
