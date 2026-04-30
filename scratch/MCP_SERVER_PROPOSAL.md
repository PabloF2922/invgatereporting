# Propuesta: MCP Server para InvGate Reporting

## 📋 Resumen Ejecutivo

Crear un **MCP (Model Context Protocol) Server** que exponga las funcionalidades de consulta y registro de timetracking de InvGate de forma segura y controlada para uso interno del equipo.

---

## 🎯 Objetivos

1. **Centralizar el acceso** a las operaciones de InvGate a través de una interfaz unificada
2. **Garantizar seguridad** mediante validación de permisos y aislamiento de datos por usuario
3. **Facilitar el uso** sin necesidad de conocer los scripts subyacentes
4. **Integrar con IA** disponible directamente desde Claude Desktop, VS Code Copilot, etc.
5. **Auditoría completa** de todas las operaciones realizadas

---

## 🏗️ Arquitectura Propuesta

```
InvgateReporting/
├── mcp-server/
│   ├── server.js              # Servidor MCP principal
│   ├── config.json            # Configuración de usuarios y permisos
│   ├── package.json           # Dependencias del servidor MCP
│   ├── tools/                 # Herramientas MCP (cada una un módulo)
│   │   ├── get_my_timetracking.js
│   │   ├── get_my_tickets.js
│   │   ├── post_timetracking.js
│   │   ├── search_my_tickets.js
│   │   ├── get_categories.js
│   │   └── get_ticket_details.js
│   ├── middleware/
│   │   ├── auth.js            # Autenticación y validación de usuario
│   │   ├── permissions.js     # Control de permisos
│   │   └── audit.js           # Logging de auditoría
│   └── utils/
│       ├── apiClient.js       # Cliente reutilizable para API InvGate
│       └── validators.js      # Validaciones comunes
├── lib/                       # Código existente (reutilizable)
├── queries/                   # Scripts existentes (backend del MCP)
└── README_MCP.md              # Documentación de uso
```

---

## 🛠️ Tools (Herramientas) del MCP Server

### **1. Consultas de Timetracking (Solo lectura)**

#### `invgate_get_my_timetracking`
**Descripción**: Obtiene el registro de horas del usuario autenticado

**Parámetros**:
- `from` (string, opcional): Fecha desde (YYYY-MM-DD)
- `to` (string, opcional): Fecha hasta (YYYY-MM-DD)
- `category_id` (number, opcional): Filtrar por categoría

**Seguridad**:
- ✓ Solo puede ver sus propias horas
- ✓ user_id se obtiene del contexto de autenticación

**Ejemplo de uso**:
```
"Muéstrame mis horas de esta semana"
"¿Cuántas horas registré en marzo en categoría 5?"
```

---

#### `invgate_get_my_tickets`
**Descripción**: Lista los tickets asignados al usuario

**Parámetros**:
- `status` (string, opcional): Filtrar por estado (open, closed, in_progress)
- `from_date` (string, opcional): Desde fecha
- `category_id` (number, opcional): Filtrar por categoría

**Seguridad**:
- ✓ Solo tickets donde el usuario es assigned_id

**Ejemplo de uso**:
```
"¿Qué tickets tengo abiertos?"
"Muéstrame mis tickets cerrados del último mes"
```

---

#### `invgate_search_my_tickets`
**Descripción**: Busca tickets del usuario por texto

**Parámetros**:
- `search_term` (string, requerido): Término de búsqueda
- `limit` (number, opcional): Máximo de resultados (default: 50)

**Seguridad**:
- ✓ Solo busca en tickets del usuario

**Ejemplo de uso**:
```
"Busca mis tickets sobre SQL Server"
"¿Tengo tickets de Porto Servicios?"
```

---

#### `invgate_get_categories`
**Descripción**: Lista todas las categorías de tickets y timetracking disponibles

**Parámetros**:
- `type` (string, opcional): "ticket" o "timetracking"

**Seguridad**:
- ✓ Información pública (solo lectura)

---

#### `invgate_get_ticket_details`
**Descripción**: Obtiene detalles completos de un ticket específico

**Parámetros**:
- `ticket_id` (number, requerido): ID del ticket

**Seguridad**:
- ✓ Solo si el usuario tiene acceso al ticket (assigned, creator, o su grupo)

---

