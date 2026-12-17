<table>
<colgroup>
<col style="width: 100%" />
</colgroup>
<thead>
<tr>
<th>Especificación requisitos v0.6</th>
</tr>
</thead>
<tbody>
<tr>
<td>DCSTrader</td>
</tr>
<tr>
<td style="text-align: center;"></td>
</tr>
<tr>
<td><table>
<colgroup>
<col style="width: 46%" />
<col style="width: 53%" />
</colgroup>
<thead>
<tr>
<th></th>
<th style="text-align: right;">Thursday, 17' 17e 'December' 17e
'2026</th>
</tr>
</thead>
<tbody>
</tbody>
</table></td>
</tr>
</tbody>
</table>

**<u>ÍNDICE</u>**

[1 Información del proyecto 3](#información-del-proyecto)

[2 Módulos principales 3](#módulos-principales)

[2.1 Módulo de Registro 3](#módulo-de-registro)

[2.2 Módulo de Login 4](#módulo-de-login)

[2.3 Módulo de Recuperar contraseña 5](#módulo-de-recuperar-contraseña)

[3 Anexo 7](#anexo)

[3.1 Requisitos transversales de seguridad
7](#requisitos-transversales-de-seguridad)

# Información del proyecto

DCSTrader es una herramienta web de registro, seguimiento y análisis de
trading. No es una plataforma de ejecución de órdenes.

- Un usuario puede tener una o varias cuentas de trading.

- Cada cuenta de trading tiene una o varias operaciones.

- Una operación se compone de ejecuciones de entrada y de salida.

Vías de incorporación de operaciones:

- v1: registro manual. El usuario introduce sus operaciones y
  ejecuciones a mano.

- v2 (futuro): importación desde brókeres (IBKR, XTB), que obtiene
  operaciones y ejecuciones abiertas y cerradas.

Existirán diferentes módulos públicos y privados. A los módulos privados
podrán acceder los usuarios logueados que tengan una cuenta activa.

1.  Módulos públicos

    1.  Registro

    2.  Login

    3.  Recuperar contraseña

2.  Módulos privados

    1.  Configuración

    2.  Dashboard

    3.  Operaciones

    4.  Histórico

    5.  Estadísticas

Idiomas: español e inglés.

# Módulos principales

## Módulo de Registro

El sistema deberá disponer de un módulo de registro que permita a los
nuevos usuarios crear una cuenta de acceso a la plataforma mediante una
dirección de correo electrónico y una contraseña.

El módulo deberá contemplar los siguientes requisitos funcionales:

- **Registro de usuario**: El sistema permitirá registrar un usuario
  mediante una dirección de correo electrónico y una contraseña para
  crear una nueva cuenta.

- **Validación del correo electrónico**: Se comprobará que la dirección
  de correo electrónico tenga un formato válido y que no se encuentre
  previamente registrada en el sistema.

- **Validación de contraseña**: La contraseña debe tener entre ocho y
  quince caracteres e incluir al menos una mayúscula, minúscula, número
  y carácter especial.

- **Confirmación de contraseña**: Se solicitará la introducción de la
  contraseña dos veces para evitar errores durante el registro.

- **Mostrar contraseña**: Se permitirá al usuario mostrar la contraseña
  introducida así como la confirmación de la contraseña.

- **Captcha**: El formulario de registro incorporará un mecanismo
  CAPTCHA que permita verificar que la solicitud está siendo realizada
  por una persona y no por un proceso automatizado.

- **Gestión de errores**: El sistema informará al usuario de los
  posibles errores durante el proceso de registro, como direcciones de
  correo no válidas, cuentas ya existentes, contraseñas que no cumplan
  los requisitos o validaciones CAPTCHA incorrectas.

- **Creación de cuenta**: Una vez superadas todas las validaciones, el
  sistema procederá a crear la cuenta de usuario y almacenará las
  credenciales de forma segura.

Los pasos de registro son los siguientes:

1.  Tras el registro, el usuario tendrá un estado ***pendiente***. La
    aplicación envía un correo de confirmación. Al acceder al enlace y
    confirmar su registro, su cuenta pasa a estado ***activo***.

2.  Existen dos tipos de usuario: **trader** y **administrador**. En v1
    no hay funcionalidades de administrador.

## Módulo de Login

El sistema deberá disponer de un módulo de autenticación (login) que
permita a los usuarios activos acceder a la plataforma mediante su
dirección de correo electrónico y contraseña.

El módulo deberá contemplar los siguientes requisitos funcionales:

- **Identificación del usuario**: El sistema solicitará al usuario su
  dirección de correo electrónico y contraseña.

- **Validación de credenciales**: Se comprobará que las credenciales
  introducidas son correctas y que corresponden a una cuenta activa.

- **Captcha**: El formulario de acceso incorporará un mecanismo CAPTCHA
  para verificar que el intento de autenticación procede de una persona
  y prevenir accesos automatizados.

- **Gestión de errores**: En caso de introducir credenciales incorrectas
  o no superar la validación CAPTCHA, el sistema mostrará un mensaje
  informativo sin revelar información sensible sobre la existencia de
  cuentas.

- **Control de acceso**: Una vez verificadas correctamente las
  credenciales y superado el CAPTCHA, el sistema permitirá el acceso a
  la plataforma.

- **Gestión de sesión**: Tras una autenticación satisfactoria, el
  sistema generará y gestionará la sesión del usuario conforme a los
  mecanismos de seguridad establecidos.

- **Protección frente a intentos automatizados**: El sistema deberá
  contemplar mecanismos de protección frente a intentos reiterados de
  acceso no autorizado.

Desde la página de Login existirá un enlace que permite a un usuario
recuperar una contraseña.

Boceto de la página de Login:

<img src="media/image1.png" style="width:2.86503in;height:3.11304in" />

## Módulo de Recuperar contraseña

El sistema deberá disponer de un módulo que permita a un usuario
recuperar una contraseña.

El módulo deberá contemplar los siguientes requisitos funcionales:

- **Identificación del usuario**: El sistema solicitará al usuario su
  dirección de correo electrónico. El sistema enviará un correo
  electrónico con un enlace de validación. El proceso es similar al del
  registro aunque en este caso se accederá a una página donde el usuario
  introducirá su contraseña antigua y la nueva contraseña.

- **Captcha**: El formulario de recuperar contraseña incorporará un
  mecanismo CAPTCHA para verificar que el intento de autenticación
  procede de una persona y prevenir accesos automatizados.

- **Gestión de errores**: En caso de introducir credenciales incorrectas
  o no superar la validación CAPTCHA, el sistema mostrará un mensaje
  informativo sin revelar información sensible sobre la existencia de
  cuentas.

El formulario de introducción de la nueva contraseña tendrá los
siguientes requisitos funcionales:

- **Introducción de la nueva contraseña**: La nueva contraseña deberá
  cumplir los requisitos definidos.

- **Confirmación de contraseña**: Se solicitará la introducción de la
  contraseña dos veces para evitar errores durante el cambio de
  contraseña.

- **Mostrar contraseña**: Se permitirá al usuario mostrar cada una de
  las contraseñas introducidas (la antigua, la nueva y la confirmación
  de la nueva contraseña).

- **Validación de credenciales**: Se comprobará que las credenciales
  introducidas son correctas y que corresponden a una cuenta activa y
  que el código de enlace se corresponde con la dirección de correo del
  usuario.

# Anexo

## Requisitos transversales de seguridad

- **Almacenamiento seguro de contraseñas**: Las contraseñas nunca
  deberán almacenarse en texto plano ni mediante mecanismos de cifrado
  reversible. Deberán almacenarse utilizando algoritmos de hash
  específicamente diseñados para la protección de contraseñas, con sal
  única por contraseña y parámetros de coste adecuados, como Argon2id,
  bcrypt o scrypt. Se deberán utilizar configuraciones actualizadas y
  consideradas seguras.

- **Comunicaciones seguras**: Todas las comunicaciones entre el
  navegador y la plataforma deberán realizarse mediante HTTPS,
  utilizando versiones seguras y actualizadas del protocolo TLS (TLS 1.2
  o superior). No se permitirá la transmisión de credenciales,
  información personal ni datos sensibles mediante conexiones HTTP sin
  cifrar. Se deberá implementar la redirección automática de HTTP a
  HTTPS y configurar HSTS (HTTP Strict Transport Security).

- **Requisitos de seguridad OWASP Top 10 Web y OWASP API Security Top
  10:**

  - La plataforma deberá implementar las medidas de seguridad necesarias
    para prevenir, detectar y mitigar los riesgos identificados en las
    versiones vigentes de los documentos OWASP Top 10 Web Application
    Security Risks y OWASP API Security Top 10, en función de las
    características y funcionalidades de la solución.

  - El cumplimiento de estos requisitos deberá verificarse mediante
    pruebas de seguridad específicas, antes de la puesta en producción y
    periódicamente durante el ciclo de vida de la plataforma.

- **Validación de CAPTCHA en servidor**: Todos los mecanismos CAPTCHA
  implementados en la plataforma deberán validarse obligatoriamente en
  el servidor, mediante la verificación de la respuesta con el proveedor
  del servicio CAPTCHA. No será suficiente con realizar la validación
  exclusivamente en el navegador (lado cliente).

El servidor deberá comprobar la validez del token recibido antes de
ejecutar la operación protegida, rechazando las peticiones que no
incluyan un token válido, que haya expirado o que ya haya sido
utilizado, cuando el proveedor lo permita.

- **Protección contra fuerza bruta**: implementar mecanismos de
  limitación de intentos de autenticación (rate limiting) y medidas de
  protección frente a ataques de fuerza bruta y credential stuffing.

- **Gestión de sesiones**: utilizar identificadores de sesión seguros,
  proteger las cookies mediante los atributos Secure, HttpOnly y
  SameSite, y establecer tiempos de expiración adecuados.
