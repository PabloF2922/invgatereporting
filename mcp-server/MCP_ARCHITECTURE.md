# Arquitectura MCP Server - InvGate Reporting

_Actualizado: 2026-04-28_

## 🎯 Objetivo

MCP Server que expone operaciones de InvGate para:
- Consultar y registrar timetracking (horas trabajadas)
- Ver detalles de tickets
- Usar IA para mejorar comentarios de timetracking

---

## 🏗️ Arquitectura

```
┌─────────────────────────────────────────────────────────┐
│                    Clientes MCP                         │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐ │
│  │  VS Code     │  │  Teams Bot   │  │  Web App     │ │
│  │  Copilot     │  │  ✅ activo   │  │  (futuro)    │ │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘ │
└─────────┼──────────────────┼──────────────────┼─────────┘
          │                  │                  │
          └──────────────────┼──────────────────┘
                             ↓
                    ┌────────────────────────────────┐
                    │           MCP Server           │
                    │  stdio (local) · HTTP/SSE (red)│
                    └────────────────┬───────────────┘
                             │
          ┌──────────────────┼──────────────────┐
          ↓                  ↓                  ↓
    ┌──────────┐      ┌──────────┐      ┌──────────┐
    │  Tools   │      │  Queries │      │ InvGate  │
    │  Layer   │─────→│  Scripts │─────→│   API    │
    └──────────┘      └──────────┘      └──────────┘
```

---

## 🛠️ Tools del MCP Server (implementados)

### **1. invgate_get_my_timetracking**
**Propósito**: Ver horas registradas en un rango de fechas

**Parámetros**:
- `from` (string, requerido): Fecha desde "YYYY-MM-DD"
- `to` (string, requerido): Fecha hasta "YYYY-MM-DD" (puede ser igual a `from`)
- `category_id` (number, opcional): Filtrar por categoría

**Archivo**: `tools/get_my_timetracking.js`

---

### **2. invgate_get_ticket**
**Propósito**: Ver detalles de un ticket específico

**Parámetros**:
- `ticket_id` (number, requerido): Número de ticket

**Archivo**: `tools/get_ticket.js`

---

### **3. invgate_post_timetracking**
**Propósito**: Registrar horas trabajadas en un ticket

**Parámetros**:
- `ticket_id` (number, requerido)
- `category_id` (number, requerido): Ver `invgate_get_categories` para IDs
- `from` (string, requerido): "YYYY-MM-DD HH:MM"
- `to` (string, requerido): "YYYY-MM-DD HH:MM"
- `comment` (string, requerido)

**Archivo**: `tools/post_timetracking.js`

---

### **4. invgate_get_categories**
**Propósito**: Listar categorías disponibles para timetracking (29 categorías desde la API real)

**Parámetros**: Ninguno

**Fuente**: API `timetracking.attributes.category`, con fallback a `config.json`

**Archivo**: `tools/get_categories.js`

---

### **5. invgate_suggest_comment**
**Propósito**: Sugerir un comentario mejorado para un registro de timetracking usando IA (GPT-4o-mini)

**Parámetros**:
- `ticket_id` (number, requerido): Para obtener contexto del ticket
- `text` (string, requerido): Texto rough del usuario

**Proceso**:
1. Lee el system prompt desde `shared/system-prompt.txt`
2. Obtiene el título/descripción del ticket desde la API
3. Llama a OpenAI `gpt-4o-mini` con contexto del ticket + texto rough
4. Devuelve el comentario mejorado

**Archivo**: `tools/suggest_comment.js`

---

## 🤖 Agente IA - Mejora de Comentarios

- Modelo: `gpt-4o-mini` via OpenAI API
- System prompt configurable: `shared/system-prompt.txt` (editá ese archivo para cambiar el comportamiento)
- Requiere `OPENAI_API_KEY` en `mcp-server/.env`

**Ejemplo**:

| Usuario escribe | IA sugiere |
|---|---|
| `"trabajo en el ticket de postgres"` | `"Revisión y optimización de instancia PostgreSQL"` |
| `"arregle bug sql"` | `"Corrección de bug en stored procedure: optimización de JOIN"` |

---

## � Reglas de Desarrollo de Tools MCP

### ⚠️ SIEMPRE revisar `queries/` antes de implementar un tool nuevo

Antes de explorar cualquier endpoint de la API o asumir que algo no es posible, **revisar todos los scripts en `queries/`**. Muchos endpoints y patrones ya fueron descubiertos y documentados ahí.

Scripts clave a revisar:

| Archivo | Qué resuelve |
|---|---|
| `get_sla_overdue.js` | OLAP, paginación, filtros, join=categories, join=users, creation_time dayId |
| `get_tickets_by_date.js` | OLAP cross-helpdesk sin filtro de agente |
| `get_open_tickets_on_date.js` | OLAP tickets abiertos en una fecha |
| `get_ticket.js` | API regular `incidents?ids=[]` |
| `get_ticket_comments.js` | Exploración de endpoints de comentarios |
| `get_ticket_with_comments.js` | Exploración de comentarios vía API regular |
| `get_ticket_replies_olap.js` | Exploración de replies vía OLAP |
| `get_my_tickets.js` | `incidents.by.agent?id=X` |
| `get_helpdesk_agents.js` | `helpdesks`, `helpdesksandlevels` |
| `post_timetracking.js` | POST timetracking con compensación UTC-3 |
| `search_tickets.js` | Búsqueda OLAP por texto |

### ⚠️ Errores comunes de desarrollo — no repetir

| Error | Causa | Fix |
|---|---|---|
| `SyntaxError: Illegal return statement` al arrancar server | `replace_string_in_file` parcial dejó código duplicado fuera de función — el `oldString` no abarcó el `}` de cierre | Leer el archivo completo con `read_file`, identificar el bloque duplicado huérfano, eliminarlo con un reemplazo que lo incluya todo hasta el `}` final |
| MCP calls fallan con "Process exited with code 1" | El server tiene SyntaxError (ver arriba) | Ejecutar `node server.js` manualmente para ver el error exacto antes de usar el MCP desde VS Code |
| VS Code Copilot no ve cambios en los tools | El MCP server en VS Code no se recarga automáticamente | `Ctrl+Shift+P` → `MCP: List Servers` → `invgate-reporting` → Restart |

**Regla**: Siempre que se modifique un tool, correr `node server.js` brevemente para verificar que no hay errores de sintaxis, antes de hacer calls desde VS Code.

### Reglas adicionales

1. **Comentarios en los tickets**: Endpoint funcional: `GET api/v1/incident.comment?request_id=<id>`. Devuelve array con `id`, `author_id`, `message` (HTML), `created_at` (Unix), `customer_visible`, `is_solution`. Ya integrado en `tools/get_ticket.js` (parámetro `include_comments`, default true). Los scripts `get_ticket_comments.js`, `get_ticket_with_comments.js` y `get_ticket_replies_olap.js` exploran otros endpoints que no funcionan — ignorarlos.

2. **IDs de helpdesk en OLAP vs API regular**:
   - Mesa de Servicio: OLAP=12, API=11
   - DBA: OLAP=5, API=4
   - Infraestructura: OLAP=7, API=6
   - Telecomunicaciones: OLAP=3, API=2

3. **creation_time en OLAP**: Es un ID de día. ID 1 = 2010-01-01. Calcular con `Math.round((new Date(fecha) - new Date('2010-01-01')) / 86400000) + 1`.

4. **Joins útiles en OLAP**: `join=requests_details` (título del ticket), `join=users` (nombre del agente), `join=categories` (nombre de categoría completo y por niveles).

6. **Modos de transporte del server**:
   - **stdio** (default, sin `MCP_PORT`): VS Code lanza el proceso como hijo. `node server.js`
   - **HTTP/SSE** (con `MCP_PORT`): escucha en puerto, cualquier cliente puede conectarse. `MCP_PORT=3100 node server.js`
   - Endpoints HTTP: `GET /sse` (stream SSE), `POST /message?sessionId=X` (requests), `GET /health` (estado)
   - En `.vscode/mcp.json`: usar `"type": "stdio"` para local, `"type": "sse", "url": "http://host:3100/sse"` para remoto

7. **Feature flag `ENABLE_TIMETRACKING`** (en `.env`):
   - `true` (default): expone todos los tools, incluyendo los personales de carga de horas
   - `false`: oculta `invgate_get_my_timetracking`, `invgate_post_timetracking` y `invgate_suggest_comment`
   - Usar `false` en servidores compartidos/públicos donde otros usuarios no deben ver ni cargar horas de otra persona
   - Tools que **siempre están disponibles** independientemente del flag: `invgate_get_ticket`, `invgate_get_categories`, `invgate_get_sla_report`, `invgate_get_risky_tickets`

8. **Múltiples filtros `eq` en OLAP no se acumulan** (devuelven 0 resultados). Usar `filter=campo,in,val1|val2` para múltiples valores (aunque puede devolver solo el primero; preferir consultas individuales o filtros de rango).

---

## �🔐 Seguridad

- User ID hardcodeado en `config.json` (MVP, un solo usuario)
- Solo puede ver/modificar sus propias horas
- Fechas futuras rechazadas
- Credenciales en `.env`, nunca en código

---

## 📁 Estructura de Archivos

