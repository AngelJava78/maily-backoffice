# Feature Specification: Revisión de cédulas por Soporte de Maily

**Feature Branch**: `029-license-reviews`

**Created**: 2026-12-01

**Status**: Draft

**Input**: User description: "Feature B4 del plan de Spec Kit del 30-nov (bitácora de la prueba del plan Titán,
respuestas 20, 21 y 23): la bandeja de Soporte de Maily para verificar las cédulas de los doctores de plan
Individual. Soporte ve a las personas que subieron su constancia de situación profesional de la SEP y tienen cédulas
sin revisar por Maily, de la constancia más antigua a la más reciente; abre la constancia (un PDF que entrega
mailySoft-clinicas, sin enlace) y verifica o rechaza cada cédula con un motivo, o retira una revisión de Maily, con
los permisos de sistema `staff_reviews:read`, `write` y `delete`. El Backoffice llama directo a mailySoft-clinicas con
el token de quien está en sesión (respuesta provisional a la pregunta 23). Contrato: el de la feature 015 de
mailySoft-clinicas, aprobado el 1-dic y aún sin implementar."

## Contexto

En plan **Individual** el doctor es el dueño de su consultorio: nadie de su clínica puede verificar su cédula, porque
nadie verifica la propia. Por eso la verifica **Soporte de Maily** desde el Backoffice, y esa verificación vale en toda
la plataforma (decisión D15 de mailySoft-clinicas). En plan Empresarial verifica el Owner o el ClinicAdmin desde la
aplicación de clínicas (feature 044 del frontend), no desde aquí.

La prueba es la **constancia de situación profesional** que la persona descarga de la SEP y sube a Maily: trae su
nombre y sus cédulas con la carrera y la institución. Soporte la compara a ojo con lo que la persona capturó; no hay
validación automática con la SEP.

mailySoft-clinicas (feature 015) guarda la constancia, las revisiones y su alcance, y ofrece todo lo que esta pantalla
usa. Hoy el Backoffice **no consume ninguna ruta de mailySoft-clinicas**: esta es la primera feature que lo hace.

En este documento, una **cédula pendiente** es una cédula sin verificación ni rechazo de Maily, de una persona que tiene
constancia; una **revisión** es la decisión de Soporte sobre una cédula: verificada o rechazada con un motivo.

## Clarifications

### Session 2026-12-01

- Q: En el contrato 015, al verificar o rechazar, la persona sale de la bandeja y no hay otra forma de encontrarla.
  ¿Cómo corrige Soporte una revisión después? → A: Solo mientras la revisión de esa persona está abierta. El historial
  de revisiones de Maily (un filtro de estado en la bandeja y una pestaña «Revisadas») queda como feature aparte de
  mailySoft-clinicas y del Backoffice, antes de producción; no cambia la 015.
- Q: El 409 de la 015 solo compara el número de cédula, aunque cambiar la institución borra las verificaciones. ¿Se
  corrige? → A: Sí. La revisión envía también la institución que vio Soporte y el servicio la compara; es un cambio
  que se pide al contrato 015 mientras se implementa.
- Q: ¿Quién aprueba la enmienda de la constitución del Backoffice que agrega la revisión de cédulas a su alcance? →
  A: Emanuel, con el contrato de esta feature, y avisa a Angel (dueño del repositorio).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Ver la bandeja de cédulas pendientes (Priority: P1)

Una persona de Soporte entra a «Revisión de cédulas» y ve a los doctores de planes Individual que ya subieron su
constancia y tienen cédulas sin revisar, empezando por quien lleva más tiempo esperando. De cada uno ve su nombre,
desde cuándo tiene su constancia y qué cédulas faltan.

**Why this priority**: Es la puerta de entrada: sin la bandeja Soporte no sabe a quién revisar, y una doctora de plan
Individual no tiene otra forma de quedar verificada.

**Independent Test**: Con la bandeja simulada con 30 personas, abrir la sección con una persona de Soporte, recorrer las
páginas y cambiar el tamaño de página; con la bandeja vacía; con el servicio caído y con el servicio respondiendo que no
puede consultar los planes. Repetir con una persona sin `staff_reviews:read`.

**Acceptance Scenarios**:

