# Quickstart: Todo plan incluye Personal

## Pruebas automáticas

```powershell
npm test -- src/features/subscriptions src/app/router/subscriptions
npm run typecheck; npm run lint; npm run format:check; npm test; npm run build; npm run size
```

## Recorrido manual (con la API de suscripciones 4.3.0)

1. Abrir «Nueva suscripción»: «Pacientes» y «Personal» marcados, deshabilitados y con «Siempre incluido».
2. Editar Luna: «Personal» marcado; guardar sin tocar los módulos y recargar: sigue con «Personal».
