# Mass Messaging App (Django REST + React + Postgres + gowa)

Aplicación de mensajería masiva conectada a `gowa`, con:
- Login JWT.
- Gestión de contactos (crear, editar, listar paginado, seleccionar, carga masiva por Excel y upsert por Excel).
- Creación de mensajes/campañas con texto, imagen y link.
- Programación por rango (`start_at`/`end_at`) con distribución aleatoria.
- Envío progresivo (scheduler) evitando disparo masivo inmediato.

## Endpoints gowa usados

Basado en `go-whatsapp-web-multidevice/docs/openapi.yaml`:
- `POST /send/message` con `phone`, `message`.
- `POST /send/link` con `phone`, `link`, `caption`.
- `POST /send/image` con `phone`, `caption`, `image`.

Autenticación y scoping:
- Basic Auth por `GOWA_BASIC_AUTH` (`usuario:clave`).
- `X-Device-Id` opcional por `GOWA_DEVICE_ID`.

## Modo de despliegue y planes

Variable clave:
- `DEPLOYMENT_MODE=local|service`

Comportamiento implementado:
- `local`: login activo y sin límites de plan.
- `service`: login activo y plan mensual configurable (`MONTHLY_PRICE_USD`), con free tier:
  - `FREE_TIER_CONTACT_LIMIT` (default 100)
  - `FREE_TIER_SCHEDULE_LIMIT` (default 3 por mes)
  - Si `FREE_TIER_UNLIMITED=true`, la capa free queda ilimitada.

## Estructura

- `backend/`: Django REST + scheduler.
- `frontend/`: React (Vite).
- `docker-compose.app.yml`: stack completo app + postgres + gowa.
- `.env`: configuración activa.

## Ejecución (compose único en raíz)

1. Ajustar `mass_messaging_app/.env` y `go-whatsapp-web-multidevice/src/.env` si lo necesitas.
2. Desde la raíz del workspace (`d:\DAVID\Mensajes_masivos`) levantar:
   - `docker compose up -d --build`
4. URLs:
   - Frontend: `http://localhost:5173`
   - Backend API: `http://localhost:8000/api`
   - gowa: `http://localhost:3000`

Credenciales iniciales backend:
- usuario: `admin`
- clave: `admin12345`

## Formato Excel para contactos

Usa primera fila como encabezado.
Columnas esperadas:
- `name` o `nombre`
- `phone` o `telefono` / `teléfono` / `celular`
- `notes` o `nota` / `notas` (opcional)

## Alternativa (compose app interno)

Si prefieres usar el compose dentro de `mass_messaging_app/`:
- `docker compose -f mass_messaging_app/docker-compose.app.yml up -d --build`