1. **Given** una persona con `staff_reviews:read` en un rol de Sistema, **When** abre el menú, **Then** ve la entrada
   «Revisión de cédulas» y, al elegirla, llega a `/license-reviews` con ese encabezado y el foco en él.
2. **Given** 30 personas pendientes, **When** abre la bandeja, **Then** ve las primeras 10 en el orden que da el
   servicio (la constancia más antigua primero), cada una con su nombre completo, la fecha de su constancia con su
   antigüedad (por ejemplo, «12 nov 2026 · hace 19 días») y sus cédulas pendientes (carrera o especialidad, nombre y
   número), el total y los controles de página.
3. **Given** la bandeja, **When** elige 25 o 50 por página o avanza de página, **Then** el listado se actualiza, la URL
   lo conserva y al recargar o volver atrás se ve la misma página.
4. **Given** que no hay nadie pendiente, **When** abre la bandeja, **Then** ve «No hay cédulas pendientes de revisión.»
5. **Given** que el servicio no responde o responde que no puede consultar los planes, **When** abre la bandeja,
   **Then** ve un mensaje de error comprensible con «Reintentar», sin detalles técnicos.
6. **Given** una persona sin `staff_reviews:read` (aunque lo tenga en un rol de Clínica), **When** mira el menú o
   escribe `/license-reviews`, **Then** no ve la entrada, es llevada al Panel con el aviso habitual y no se consulta
   mailySoft-clinicas.
7. **Given** la bandeja abierta, **When** pulsa «Actualizar», **Then** se vuelve a consultar y se ven las personas que
   llegaron mientras tanto.

---

### User Story 2 - Revisar a una persona con su constancia a la vista (Priority: P1)

Desde la bandeja, Soporte elige «Revisar» en una persona y ve, en una sola vista, su constancia y todas sus cédulas
con la carrera o especialidad, el número, la institución y su estado, para compararlas.

**Why this priority**: Verificar sin ver la constancia no tiene sentido: es la prueba que exige la D15.

**Independent Test**: Con una persona simulada con una carrera y dos especialidades (una pendiente, una sin cédula),
abrir su revisión y comprobar los datos y que la constancia se muestra; cerrar la revisión y comprobar que la
constancia ya no está en memoria; simular un archivo que no es PDF, una constancia que ya no existe y una persona que ya
no está activa en su clínica.

**Acceptance Scenarios**:

1. **Given** una persona en la bandeja, **When** Soporte elige «Revisar», **Then** se abre su revisión, con su nombre,
   la fecha de su constancia, cada carrera y especialidad con su nombre, su número de cédula (o «Sin cédula»), su
   institución (o «Sin institución») y su estado: «Sin verificar», «Verificada por Maily el …» o «Verificada por
   <organización> el …»; las que la bandeja trae como pendientes llevan además la marca «Pendiente». La constancia se
   ve junto a ellas.
2. **Given** la revisión abierta, **When** se cierra, **Then** se vuelve a la bandeja en la misma página, el foco regresa
   al botón «Revisar» de esa persona y la constancia se descarta.
3. **Given** que el archivo que llega no es un PDF, **When** se abre la revisión, **Then** no se muestra y se avisa que
   la constancia no se pudo abrir; las cédulas se siguen viendo.
4. **Given** que la persona quitó su constancia o ya no está activa en la clínica de la bandeja, **When** se abre su
   revisión, **Then** se avisa que ya no se puede revisar desde aquí y se ofrece actualizar la bandeja.
5. **Given** una persona que usa lector de pantalla, **When** recorre la revisión, **Then** oye el nombre de la persona,
   cada cédula con su estado en texto y el visor de la constancia con un nombre que lo identifica.

---

### User Story 3 - Verificar o rechazar una cédula (Priority: P1)

En la revisión, Soporte verifica una cédula que coincide con la constancia, o la rechaza con un motivo corto que la
doctora verá en «Mi perfil». La cédula verificada vale en toda la plataforma y la persona sale de la bandeja cuando ya
no le queda ninguna pendiente.

**Why this priority**: Es el resultado de la feature (SC-001 de la 015: una doctora de plan Individual queda verificada
sin que nadie de su clínica intervenga).

