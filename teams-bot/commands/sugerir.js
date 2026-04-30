require('dotenv').config();
require('dotenv').config({ path: require('path').join(__dirname, '..', '..', 'mcp-server', '.env'), override: false });

const api = require('../apiClient');
const { OpenAI } = require('openai');
const fs = require('fs');
const path = require('path');

// Carga el system prompt desde shared/ (compartido con mcp-server)
function loadSystemPrompt() {
  const paths = [
    path.join(__dirname, '..', '..', 'shared', 'system-prompt.txt'),
    path.join(__dirname, '..', 'system-prompt.txt'), // fallback legacy
  ];
  for (const p of paths) {
    if (fs.existsSync(p)) return fs.readFileSync(p, 'utf-8').trim();
  }
  return 'Sos un asistente de timetracking. Mejorá el comentario para que sea profesional y conciso (máximo 120 caracteres). Respondé SOLO con el comentario mejorado.';
}

// Obtiene el ticket de InvGate
async function getTicket(ticketId) {
  const data = await api.get('incidents', { ids: [ticketId] });
  let ticket = null;
  if (data && data[ticketId]) ticket = data[ticketId];
  else if (Array.isArray(data) && data.length > 0) ticket = data[0];
  else if (data && data.result) ticket = data.result;
  return ticket;
}

// Sugiere un comentario mejorado usando IA
async function sugerirComentario({ ticketId, textoRough }) {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error('No está configurada la variable OPENAI_API_KEY en el .env');
  }

  // 1. Leer el ticket
  const ticket = await getTicket(ticketId);
  if (!ticket) {
    throw new Error(`No se encontró el ticket #${ticketId}`);
  }

  const titulo = ticket.title || ticket.subject || '(sin título)';
  const descripcion = ticket.description
    ? ticket.description.replace(/<[^>]+>/g, '').substring(0, 400)
    : '(sin descripción)';

  // 2. Llamar a OpenAI
  const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  const systemPrompt = loadSystemPrompt();

  const userMessage = `Contexto del ticket:
- Título: ${titulo}
- Descripción: ${descripcion}

Texto del agente: "${textoRough}"`;

  const completion = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userMessage },
    ],
    max_tokens: 100,
    temperature: 0.4,
  });

  const sugerido = completion.choices[0]?.message?.content?.trim() || textoRough;

  return {
    ticketId,
    titulo,
    original: textoRough,
    sugerido,
    tokens: completion.usage?.total_tokens,
  };
}

module.exports = { sugerirComentario };
