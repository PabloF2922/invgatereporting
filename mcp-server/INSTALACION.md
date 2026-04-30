---
marp: true
theme: default
paginate: true
style: |
  section {
    font-family: 'Segoe UI', sans-serif;
    font-size: 22px;
  }
  h1 { color: #0078d4; }
  h2 { color: #005a9e; border-bottom: 2px solid #0078d4; padding-bottom: 6px; }
  code { background: #f0f0f0; padding: 2px 6px; border-radius: 4px; }
  pre { background: #1e1e1e; color: #d4d4d4; border-radius: 8px; }
  .highlight { background: #fff3cd; border-left: 4px solid #ffc107; padding: 8px 12px; }
  table { font-size: 18px; }
---

# 🚀 InvGate MCP Server
## Guía de Instalación en Servidor

**Versión:** 1.0  
**Stack:** Node.js 20+ · ES Modules · stdio / HTTP+SSE  
**Autor:** Pablo Fernandez

---

## ¿Qué se despliega?

El server soporta **dos modos de transporte**:

**Modo stdio** (default — local):
```
VS Code Copilot
     ↕ stdin/stdout (proceso hijo)
  node server.js
     ↕ HTTPS
  API InvGate
```

**Modo HTTP/SSE** (servidor compartido — nuevo):
```
VS Code / cualquier cliente MCP
     ↕ HTTP+SSE  http://servidor:3100/sse
  node server.js  (MCP_PORT=3100)
     ↕ HTTPS
  API InvGate
```

| Modo | Cuándo usarlo |
|---|---|
| **stdio** | Uso personal, VS Code en la misma máquina |
| **HTTP/SSE** | Servidor centralizado, múltiples usuarios, Teams Bot |

---

## Archivos necesarios

Solo necesitás esta carpeta del repositorio:

```
mcp-server/
├── server.js          ← punto de entrada
├── package.json
├── config.json        ← configurar por usuario
├── .env               ← credenciales (NO subir a git)
├── tools/
│   ├── get_my_timetracking.js
│   ├── get_ticket.js
│   ├── post_timetracking.js
│   ├── get_categories.js
│   ├── suggest_comment.js
│   ├── get_sla_report.js
│   └── get_risky_tickets.js
└── utils/
    ├── apiClient.js
    └── validators.js
```

> **NO necesitás** `queries/`, `output/`, `teams-bot/`, `shared/`, ni el resto del repositorio.

---

## Prerrequisitos

| Requisito | Versión mínima | Verificar |
|---|---|---|
| Node.js | 20.x LTS | `node --version` |
| npm | 10.x | `npm --version` |
| Acceso a red | InvGate + OpenAI | ping al dominio |

### Instalar Node.js (si no está)

**Windows:**
```powershell
winget install OpenJS.NodeJS.LTS
```

**Linux/Ubuntu:**
```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs
```

---

## Paso 1 — Copiar los archivos

Copiar solo la carpeta `mcp-server/` al servidor destino:

```bash
# Opción A: clonar repo completo y quedarse solo con mcp-server/
git clone <repo-url>
cp -r InvgateReporting/mcp-server /opt/invgate-mcp

# Opción B: copiar directamente (desde Windows)
xcopy /E /I "mcp-server" "C:\invgate-mcp"
```

---

## Paso 2 — Instalar dependencias

```bash
cd /opt/invgate-mcp   # o la ruta donde copiaste
npm install
```

Esto instala:
- `@modelcontextprotocol/sdk` — protocolo MCP
- `axios` — cliente HTTP para InvGate
- `dotenv` — carga de variables de entorno
- `openai` — mejora de comentarios con GPT

> ⚠️ La carpeta `node_modules/` se genera localmente. **No copiarla entre máquinas.**

---

## Paso 3 — Crear el archivo `.env`

Crear `mcp-server/.env` con las credenciales:

```env
# Credenciales InvGate
INV_BASE_URL=https://geocom.sd.cloud.invgate.net
INV_USER=admpowerbi
INV_PASS=OBTtzWxyCYvU57UuDuflQhSQ

# OpenAI (para invgate_suggest_comment)
OPENAI_API_KEY=sk-...tu-clave-aqui...

# Puerto HTTP/SSE (omitir para modo stdio)
# MCP_PORT=3100

# Habilitar tools personales de timetracking
# true  → expone get_my_timetracking, post_timetracking, suggest_comment (default)
# false → oculta esos tools (recomendado en servidores compartidos)
ENABLE_TIMETRACKING=true
```

> 🔒 Este archivo **nunca debe subirse a git**. Verificar que `.env` esté en `.gitignore`.

**Configuración recomendada según escenario:**

| Variable | Uso personal (local) | Servidor compartido |
|---|---|---|
| `MCP_PORT` | no definir | `3100` (o el que corresponda) |
| `ENABLE_TIMETRACKING` | `true` | `false` |

---

## Paso 4 — Configurar `config.json`

Editar `mcp-server/config.json` para el usuario que usará el server:

```json
{
  "user_id": 14,
  "user_name": "Pablo Fernandez",
  "team_id": 5,
  "max_hours_per_day": 12,
  "timezone": "America/Montevideo",
  "default_category_id": 5
}
```

| Campo | Descripción |
|---|---|
| `user_id` | ID del usuario en InvGate (ver perfil) |
| `user_name` | Nombre para mostrar |
| `team_id` | ID del helpdesk/equipo |
| `timezone` | Zona horaria para compensar UTC |

---

## Paso 5 — Verificar que arranca

```bash
cd /opt/invgate-mcp
node server.js
```

**Modo stdio** (default):
```bash
node server.js
```
Salida esperada:
```
InvGate Reporting MCP Server running on stdio
User: Pablo Fernandez (ID: 14)
```

**Modo HTTP/SSE** (servidor compartido):
```bash
# Linux / Mac
MCP_PORT=3100 node server.js

# Windows PowerShell
$env:MCP_PORT=3100 ; node server.js

# o con npm
npm run http
```
Salida esperada:
```
InvGate MCP Server running on HTTP port 3100
User: Pablo Fernandez (ID: 14)
  SSE:    http://localhost:3100/sse
  Health: http://localhost:3100/health
```

Verificar que responde:
```bash
curl http://localhost:3100/health
# { "status": "ok", "user": "Pablo Fernandez", ... }
```

Si hay error, los más comunes son:

| Error | Causa | Fix |
|---|---|---|
| `Cannot find module` | Falta `npm install` | Ejecutar `npm install` |
| `ENOTFOUND` | Sin acceso a InvGate | Verificar red/VPN |
| `SyntaxError` | Archivo .js malformado | Ver qué archivo falla en el stack trace |
| `EADDRINUSE` | Puerto 3100 ocupado | Cambiar `MCP_PORT` o matar el proceso anterior |

> En modo stdio presionar `Ctrl+C` para salir. En modo HTTP el proceso queda corriendo hasta que se detenga manualmente o via systemd.

---

## Paso 6 — Conectar con VS Code Copilot

Crear `.vscode/mcp.json` en la raíz del workspace de VS Code:

**Opción A — stdio (local, recomendado para uso personal):**
```json
{
  "servers": {
    "invgate-reporting": {
      "type": "stdio",
      "command": "node",
      "args": ["${workspaceFolder}/mcp-server/server.js"]
    }
  }
}
```

**Opción B — HTTP/SSE (servidor remoto o compartido):**
```json
{
  "servers": {
    "invgate-reporting": {
      "type": "sse",
      "url": "http://mi-servidor:3100/sse"
    }
  }
}
```

**Ambos a la vez** (el que está disponible gana):
```json
{
  "servers": {
    "invgate-reporting": {
      "type": "stdio",
      "command": "node",
      "args": ["${workspaceFolder}/mcp-server/server.js"]
    },
    "invgate-reporting-http": {
      "type": "sse",
      "url": "http://localhost:3100/sse"
    }
  }
}
```

---

## Paso 6b — Activar en VS Code

1. Abrir VS Code con el workspace
2. `Ctrl+Shift+P` → **MCP: List Servers**
3. Seleccionar `invgate-reporting`
4. Hacer click en **Start** (o **Restart** si ya estaba)
5. Verificar que aparezca ✅ verde

Para probar desde Copilot Chat (modo Agent):
```
@copilot ¿Cuántas horas cargué hoy?
```

---

## Instalar como servicio (opcional — Linux)

Para que arranque automáticamente con el sistema:

```bash
# Crear servicio systemd
sudo nano /etc/systemd/system/invgate-mcp.service
```

```ini
[Unit]
Description=InvGate MCP Server
After=network.target

[Service]
Type=simple
User=pablo
WorkingDirectory=/opt/invgate-mcp
ExecStart=/usr/bin/node server.js
Restart=on-failure
Environment=NODE_ENV=production

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl enable invgate-mcp
sudo systemctl start invgate-mcp
```

> Con modo HTTP/SSE el servicio systemd tiene pleno sentido — el proceso escucha en el puerto configurado y cualquier cliente puede conectarse. Agregar `Environment=MCP_PORT=3100` en la sección `[Service]`.

---

## Actualizar el server

Cuando hay cambios en los tools:

```bash
cd /opt/invgate-mcp
git pull   # si usás git
# o copiar los archivos nuevos manualmente

# Reiniciar en VS Code:
# Ctrl+Shift+P → MCP: List Servers → Restart
```

> No hace falta `npm install` salvo que cambie `package.json`.

---

## Tools disponibles

| Tool | Descripción |
|---|---|
| `invgate_get_my_timetracking` | Ver horas registradas por fecha |
| `invgate_get_ticket` | Detalles + comentarios de un ticket |
| `invgate_post_timetracking` | Registrar horas en un ticket |
| `invgate_get_categories` | Listar categorías disponibles |
| `invgate_suggest_comment` | Mejorar comentario con GPT-4o-mini |
| `invgate_get_sla_report` | Reporte SLA primera respuesta por helpdesk |
| `invgate_get_risky_tickets` | Tickets abiertos sin actividad reciente |

---

## Resumen rápido

```bash
# 1. Copiar carpeta mcp-server/
# 2. Instalar dependencias
npm install

# 3. Crear .env con credenciales
# 4. Editar config.json con tu user_id

# 5a. Verificar modo stdio
node server.js

# 5b. Verificar modo HTTP
MCP_PORT=3100 node server.js
curl http://localhost:3100/health

# 6. Configurar .vscode/mcp.json
# 7. Ctrl+Shift+P → MCP: List Servers → Start
```

**¿Problemas?** → Ejecutar `node server.js` directamente para ver el error exacto antes de intentar desde VS Code.