### **2. Operaciones de Timetracking (Escritura)**

#### `invgate_post_timetracking`
**Descripción**: Registra horas de trabajo

**Parámetros**:
- `request_id` (number, requerido): ID del ticket
- `category_id` (number, requerido): ID de categoría de timetracking
- `from` (string, requerido): Fecha/hora inicio "YYYY-MM-DD HH:MM"
- `to` (string, requerido): Fecha/hora fin "YYYY-MM-DD HH:MM"
- `comment` (string, opcional): Comentario sobre el trabajo realizado

**Seguridad**:
- ✓ user_id se fuerza al usuario autenticado (NO se permite especificarlo)
- ✓ Validación: fechas no pueden ser futuras
- ✓ Validación: no registrar más de 12 horas en un día
- ✓ Validación: request_id debe ser un ticket válido del usuario
- ✓ Validación: category_id debe ser válido

**Ejemplo de uso**:
```
"Registra 3 horas hoy en el ticket 79175 categoría 5 con comentario 'Desarrollo n8n'"
"Carga 2 horas ayer de 14:00 a 16:00 en ticket 80084"
```

---

### **3. Reportes (Requieren permisos especiales)**

#### `invgate_get_team_summary`
**Descripción**: Resumen de horas del equipo (solo managers/admins)

**Parámetros**:
- `team_ids` (array, opcional): Lista de user_ids del equipo
- `from` (string, requerido): Fecha desde
- `to` (string, requerido): Fecha hasta

**Seguridad**:
- ✓ Requiere rol "manager" o "admin"
- ✓ Solo puede ver usuarios de su equipo

---

#### `invgate_get_sla_report`
**Descripción**: Reporte de cumplimiento de SLAs (solo managers/admins)

**Parámetros**:
- `helpdesk_id` (number, requerido): ID del helpdesk
- `period` (string, requerido): Período "YYYY-MM"
- `category_ids` (array, opcional): Filtrar por categorías

**Seguridad**:
- ✓ Requiere rol "manager" o "admin"

---

## 🔐 Sistema de Seguridad

### **Niveles de permisos**:

```json
{
  "users": {
    "14": {
      "name": "Pablo Fernandez",
      "role": "agent",
      "team_id": 5,
      "permissions": ["read_own", "write_own"]
    },
    "13": {
      "name": "Otro Usuario",
      "role": "agent",
      "team_id": 5,
      "permissions": ["read_own", "write_own"]
    },
    "manager_id": {
      "name": "Manager",
      "role": "manager",
      "team_id": 5,
      "permissions": ["read_own", "write_own", "read_team", "reports"]
    }
  }
}
```

### **Validaciones implementadas**:

1. **Autenticación**: Cada request debe incluir identificación del usuario
2. **Autorización**: Verificación de permisos por operación
3. **Aislamiento de datos**: 
   - Los "agents" solo ven/modifican sus propios datos
   - Los "managers" pueden ver datos de su equipo
4. **Validación de entrada**:
   - Fechas válidas y lógicas
   - IDs de tickets/categorías existen
   - Límites razonables (ej: máximo 12 horas/día)
5. **Auditoría**: Log de todas las operaciones con timestamp, usuario y resultado

---

## 📊 Auditoría y Logs

Todas las operaciones quedan registradas en `mcp-server/logs/audit.log`:

```json
{
  "timestamp": "2026-04-24T10:30:00Z",
  "user_id": 14,
  "operation": "invgate_post_timetracking",
  "parameters": {
    "request_id": 79175,
    "category_id": 5,
    "hours": 3
  },
  "result": "success",
  "ip": "192.168.1.100"
}
```

---

## 🚀 Implementación Técnica

### **Tecnologías**:
- **Node.js** (ya usado en el proyecto)
- **@modelcontextprotocol/sdk** (SDK oficial de MCP)
- **axios** (ya usado para HTTP)
- Reutilización de código existente en `/lib` y `/queries`

### **Flujo de una operación**:

```
1. Cliente MCP (ej: Claude) → Request a MCP Server
2. MCP Server → Middleware de autenticación
3. Middleware → Validación de permisos
4. MCP Server → Tool específico (ej: post_timetracking.js)
5. Tool → Llama al script existente o apiClient.js
6. Tool → Procesa respuesta y formatea para MCP
7. Middleware → Log de auditoría
8. MCP Server → Respuesta al cliente
```