**Independent Test**: Con una persona simulada con dos cédulas pendientes, verificar una (con confirmación) y rechazar
otra con motivo, y comprobar lo que se envía, los avisos y que la persona sale de la bandeja; simular que la persona
cambió la cédula mientras tanto, que ya no tiene constancia y que se perdió el permiso. Repetir con una persona con
`staff_reviews:read` sin `write`.

**Acceptance Scenarios**:

1. **Given** una cédula pendiente y una persona con `staff_reviews:write`, **When** elige «Verificar», **Then** un
   diálogo de confirmación nombra a la persona, la carrera o especialidad y el número de cédula, y advierte que la
   verificación de Maily vale en todas las clínicas; al confirmar se registra la verificación sobre ese número, se
   avisa el éxito y la cédula se ve «Verificada por Maily».
2. **Given** una cédula pendiente, **When** elige «Rechazar», **Then** un diálogo que nombra a la persona, la carrera o
   especialidad y el número de cédula pide el motivo (obligatorio, hasta 300 caracteres, con contador), recuerda que la
   persona lo verá y que no debe llevar datos personales, y al confirmar se registra el rechazo y la cédula deja de
   estar pendiente.
3. **Given** que la persona cambió el número o la institución de esa cédula después de que se abrió la revisión,
   **When** Soporte confirma la verificación o el rechazo, **Then** se rechaza la operación con «La cédula o su
   institución cambiaron mientras la revisabas; vuelve a cargarla.», la revisión se recarga con lo nuevo y nada queda
   verificado sobre un número o una institución que Soporte no vio.
4. **Given** que la persona quitó su constancia o la cédula, o ya no está activa en la clínica de la bandeja, **When**
   Soporte confirma, **Then** se avisa con un texto propio y se actualizan la revisión y la bandeja.
5. **Given** una persona con `staff_reviews:read` pero sin `staff_reviews:write`, **When** abre una revisión, **Then**
   no ve «Verificar» ni «Rechazar»; si el permiso se pierde con la revisión abierta, el rechazo del servicio se muestra
   como falta de permiso, sin cerrar la sesión.
6. **Given** una persona que ya no tiene cédulas pendientes, **When** se cierra su revisión, **Then** ya no aparece en
   la bandeja.
7. **Given** una acción en curso, **When** Soporte vuelve a pulsar, **Then** no se envía dos veces: las acciones se
   deshabilitan hasta que llega la respuesta y nunca se reintentan solas.
8. **Given** que quien opera es la persona revisada, **When** abre su revisión, **Then** no se le ofrece ninguna acción
   sobre sus propias cédulas.

---

### User Story 4 - Retirar una verificación de Maily en la revisión abierta (Priority: P2)

Si Soporte se equivocó al verificar, retira la verificación de Maily mientras tiene abierta la revisión de esa persona:
la cédula vuelve a quedar sin revisar por Maily y la persona vuelve a la bandeja. Un rechazo equivocado se corrige
verificando la cédula (la verificación reemplaza al rechazo) o rechazándola con otro motivo; además, la doctora lo
borra al subir otra constancia.

**Why this priority**: Corregir un error importa, sobre todo una verificación indebida, que vale en toda la plataforma y
llega a las recetas. Va después porque las historias 1 a 3 ya dan el valor principal.

**Independent Test**: Verificar una cédula en la revisión abierta y retirarla con confirmación; repetir sin
`staff_reviews:delete`.

**Acceptance Scenarios**:

1. **Given** una cédula «Verificada por Maily» en la revisión abierta y una persona con `staff_reviews:delete`,
   **When** elige «Retirar verificación», **Then** un diálogo nombra a la persona y la cédula y advierte que queda sin
   verificar donde no la haya verificado una organización; al confirmar se retira, se avisa el éxito y la cédula vuelve a
   «Sin verificar».
2. **Given** una cédula verificada por una organización (no por Maily), **When** se muestra, **Then** no se ofrece
   retirarla: Soporte solo retira las revisiones de Maily.
3. **Given** una persona sin `staff_reviews:delete`, **When** abre una revisión, **Then** no ve «Retirar verificación».
4. **Given** una persona que ya salió de la bandeja, **When** Soporte quiere corregir su revisión, **Then** el
   Backoffice no ofrece cómo encontrarla: el historial de revisiones de Maily es una feature posterior (Clarifications).

