# Glosario del proyecto

> Vocabulario del dominio (R-5). Única fuente. Creado en la Fase 1 de MOD-001 a
> partir de `docs/inputs/requirements-specification-v0-6.md`; ampliado en la
> Fase 1 de MOD-002 (§2.2).

- **DCSTrader**: herramienta web de registro, seguimiento y análisis de trading.
  No es una plataforma de ejecución de órdenes. (Fuente: §1.)
- **Usuario**: persona con una cuenta de acceso a la plataforma.
- **Cuenta de usuario**: cuenta de acceso a la plataforma, identificada por una
  dirección de correo electrónico y una contraseña. (En el documento aparece como
  «cuenta de acceso», «cuenta de usuario» o «cuenta»; se unifica como «cuenta de
  usuario» para distinguirla de «cuenta de trading».)
- **Cuenta de trading**: cuenta asociada a un usuario que contiene una o varias
  operaciones. Un usuario puede tener una o varias. (Fuente: §1.) No se confunde
  con «cuenta de usuario».
- **Operación**: registro de trading compuesto por ejecuciones de entrada y de
  salida. (Fuente: §1.)
- **Ejecución**: componente de una operación; puede ser de entrada o de salida.
  (Fuente: §1.)
- **Trader**: tipo de usuario. (Fuente: §2.1.)
- **Administrador**: tipo de usuario; en v1 no existen funcionalidades de
  administrador. (Fuente: §2.1.)
- **Cuenta pendiente**: estado de la cuenta de usuario tras el registro, antes de
  confirmar el correo de confirmación. (Fuente: §2.1.)
- **Cuenta activa**: estado de la cuenta de usuario al confirmar el registro
  mediante el enlace del correo; condición para acceder a los módulos privados.
  (Fuente: §1, §2.1.)
- **Módulo público**: módulo accesible sin autenticación: Registro, Login y
  Recuperar contraseña. (Fuente: §1.)
- **Módulo privado**: módulo accesible solo por usuarios logueados con cuenta
  activa: Configuración, Dashboard, Operaciones, Histórico y Estadísticas.
  (Fuente: §1.)
- **Módulo de Login**: módulo público de autenticación por correo electrónico y
  contraseña. En la entrada aparece como «módulo de autenticación (login)» y
  «módulo de Login»; se unifica como «Módulo de Login». (Fuente: §2.2.)
- **Credenciales**: par formado por la dirección de correo electrónico y la
  contraseña que el usuario introduce para autenticarse. (Fuente: §2.2.)
- **Sesión**: estado autenticado del usuario tras un login satisfactorio,
  generado y gestionado conforme a RT-6; condición para acceder a los módulos
  privados. En MOD-002 no caduca por tiempo (decisión P-2, dcs, 2026-12-18;
  D-3 de MOD-002). (Fuente: §1, §2.2, §3.1.)
- **Usuario activo**: usuario cuya cuenta de usuario está en estado `activo`;
  único que puede autenticarse en el Módulo de Login. (Fuente: §1, §2.2.)
- **Cierre de sesión (logout)**: acción del usuario autenticado que invalida la
  sesión actual en el servidor y limpia la cookie; en v1 no cierra las sesiones
  en otros dispositivos. (Fuente: decisión P-3 de MOD-002, dcs, 2026-12-18.)
