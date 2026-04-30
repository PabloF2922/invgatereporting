#!/usr/bin/env node
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import dotenv from 'dotenv';
import express from 'express';

// Tools
import { getMyTimetrackingTool } from './tools/get_my_timetracking.js';
import { getTicketTool } from './tools/get_ticket.js';
import { postTimetrackingTool } from './tools/post_timetracking.js';
import { getCategoriesTool } from './tools/get_categories.js';
import { suggestCommentTool } from './tools/suggest_comment.js';
import { getSlaReportTool } from './tools/get_sla_report.js';
import { getRiskyTicketsTool } from './tools/get_risky_tickets.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

// Load environment variables
dotenv.config({ path: join(__dirname, '.env') });

// Load configuration
const config = JSON.parse(readFileSync(join(__dirname, 'config.json'), 'utf-8'));

// Feature flags
const ENABLE_TIMETRACKING = process.env.ENABLE_TIMETRACKING !== 'false';

// Tool definitions
const TOOLS_ALL = [
  {
    name: 'invgate_get_my_timetracking',
    description: 'Obtiene el registro de horas trabajadas del usuario en un rango de fechas específico',
    inputSchema: {
      type: 'object',
      properties: {
        from: {
          type: 'string',
          description: 'Fecha desde en formato YYYY-MM-DD',
        },
        to: {
          type: 'string',
          description: 'Fecha hasta en formato YYYY-MM-DD',
        },
        category_id: {
          type: 'number',
          description: 'Filtrar por categoría específica (opcional)',
        },
      },
      required: ['from', 'to'],
    },
  },
  {
    name: 'invgate_get_ticket',
    description: 'Obtiene los detalles completos de un ticket específico por su número ID, incluyendo sus comentarios',
    inputSchema: {
      type: 'object',
      properties: {
        ticket_id: {
          type: 'number',
          description: 'Número ID del ticket a consultar',
        },
        include_comments: {
          type: 'boolean',
          description: 'Si incluir los comentarios del ticket. Default: true.',
        },
      },
      required: ['ticket_id'],
    },
  },
  {
    name: 'invgate_post_timetracking',
    description: 'Registra horas trabajadas en un ticket. Puede mejorar automáticamente el comentario usando IA si se solicita',
    inputSchema: {
      type: 'object',
      properties: {
        ticket_id: {
          type: 'number',
          description: 'ID del ticket donde registrar las horas',
        },
        category_id: {
          type: 'number',
          description: 'ID de categoría de timetracking (ej: 4=Reunion, 5=Configuración, 6=Investigación, 7=Reparación, 11=Capacitaciones, 19=Tareas varias, 22=Troubleshooting, 23=Documentación). Usa invgate_get_categories para ver todas.',
        },
        from: {
          type: 'string',
          description: 'Fecha/hora inicio en formato "YYYY-MM-DD HH:MM"',
        },
        to: {
          type: 'string',
          description: 'Fecha/hora fin en formato "YYYY-MM-DD HH:MM"',
        },
        comment: {
          type: 'string',
          description: 'Descripción del trabajo realizado',
        },
        improve_comment: {
          type: 'boolean',
          description: 'Si es true, el agente mejorará el comentario para que sea más profesional y claro',
        },
      },
      required: ['ticket_id', 'category_id', 'from', 'to', 'comment'],
    },
  },
  {
    name: 'invgate_get_categories',
    description: 'Lista las categorías disponibles para registrar timetracking',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'invgate_suggest_comment',
    description: 'Usa IA para sugerir un comentario profesional de timetracking basado en el ticket y un texto libre del usuario',
    inputSchema: {
      type: 'object',
      properties: {
        ticket_id: {
          type: 'number',
          description: 'ID del ticket sobre el que se trabajó',
        },
        text: {
          type: 'string',
          description: 'Texto libre describiendo lo que hiciste (ej: "estuve configurando el servidor de pruebas")',
        },
      },
      required: ['ticket_id', 'text'],
    },
  },
  {
    name: 'invgate_get_sla_report',
    description: 'Genera reporte de cumplimiento SLA de primera respuesta para un helpdesk y período. Devuelve % cumplimiento y lista de tickets excedidos.',
    inputSchema: {
      type: 'object',
      properties: {
        helpdesk_id: {
          type: 'number',
          description: 'ID del helpdesk en OLAP (12=Mesa de Servicio, 5=DBA, 7=Infraestructura, 3=Telecomunicaciones, 836=SegInfo). Si se omite, aplica a todas las mesas.',
        },
        period: {
          type: 'string',
          description: 'Período en formato YYYY-MM (ej: "2025-04"). Alternativa a from/to.',
        },
        from: {
          type: 'string',
          description: 'Fecha inicio en formato YYYY-MM-DD. Usar junto con "to".',
        },
        to: {
          type: 'string',
          description: 'Fecha fin en formato YYYY-MM-DD. Usar junto con "from".',
        },
      },
    },
  },
  {
    name: 'invgate_get_risky_tickets',
    description: 'Lista tickets abiertos sin actividad técnica pública reciente (en riesgo de SLA o abandono). Filtra por días sin respuesta.',
    inputSchema: {
      type: 'object',
      properties: {
        helpdesk_id: {
          type: 'number',
          description: 'ID del helpdesk en OLAP (12=Mesa de Servicio, 5=DBA, 7=Infraestructura, 3=Telecomunicaciones, 836=SegInfo). Si se omite, todas las mesas.',
        },
        days_without_reply: {
          type: 'number',
          description: 'Umbral en días sin respuesta técnica pública para considerar un ticket en riesgo. Default: 5.',
        },
        max_age_days: {
          type: 'number',
          description: 'Cuántos días hacia atrás buscar tickets. Default: 180.',
        },
        include_paused: {
          type: 'boolean',
          description: 'Si incluir tickets en estado Pausado. Default: false.',
        },
        exclude_category_keywords: {
          type: 'array',
          items: { type: 'string' },
          description: 'Palabras clave para excluir tickets por categoría (case-insensitive). Ej: ["capacitacion", "tareas"] excluye cualquier categoría que las contenga.',
        },
      },
    },
  },
];

