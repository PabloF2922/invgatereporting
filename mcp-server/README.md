# README - MCP Server para InvGate Reporting

## 🎉 MCP Server Creado Exitosamente

El servidor MCP para InvGate Reporting ha sido creado e instalado.

## 📁 Estructura Creada

```
mcp-server/
├── server.js                   # Servidor MCP principal ✅
├── package.json                # Dependencias ✅
├── config.json                 # Configuración usuario ✅
├── .env                        # Credenciales ✅
├── tools/                      # Herramientas MCP ✅
│   ├── get_my_timetracking.js
│   ├── get_ticket.js
│   ├── post_timetracking.js
│   └── get_categories.js
└── utils/                      # Utilidades ✅
    ├── apiClient.js
    ├── validators.js
    └── commentImprover.js
```

## 🛠️ Tools Disponibles

1. **invgate_get_my_timetracking** - Ver mis horas trabajadas
2. **invgate_get_ticket** - Ver detalles de un ticket
3. **invgate_post_timetracking** - Registrar horas (con mejora de comentarios)
4. **invgate_get_categories** - Listar categorías de timetracking

## 🚀 Configuración en VS Code Copilot

### Opción 1: Agregar MCP via Copilot Chat (Recomendado)

1. Abre VS Code
2. Abre el panel de **Copilot Chat** (Ctrl+Alt+I o Cmd+Alt+I)
3. Haz clic en el ícono de **Settings** (⚙️) en Copilot Chat
4. Busca la opción **"MCP Servers"** o **"Model Context Protocol"**
5. Haz clic en **"Add MCP Server"**
6. Completa la información:
   - **Name**: `invgate-reporting`
   - **Command**: `node`
   - **Args**: `["C:\\Users\\pfernandez\\Documents\\vscode projects\\InvgateReporting\\mcp-server\\server.js"]`
   - **Environment**: (déjalo vacío por ahora)

### Opción 2: Editar configuración manualmente

Si VS Code no tiene UI para MCPs, puedes agregar la configuración manualmente:

**Archivo**: `%APPDATA%\Code\User\settings.json` (Windows)

Agregar esta sección:

```json
{
  "github.copilot.chat.mcpServers": {
    "invgate-reporting": {
      "command": "node",
      "args": [
        "C:\\Users\\pfernandez\\Documents\\vscode projects\\InvgateReporting\\mcp-server\\server.js"
      ]
    }
  }
}
```

### Opción 3: Configuración por Workspace

Agregar en `.vscode/settings.json` del workspace:

```json
{
  "github.copilot.chat.mcpServers": {
    "invgate-reporting": {
      "command": "node",
      "args": [
        "${workspaceFolder}/mcp-server/server.js"
      ]
    }
  }
}
```

## ✅ Verificar que Funciona

Después de configurar, reinicia VS Code y prueba en Copilot Chat:

```
"¿Qué tools de InvGate tengo disponibles?"
"¿Cuántas horas trabajé esta semana en InvGate?"
"Muéstrame el ticket 79175"
"¿Qué categorías puedo usar para registrar horas?"
```

## 🧪 Probar el Servidor Localmente (Debug)

Para verificar que el servidor funciona antes de configurarlo en VS Code:

```powershell
cd mcp-server
node server.js
```

El servidor debería imprimir:
```
InvGate Reporting MCP Server running on stdio
User: Pablo Fernandez (ID: 14)
```

Para detenerlo: `Ctrl+C`

## 📝 Ejemplos de Uso

Una vez configurado en VS Code Copilot:

### Consultar horas:
```
"¿Cuántas horas trabajé entre el 21 y el 27 de abril?"
```

### Ver un ticket:
```
"Muéstrame los detalles del ticket #80883"
```

### Registrar horas:
```
"Registra 3 horas hoy en el ticket 79175 categoría 5, 
trabajé en configuración de n8n"
```

### Registrar horas con mejora de comentario:
```
"Registra 2 horas ayer en ticket 80883 categoría 5, 
arreglé bug de sql, mejora el comentario"
```

## ⚙️ Configuración

Edita `config.json` para cambiar:
- `user_id`: Tu ID de usuario en InvGate (actualmente: 14)
- `max_hours_per_day`: Máximo de horas por entrada (actualmente: 12)
- `default_category_id`: Categoría por defecto (actualmente: 5 - General)

## 🔐 Seguridad

Las credenciales están en `.env` y NO se comparten con VS Code Copilot.
El servidor MCP corre localmente en tu máquina con tus credenciales.

## 🐛 Troubleshooting

### "MCP Server not found"
- Verifica que la ruta en la configuración sea correcta
- Reinicia VS Code completamente
- Verifica que Node.js esté instalado: `node --version`

### "Authentication failed"
- Verifica credenciales en `.env`
- Las credenciales son: `admpowerbi` / `OBTtzWxyCYvU57UuDuflQhSQ`

### "Tool execution failed"
- Verifica que tengas acceso al ticket que estás consultando
- Verifica que el user_id en `config.json` sea correcto (14)

## 📚 Próximos Pasos

1. ✅ MCP Server funcionando
2. ⏭️ Probar con VS Code Copilot
3. ⏭️ Bot de Teams (futuro)
4. ⏭️ Web app con agente (futuro)

---

**¡Listo para usar!** 🚀
