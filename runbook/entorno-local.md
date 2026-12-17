# Entorno local

    cp .env.example .env
    docker compose up -d
    docker compose ps

Verificación: el contenedor de base de datos aparece `healthy` y la aplicación
solo arranca cuando la base acepta conexiones.

- El código es el mismo en todos los entornos; solo cambia la configuración.
- Sin valores por defecto inseguros: si falta configuración, la aplicación falla
  al arrancar en lugar de arrancar a medias.