const TIMETRACKING_TOOLS = ['invgate_get_my_timetracking', 'invgate_post_timetracking', 'invgate_suggest_comment'];
const TOOLS = ENABLE_TIMETRACKING
  ? TOOLS_ALL
  : TOOLS_ALL.filter(t => !TIMETRACKING_TOOLS.includes(t.name));

// Create and configure a server instance (one per connection in HTTP mode)
function createServer() {
  const server = new Server(
    {
      name: 'invgate-reporting-mcp-server',
      version: '1.0.0',
    },
    {
      capabilities: {
        tools: {},
      },
    }
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => {
    return { tools: TOOLS };
  });

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;

    try {
      let result;

      switch (name) {
        case 'invgate_get_my_timetracking':
        case 'invgate_post_timetracking':
        case 'invgate_suggest_comment':
          if (!ENABLE_TIMETRACKING) throw new Error(`Tool '${name}' is disabled on this server (ENABLE_TIMETRACKING=false)`);
          if (name === 'invgate_get_my_timetracking') result = await getMyTimetrackingTool(args, config);
          else if (name === 'invgate_post_timetracking') result = await postTimetrackingTool(args, config);
          else result = await suggestCommentTool(args);
          break;
        case 'invgate_get_ticket':
          result = await getTicketTool(args, config);
          break;
        case 'invgate_get_categories':
          result = await getCategoriesTool(args, config);
          break;
        case 'invgate_get_sla_report':
          result = await getSlaReportTool(args);
          break;
        case 'invgate_get_risky_tickets':
          result = await getRiskyTicketsTool(args);
          break;
        default:
          throw new Error(`Unknown tool: ${name}`);
      }

      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
      };
    } catch (error) {
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              error: error.message,
              details: error.response?.data || error.stack,
            }, null, 2),
          },
        ],
        isError: true,
      };
    }
  });

  return server;
}

// Start server
async function main() {
  const port = process.env.MCP_PORT ? parseInt(process.env.MCP_PORT) : null;

  if (port) {
    // ── HTTP / SSE mode ────────────────────────────────────────────────
    const app = express();
    app.use(express.json());

    // Map sessionId → transport (one per active SSE connection)
    const transports = new Map();

    // Client connects here — opens SSE stream
    app.get('/sse', async (req, res) => {
      const transport = new SSEServerTransport('/message', res);
      transports.set(transport.sessionId, transport);
      res.on('close', () => transports.delete(transport.sessionId));

      const server = createServer();
      await server.connect(transport);
    });

    // Client sends MCP requests here
    app.post('/message', async (req, res) => {
      const sessionId = req.query.sessionId;
      const transport = transports.get(sessionId);
      if (!transport) {
        return res.status(404).json({ error: 'Session not found' });
      }
      await transport.handlePostMessage(req, res);
    });

    // Health check
    app.get('/health', (_req, res) => {
      res.json({
        status: 'ok',
        user: config.user_name,
        user_id: config.user_id,
        connections: transports.size,
      });
    });

    app.listen(port, () => {
      console.error(`InvGate MCP Server running on HTTP port ${port}`);
      console.error(`User: ${config.user_name} (ID: ${config.user_id})`);
      console.error(`  SSE:    http://localhost:${port}/sse`);
      console.error(`  Health: http://localhost:${port}/health`);
      console.error(`  Timetracking tools: ${ENABLE_TIMETRACKING ? 'enabled' : 'DISABLED'}`);
    });

  } else {
    // ── stdio mode (default, sin MCP_PORT) ────────────────────────────
    const transport = new StdioServerTransport();
    const server = createServer();
    await server.connect(transport);
    console.error('InvGate Reporting MCP Server running on stdio');
    console.error(`User: ${config.user_name} (ID: ${config.user_id})`);
    console.error(`Timetracking tools: ${ENABLE_TIMETRACKING ? 'enabled' : 'DISABLED'}`);
  }
}

main().catch((error) => {
  console.error('Server error:', error);
  process.exit(1);
});