---

## 📝 Configuración del Cliente

### **Para Claude Desktop**:

```json
{
  "mcpServers": {
    "invgate-reporting": {
      "command": "node",
      "args": ["C:/Users/pfernandez/Documents/vscode projects/InvgateReporting/mcp-server/server.js"],
      "env": {
        "INVGATE_USER_ID": "14"
      }
    }
  }
}
```

### **Para VS Code Copilot**:
Similar, mediante configuración en `settings.json`

---

## 🎓 Ejemplos de Uso

### **Usuario normal (agent)**:

```
Usuario: "¿Cuántas horas trabajé esta semana?"
IA: [llama a invgate_get_my_timetracking con fechas de la semana]
    "Esta semana registraste 32.5 horas distribuidas en..."

Usuario: "Registra 2 horas en el ticket 80883 categoría 5"
IA: [llama a invgate_post_timetracking validando datos]
    "✓ Registradas 2 horas en ticket #80883"

Usuario: "¿Qué categorías puedo usar para timetracking?"
IA: [llama a invgate_get_categories]
    "Categorías disponibles: 5-General, 11-Capacitación, 19-Tareas varias"
```

### **Manager**:

```
Manager: "Muéstrame el resumen de horas de mi equipo en marzo"
IA: [llama a invgate_get_team_summary]
    "Resumen del equipo en marzo 2026..."
```

---

## ✅ Ventajas de esta Solución

1. **Seguridad**: Cada usuario solo accede a su información
2. **Trazabilidad**: Auditoría completa de operaciones
3. **Escalabilidad**: Fácil agregar nuevas herramientas
4. **Mantenibilidad**: Reutiliza código existente
5. **Usabilidad**: Interfaz natural vía IA
6. **Productividad**: Reduce fricción para cargar horas
7. **Control**: Validaciones centralizadas

---

## 🛡️ Limitaciones y Consideraciones

### **Seguridad**:
- El servidor MCP debe correr en entorno controlado
- Credenciales de InvGate se mantienen en el servidor (no en clientes)
- Rate limiting para evitar abuso

### **Rendimiento**:
- Cachear categorías y datos maestros
- No exponer endpoints que puedan generar carga excesiva

### **Privacidad**:
- Los managers solo ven datos agregados de su equipo
- No exponer información sensible en logs

---

## 📅 Plan de Implementación (Fases)

### **Fase 1: MVP (Mínimo Viable Product)**
- ✓ Estructura básica del servidor MCP
- ✓ Autenticación simple por user_id
- ✓ 3 tools básicos:
  - `invgate_get_my_timetracking`
  - `invgate_get_my_tickets`
  - `invgate_post_timetracking`
- ✓ Logging básico

### **Fase 2: Seguridad y Validaciones**
- Validaciones completas de entrada
- Sistema de permisos robusto
- Auditoría detallada

### **Fase 3: Reportes y Funcionalidades Avanzadas**
- Tools para managers
- Reportes SLA
- Búsqueda avanzada

### **Fase 4: Optimización**
- Caching
- Rate limiting
- Monitoreo de performance

---

## ❓ Preguntas a Resolver

1. **Autenticación**: ¿Cómo identificar al usuario? 
   - Opción A: Variable de entorno `INVGATE_USER_ID`
   - Opción B: Archivo de configuración por usuario
   - Opción C: Integrar con sistema de autenticación existente

2. **Deployment**: ¿Dónde correrá el servidor?
   - Opción A: Cada usuario corre su instancia local
   - Opción B: Servidor centralizado en la organización
   - Opción C: Híbrido (servidor interno + clientes locales)

3. **Permisos**: ¿Quiénes deben tener acceso nivel "manager"?

4. **Categorías**: ¿Hay categorías que deberían estar prohibidas para autoregistro?

5. **Límites**: ¿Cuánto tiempo atrás se puede registrar horas? ¿Máximo horas por día?

---

## 📚 Referencias

- [Model Context Protocol Spec](https://modelcontextprotocol.io/)
- [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk)
- Documentación de InvGate API (interna)

---

**Fecha de propuesta**: 24 de abril de 2026  
**Autor**: Pablo Fernandez  
**Versión**: 1.0