```
InvgateReporting/
├── mcp-server/
│   ├── server.js              # Servidor MCP principal (stdio + HTTP/SSE según MCP_PORT)
│   ├── config.json            # user_id, user_name, categorías (fallback)
│   ├── package.json           # type: module (ES modules)
│   ├── .env                   # INV_USER, INV_PASS, INV_BASE_URL, OPENAI_API_KEY
│   ├── MCP_ARCHITECTURE.md    # Este archivo
│   │
│   ├── tools/                 # Un archivo por tool MCP
│   │   ├── get_my_timetracking.js
│   │   ├── get_ticket.js
│   │   ├── post_timetracking.js
│   │   ├── get_categories.js
│   │   └── suggest_comment.js
│   │
│   └── utils/
│       ├── apiClient.js       # Cliente HTTP para InvGate API (axios, ES module)
│       └── validators.js      # Validaciones comunes (fechas, etc.)
│
├── teams-bot/                 # Bot para Microsoft Teams (CommonJS)
│   ├── index.js               # Express server, puerto 3978
│   ├── bot.js                 # Lógica del bot (ActivityHandler)
│   ├── apiClient.js           # Cliente HTTP (CommonJS, carga .env del mcp-server)
│   └── commands/
│       ├── mis-horas.js
│       ├── categorias.js
│       ├── registrar-horas.js
│       └── sugerir.js         # Usa GPT-4o-mini + shared/system-prompt.txt
│
├── shared/
│   └── system-prompt.txt      # System prompt de IA (editá acá para cambiar comportamiento)
│
├── queries/                   # Scripts ad-hoc para consultas a la API
├── scratch/                   # Scripts temporales / propuestas / análisis
├── output/                    # JSONs guardados de consultas
├── lib/                       # Scheduler original (index.js)
└── README.md                  # Documentación del scheduler original
```

---

## 🚀 Cómo correr

```bash
# MCP Server (para VS Code Copilot)
cd mcp-server
node server.js

# Teams Bot
cd teams-bot
node index.js   # corre en http://localhost:3978
```

Para el MCP Inspector (testing):
```bash
npx @modelcontextprotocol/inspector node mcp-server/server.js
# abre http://localhost:6274
```

### **Registrar horas con mejora de comentario**:
```
Usuario: "Registra 3 horas en ticket 79175 categoria 5, estuve trabajando en n8n"

Copilot → MCP Tool: invgate_post_timetracking
  ticket_id: 79175
  category_id: 5
  from: "2026-04-24 09:00"  // Copilot calcula
  to: "2026-04-24 12:00"
  comment: "estuve trabajando en n8n"
  improve_comment: true

MCP → Agente IA mejora comentario:
"Desarrollo e implementación de workflows en n8n para automatización"

MCP → Script → InvGate API

Respuesta:
✅ Registradas 3 horas en ticket #79175
Comentario mejorado: "Desarrollo e implementación de workflows en n8n..."
```

---

## 📋 Checklist de Implementación

### **Fase 1: Setup Básico** (Esta sesión)
- [ ] Crear estructura de carpetas `mcp-server/`
- [ ] `package.json` con dependencias MCP SDK
- [ ] `server.js` básico con registro de tools
- [ ] `config.json` con user_id hardcoded

### **Fase 2: Tools Core** (Esta sesión)
- [ ] Tool: `invgate_get_my_timetracking`
- [ ] Tool: `invgate_get_ticket`
- [ ] Tool: `invgate_post_timetracking`
- [ ] Tool: `invgate_get_categories`
- [ ] Utils: `apiClient.js` (wrapper de axios)
- [ ] Utils: `validators.js`

### **Fase 3: Agente IA** (Esta sesión)
- [ ] `commentImprover.js` con prompts
- [ ] Integración en `post_timetracking`
- [ ] Testing de mejora de comentarios

### **Fase 4: Configuración VS Code** (Esta sesión)
- [ ] Iniciar servidor MCP
- [ ] Configurar en VS Code Copilot
- [ ] Probar con prompts reales

### **Fase 5: Tool Adicional** (Opcional hoy)
- [ ] Tool: `invgate_update_timetracking`
- [ ] Script: `queries/update_timetracking.js`

---

## 🎯 Resultado Final

Al terminar esta sesión podrás:

```
# En VS Code con Copilot
"¿Cuántas horas trabajé ayer?"
"Muéstrame el ticket 79175"
"Registra 3 horas hoy en ticket 80883 categoría 5, trabajé en documentación"
→ Copilot usa el MCP Server para hacer todo automáticamente
```

---

**Próximos pasos** (futuro):
- Bot de Teams que use este mismo MCP Server
- Web app con agente embebido
- Más tools (reportes, búsquedas, etc.)

---

**Fecha**: 24 de abril de 2026  
**Versión**: 1.0 - MVP
