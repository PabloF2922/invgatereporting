# Cómo buscar tickets y cargar horas

## Reglas obligatorias antes de cargar

1. **Categoría por defecto: Configuración (ID 5)**. Usarla siempre salvo que el contexto indique claramente otra (reunión, capacitación, guardia, etc.).

2. **"Tareas varias" (ID 19) SOLO va en el ticket #80883** ("tareas varias / revision de tickets..."). Nunca usar esa categoría en tickets de proyectos o incidentes reales.

3. **Siempre mostrar un resumen en tabla antes de cargar** y esperar confirmación:

   | # | Ticket | Título | Horario | Horas | Categoría | Comentario |
   |---|---|---|---|---|---|---|
   | 1 | #79175 | Implementacion n8n & IA | 10:00 → 11:00 | 1h | Configuración (5) | "Investigación de arquitecturas de agentes de IA en n8n" |

   ¿Confirmás la carga?

4. **Si el usuario da un texto rough**, sugerirlo mejorado antes de cargar (via `invgate_suggest_comment` o propuesta propia). No cargar con el texto crudo si se puede mejorar.

5. **Si el usuario menciona una tarea sin dar número de ticket**, buscar primero consultando la API en vivo (`incidents.by.agent?id=14`) — **nunca usar el output cacheado**, puede estar desactualizado. Filtrar por palabras clave del texto, mostrar los candidatos y pedir confirmación antes de asumir cuál es.

---

## Contexto importante

- **Usuario/Agente ID**: 14 (Pablo Fernandez)
- **Zona horaria**: Uruguay (UTC-3). El script `post_timetracking.js` ya lo compensa automáticamente.
- Los tickets se identifican por número (`id`). Hay que obtener el ID antes de cargar horas.

---

## 1. Buscar tickets del agente

```bash
node queries/get_my_tickets.js [agente_id]
# Por defecto usa agente 14
node queries/get_my_tickets.js 14
```

- Endpoint: `incidents.by.agent?id=14`
- Respuesta: objeto con clave `requests`, donde cada key es el ID del ticket
- Guarda el resultado en `output/tickets_agent_14_<timestamp>.json`

Para leer el output guardado y filtrar por título:
```bash
node -e "
const fs=require('fs');
const f=fs.readdirSync('output').filter(x=>x.startsWith('tickets_agent_14')).sort().at(-1);
const a=JSON.parse(fs.readFileSync('output/'+f,'utf8'));
Object.values(a.requests||{}).forEach(t=>console.log(t.id,'|',t.title));
"
```

**Tickets frecuentes conocidos**:
| ID | Título |
|---|---|
| 79175 | Implementacion n8n & IA para InvGate |
| 80883 | tareas varias / revision de tickets, mails y carga d horas |

---

## 2. Ver un ticket específico

```bash
node queries/get_ticket.js <ticket_id>
# Ejemplo:
node queries/get_ticket.js 79175
```

- Endpoint: `incidents?ids[]=<id>`
- Guarda en `output/ticket_<id>_<timestamp>.json`

---

## 3. Cargar horas

```bash
node queries/post_timetracking.js <ticket_id> <user_id> <category_id> "<from>" "<to>" "<comment>"

# Ejemplo:
node queries/post_timetracking.js 80883 14 19 "2026-04-24 08:00" "2026-04-24 10:00" "Revisión de tickets y mails"
```

- Endpoint: `POST timetracking`
- Las fechas van en formato `"YYYY-MM-DD HH:MM"` en hora local Uruguay (el script suma +3 para convertir a UTC)
- Respuesta exitosa: `{"status":"OK","timetracking_id":XXXXXX}`

### Categorías disponibles (principales)

| ID | Nombre |
|---|---|
| 5  | Configuración |
| 9  | Soporte |
| 10 | Hora extra nocturna |
| 11 | Capacitaciones |
| 13 | Reunión |
| 19 | Tareas varias |
| 21 | Administración |
| 22 | Gestión |
| 24 | Guardia |

Ver todas con: `node queries/get_timetracking_categories.js`

---

## 4. Ver mis horas de un día

```bash
node scratch/mis_horas_dia.mjs <YYYY-MM-DD>
# Ejemplo (miércoles):
node scratch/mis_horas_dia.mjs 2026-04-22
```

---

## 5. Cargar múltiples entradas de una vez

Usar `scratch/_post_timetracking.mjs` como plantilla — editar el array `entries` y ejecutar:

```bash
node scratch/_post_timetracking.mjs
```

---

## Campo `status` en timetracking

Cada entrada de timetracking tiene un campo `status`:

| Valor | Significado |
|---|---|
| 1 | Activa / vigente |
| 0 | Borrada (la API la sigue devolviendo, hay que filtrarla del lado cliente) |

Siempre filtrar con `e.status !== 0` al leer horas. De lo contrario se muestran entradas borradas como si fueran válidas.

---

## Errores frecuentes

| Error | Causa | Solución |
|---|---|---|
| 428 Precondition Required | Parámetros faltantes o incorrectos en el endpoint | Verificar que el endpoint y los params sean exactos |
| `status: 0` en resultados | Entradas borradas que la API sigue devolviendo | Filtrar con `e.status !== 0` del lado cliente |
| Registro duplicado al cargar | El script tenía dos loops por un error de edición | Verificar `_post_timetracking.mjs` antes de ejecutar — debe tener un solo `for` |
| No hay endpoint DELETE para timetracking | La API no lo soporta | Las entradas duplicadas hay que borrarlas manualmente desde InvGate |