---

### Edge Cases

- La persona sube otra constancia mientras Soporte la revisa: la constancia nueva borra sus rechazos, y la que Soporte
  ve en pantalla es la anterior. Verificar sigue siendo válido (las verificaciones son de la cédula, no del archivo),
  pero Soporte puede recargar la revisión para ver la nueva.
- La persona cambia la institución (no el número) mientras Soporte la revisa: el Backoffice envía también la
  institución que Soporte vio y el servicio rechaza la operación como en un cambio de número (Clarifications; pide un
  cambio al contrato 015).
- Dos personas de Soporte revisan a la misma doctora a la vez: la última decisión reemplaza a la anterior en el
  servicio; al recargar, cada una ve el estado vigente.
- Una cédula verificada por una organización cuya clínica pasó de Empresarial a Individual: se ve «Verificada por
  <organización>» y Soporte puede verificarla también por Maily.
- La persona revisada deja de estar activa en la clínica que dio la bandeja: toda operación responde como si no
  existiera; se avisa y se actualiza la bandeja, donde aparecerá con otra clínica si sigue activa en alguna.
- La constancia pesa hasta 5 MB y la red es lenta: la revisión muestra las cédulas de inmediato y la constancia con su
  propio estado de carga, cancelable al cerrar.
- El servicio responde con una forma que no coincide con el contrato: se trata como error, nunca se muestra a medias.
- La sesión vence con una revisión abierta: aplica el manejo de sesión existente (un intento de renovarla y, si no se
  puede, la pantalla de acceso, que devuelve a la bandeja).
- El ambiente no tiene configurada la API de clínicas: la sección se ve, pero explica que no está disponible en ese
  ambiente y no consulta nada.

## Requirements *(mandatory)*

### Functional Requirements

**Acceso**

- **FR-001**: La sección «Revisión de cédulas» (`/license-reviews`) DEBE ofrecerse solo a quien tiene
  `staff_reviews:read` en un rol de tipo Sistema, con la misma regla de las demás secciones (feature 006). Sin el
  permiso, la ruta lleva al Panel con el aviso habitual y no se consulta mailySoft-clinicas.
- **FR-002**: «Verificar» y «Rechazar» DEBEN ofrecerse solo con `staff_reviews:write`, y «Retirar verificación» solo con
  `staff_reviews:delete`, decididos en el módulo de políticas. La autorización real es del servicio: un 403 se muestra
  como falta de permiso sin cerrar la sesión.
- **FR-003**: NO DEBE ofrecerse ninguna acción sobre las cédulas de la propia persona que opera (nadie revisa sus
  propias cédulas, D15).

**Bandeja**

- **FR-004**: La bandeja DEBE listar lo que entrega mailySoft-clinicas, en su orden (la constancia más antigua
  primero), con paginación del servidor: página y tamaño (10, 25 o 50) en la URL. De cada persona: nombre completo
  (los apellidos que falten no dejan huecos; sin nombre, «Sin nombre registrado»), fecha de la constancia con su
  antigüedad, y cada cédula pendiente con su tipo (Carrera o Especialidad), su nombre y su número.
- **FR-005**: La bandeja DEBE mostrar los estados cargando, vacío, error con «Reintentar» y éxito, y ofrecer
  «Actualizar». No se actualiza sola.
- **FR-006**: La bandeja DEBE volver a consultarse después de cada revisión registrada o retirada.

**Revisión de una persona**

- **FR-007**: «Revisar» DEBE abrir la revisión de la persona con la clínica que trae su fila de la bandeja, y mostrar
  su nombre, la fecha de su constancia y todas sus carreras y especialidades con nombre, número de cédula, institución
  y estado: «Sin verificar», «Verificada por Maily el …», «Verificada por <organización> el …» (la verificación que
  vale en esa clínica, según el servicio) o, sin número, «Sin cédula» y sin acciones. Las que la fila de la bandeja
  trae como pendientes llevan además la marca «Pendiente». El servicio no dice a Soporte si una cédula «Sin verificar»
  tiene un rechazo de Maily: verificar o rechazar se ofrece en todas las que tienen número y no tienen verificación de
  Maily.
