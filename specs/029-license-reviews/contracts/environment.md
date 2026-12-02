# Configuración y despliegue: Revisión de cédulas (029)

## Variables

| Variable | Obligatoria | Regla | Cambio en la 029 |
|---|---|---|---|
| `VITE_CLINICS_API_URL` | No | La de las demás APIs (`optionalApiBase` de `env.ts`, feature 001): ruta del mismo origen que empieza con `/` o URL `http(s)`, `https` en producción, sin `/` final; vacía = sin definir | Ahora se usa. Sin ella, la sección explica que no está disponible (research D2). `.env.example` la propone como `/proxy/clinics` |
| `CLINICS_API_PROXY_TARGET` | No (solo desarrollo, la lee `vite.config.ts`) | URL del servicio | **Nueva**: destino del proxy `/proxy/clinics`; por defecto `http://127.0.0.1:8003` (el de Clínicas en la tabla de puertos del equipo; 8001 es maily-system-api) |

`environment.md` de la 001 y el README se actualizan con las dos.

## Auth0

- El Backoffice pide el token con `VITE_AUTH0_AUDIENCE`. mailySoft-clinicas lo acepta solo si su `AUTH0_AUDIENCE` es el
  mismo. En local coinciden (comprobado el 1-dic sin imprimir valores). **En cada ambiente**, antes de dar la sección
  por lista, confirmarlo (quickstart V1).

## CORS de mailySoft-clinicas

- En desarrollo no hace falta: el proxy hace las peticiones del mismo origen.
- En un ambiente desplegado sin proxy, `CORS_ALLOWED_ORIGINS` de Clínicas debe incluir el origen del Backoffice. Su
  middleware ya permite `Authorization` y los métodos `GET`, `PUT` y `DELETE`, sin credenciales (comprobado en
  `src/main.py` el 1-dic). La 029 no lee cabeceras expuestas (`Content-Disposition` no hace falta).
- Hoy `levantar.sh` arranca Clínicas con su propio `.env`; su `CORS_ALLOWED_ORIGINS` local no incluye `:8082`. No
  importa mientras se use el proxy.

## Content Security Policy del despliegue

Cambios al punto de partida del README:

```text
connect-src … https://<origen-de-clinicas>     # si Clínicas no se sirve por el mismo origen
frame-src https://<dominio-de-auth0> blob:     # la constancia se muestra en un iframe con dirección blob:
frame-ancestors 'self'                         # antes 'none': Safari lo aplica al iframe blob: (V9)
```

- **`frame-ancestors 'self'` en lugar de `'none'`** (decidido por Emanuel el 2-dic, research D4): el documento `blob:`
  hereda la CSP de quien lo crea, y Safari 26.6 le aplica `frame-ancestors`; con `'none'` la constancia no se ve
  (reporte `frame-ancestors`). Chrome 158 no lo aplica. `'self'` solo deja enmarcar el Backoffice desde su mismo
  origen: contra el *clickjacking* desde otros sitios protege igual que `'none'`.
- `object-src 'none'` se queda: no estorba al visor de PDF de Chrome ni al de Safari (V9).
- Firefox 157 (build de Playwright, con pdf.js) la muestra con `'none'` y con `'self'`, sin reportes. Edge comparte motor con Chrome y no se probó aparte.

## Lo que bloquea usar la sección con datos reales

- mailySoft-clinicas 015 desplegada (después del V31 de mailySoft-DB, que corre Angel).
- Identidad administrada y contenedor privado en el almacenamiento antes de guardar constancias reales (pregunta 26,
  hallazgo C6, Angel), y el aviso de privacidad (pregunta 31). Bloquean producción, no el código.
