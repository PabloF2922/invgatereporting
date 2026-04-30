import OpenAI from 'openai';
import { readFileSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { apiClient } from '../utils/apiClient.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

function loadSystemPrompt() {
  // Busca en shared/ (raíz del proyecto) como fuente principal
  const paths = [
    join(__dirname, '..', '..', 'shared', 'system-prompt.txt'),
    join(__dirname, '..', 'system-prompt.txt'), // fallback legacy
  ];
  for (const p of paths) {
    if (existsSync(p)) return readFileSync(p, 'utf-8').trim();
  }
  return 'Sos un asistente de timetracking. Mejorá el comentario para que sea profesional y conciso (máximo 120 caracteres). Respondé SOLO con el comentario mejorado.';
}

async function getTicket(ticketId) {
  const data = await apiClient.get('incidents', { ids: [ticketId] });
  if (data && data[ticketId]) return data[ticketId];
  if (Array.isArray(data) && data.length > 0) return data[0];
  if (data && data.result) return data.result;
  return null;
}

/**
 * Tool: Suggest Comment
 * Usa IA para sugerir un comentario profesional basado en el ticket y el texto del usuario
 */
export async function suggestCommentTool(args) {
  const { ticket_id, text } = args;

  if (!process.env.OPENAI_API_KEY) {
    throw new Error('OPENAI_API_KEY no configurada en el .env');
  }

  // Leer ticket de InvGate
  const ticket = await getTicket(ticket_id);
  if (!ticket) throw new Error(`Ticket #${ticket_id} no encontrado`);

  const titulo = ticket.title || ticket.subject || '(sin título)';
  const descripcion = ticket.description
    ? ticket.description.replace(/<[^>]+>/g, '').substring(0, 400)
    : '(sin descripción)';

  // Llamar a OpenAI
  const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  const systemPrompt = loadSystemPrompt();

  const completion = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
    messages: [
      { role: 'system', content: systemPrompt },
      {
        role: 'user',
        content: `Contexto del ticket:\n- Título: ${titulo}\n- Descripción: ${descripcion}\n\nTexto del agente: "${text}"`,
      },
    ],
    max_tokens: 100,
    temperature: 0.4,
  });

  const suggested = completion.choices[0]?.message?.content?.trim() || text;

  return {
    success: true,
    ticket_id,
    ticket_title: titulo,
    original: text,
    suggested,
    tokens_used: completion.usage?.total_tokens,
  };
}