- **FR-008**: La constancia DEBE mostrarse dentro del Backoffice, junto a las cédulas, al abrir la revisión, nunca
  antes (no se precarga desde la bandeja): cada lectura queda en la bitácora del servicio.
- **FR-009**: La constancia NO DEBE guardarse en el almacenamiento del navegador ni conservarse después de cerrar la
  revisión, NO DEBE ofrecerse con un enlace que se pueda reenviar y el Backoffice NO DEBE ofrecer un botón propio para
  descargarla.
- **FR-010**: Si lo que llega no es un PDF (por su contenido, no solo por su tipo declarado), NO DEBE mostrarse; se
  avisa que la constancia no se pudo abrir.

**Revisiones**

- **FR-011**: Verificar DEBE pedir una confirmación que nombre a la persona, la carrera o especialidad y el número de
  cédula, y advierta que la verificación de Maily vale en todas las clínicas. Se envían el número y la institución que
  Soporte vio.
- **FR-012**: Rechazar DEBE pedirse en un diálogo que nombre a la persona, la carrera o especialidad y el número de
  cédula (constitución VI), con un motivo obligatorio de 1 a 300 caracteres (sin contar espacios al inicio y al final),
  con contador, y advertir que la persona lo verá y que no debe llevar datos personales. Se envían el número y la
  institución que Soporte vio.
- **FR-013**: Retirar DEBE pedir una confirmación que nombre a la persona y la cédula y advierta que queda sin verificar
  donde no la haya verificado una organización. Solo se ofrece sobre una verificación de Maily.
- **FR-014**: Cada acción DEBE deshabilitarse mientras está en curso, no reintentarse sola, avisar el éxito o el error y
  recargar la revisión y la bandeja.
- **FR-015**: Los rechazos del servicio DEBEN mostrarse con textos propios, sin el mensaje del servidor: la cédula
  cambió (409) con recarga de la revisión; la persona ya no tiene constancia o la cédula ya no tiene número (422 de
  regla de negocio); el motivo inválido en su campo (422 de validación); la persona o la cédula ya no están (404) con
  actualización de la bandeja; sin permiso (403); servicio no disponible o sin conexión con «Reintentar».
- **FR-016**: Retirar solo DEBE ofrecerse dentro de la revisión abierta de una persona de la bandeja. El Backoffice NO
  DEBE ofrecer buscar personas que ya salieron de la bandeja ni mostrar sus revisiones anteriores (Clarifications).

**Configuración, seguridad y textos**

- **FR-017**: La dirección de mailySoft-clinicas DEBE venir de la configuración del ambiente. Sin ella, la sección
  explica que la revisión de cédulas no está disponible en ese ambiente y no hace ninguna consulta. El token de la
  sesión solo DEBE enviarse a esa dirección.
- **FR-018**: NO DEBEN registrarse (consola, registros, reportes de error) nombres, números de cédula, motivos, el
  contenido de la constancia ni identificadores de personas.
- **FR-019**: Los textos DEBEN estar en español en el módulo de mensajes; las pantallas DEBEN cumplir WCAG 2.1 AA (foco
  al abrir y cerrar la revisión y los diálogos, estados en texto además de color) y pasar axe.
- **FR-020**: Al cerrar sesión DEBEN borrarse la bandeja, las revisiones y cualquier constancia en memoria.
- **FR-021**: El «Alcance del producto» de la constitución del Backoffice no incluye revisar cédulas: antes de
  `/speckit-tasks` DEBE aprobarse (Emanuel, avisando a Angel) y aplicarse con `/speckit-constitution` una enmienda
  MINOR que lo agregue, como hizo la 016 con la salud de servicios.

### Key Entities *(include if feature involves data)*

- **Persona pendiente**: una fila de la bandeja: la persona (id y nombre), la clínica donde está activa (para todas las
  operaciones sobre ella), la fecha de su constancia y sus cédulas pendientes.
- **Credencial**: una carrera o especialidad de la persona, con nombre, número de cédula, institución y la verificación
  que vale en la clínica indicada (de Maily o de una organización), si tiene.
