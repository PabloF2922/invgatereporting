import { apiClient } from '../mcp-server/utils/apiClient.js';

function toUnix(dateStr) {
  return Math.floor(new Date(dateStr).getTime() / 1000);
}

const entries = [
  {
    request_id: 80883,
    user_id: 14,
    category_id: 19, // Tareas varias
    from: toUnix('2026-04-22T08:00:00'),
    to:   toUnix('2026-04-22T10:00:00'),
    comment: 'Revisión de tickets, mails y carga de horas',
  },
  {
    request_id: 79175,
    user_id: 14,
    category_id: 5, // Configuración
    from: toUnix('2026-04-22T10:00:00'),
    to:   toUnix('2026-04-22T11:00:00'),
    comment: 'Investigación de arquitecturas de agentes de IA en n8n',
  },
];

for (const entry of entries) {
  console.log(`\nRegistrando ticket #${entry.request_id} | ${(entry.to - entry.from)/3600}h | "${entry.comment}"`);
  const res = await apiClient.post('timetracking', entry);
  console.log('Respuesta:', JSON.stringify(res));
}