- **Constancia**: el PDF de la persona; se lee para mostrarlo y se descarta al cerrar la revisión.
- **Revisión de Maily**: verificada o rechazada (con motivo), sobre el número de cédula que Soporte vio.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Soporte deja verificada una cédula pendiente en menos de 2 minutos desde que abre la bandeja, sin contar
  el tiempo de comparar la constancia, y en 3 acciones o menos (revisar, verificar, confirmar).
- **SC-002**: En el 100 % de las combinaciones de `staff_reviews:read`, `write` y `delete` probadas, la sección y cada
  acción se ofrecen solo con su permiso.
- **SC-003**: Después de cerrar una revisión o la sesión, la constancia no queda en ningún almacenamiento del
  navegador, en la caché de la aplicación ni en una dirección `blob:` vigente.
- **SC-004**: Ninguna cédula queda verificada o rechazada con un número o una institución distintos de los que Soporte
  vio: el caso del 409 se prueba en cada acción.
- **SC-005**: La bandeja y la revisión pasan axe sin violaciones en sus estados de carga, vacío, error y éxito, y se
  usan completas con teclado.
- **SC-006**: Una persona a la que se le revisaron todas sus cédulas pendientes ya no aparece al cerrar su revisión.

## Assumptions

- El contrato es el de la feature 015 de mailySoft-clinicas (aprobado el 1-dic, sin implementar); mientras no exista,
  la feature se construye y se prueba con dobles de red de ese contrato, como las features anteriores.
- El Backoffice llama directo a mailySoft-clinicas con el token de la sesión (respuesta provisional a la pregunta 23,
  de Angel). El audience de Auth0 del Backoffice y el de mailySoft-clinicas coinciden en local (comprobado el 1-dic sin
  imprimir valores); en cada ambiente hay que confirmarlo.
- El permiso `staff_reviews` (read, write y delete) ya existe en Azure para el rol Support (lo dio de alta Emanuel el
  30-nov); el Backoffice solo lee los permisos, como siempre, de la API de usuarios.
- El `user_id` de mailySoft-clinicas es el id del usuario de la plataforma, el mismo que el Backoffice ya conoce de
  quien opera: así se sabe si alguien está por revisar sus propias cédulas.
- Las operaciones sobre una persona usan la clínica que trae su fila de la bandeja; Soporte no elige clínica.
- Soporte compara a ojo: la revisión muestra los datos y la constancia, no compara nada por sí sola.
- No hay notificaciones: la doctora ve el resultado en «Mi perfil» (N4).

## Dependencies

- **mailySoft-clinicas 015** implementada y desplegada (después del V31 de mailySoft-DB) para probar contra el servicio
  real; antes de guardar constancias reales, la identidad administrada y el contenedor privado del almacenamiento
  (pregunta 26, Angel), y el aviso de privacidad (pregunta 31).
- **CORS** de mailySoft-clinicas con el origen del Backoffice en cada ambiente (en desarrollo, un intermediario del
  mismo origen, como con las demás APIs).
- **Content Security Policy** del despliegue: permitir mostrar la constancia dentro de la página (ver el plan).
- **Enmienda de la constitución del Backoffice** (FR-021): la aprueba Emanuel y avisa a Angel.
- **Cambio al contrato 015**: que la revisión reciba y compare la institución además del número (Clarifications). La
  forma exacta del campo la fija la 015; esta feature se ajusta a ella.
- **Feature posterior** (antes de producción): el historial de revisiones de Maily en mailySoft-clinicas y en el
  Backoffice, para corregir revisiones de personas que ya salieron de la bandeja.

## Out of Scope

- El historial de revisiones de Maily y retirar o corregir una revisión fuera de la revisión abierta (feature
  posterior, Clarifications).
- Buscar a una persona que no está en la bandeja, verificar a doctores de plan Empresarial o resolver conflictos de
  cédula duplicada (N8): el contrato 015 no da a Soporte cómo encontrarlos.
- La revisión del Owner o el ClinicAdmin en plan Empresarial (frontend 044).
- Notificaciones a la doctora, validación automática con la SEP y la foto de la persona.
- Cualquier cambio en mailySoft-clinicas o en mailySoft-usuarios.
