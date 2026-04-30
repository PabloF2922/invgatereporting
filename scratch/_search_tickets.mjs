import { apiClient } from '../mcp-server/utils/apiClient.js';

// Traer todos los tickets asignados al usuario (agente 14)
const data = await apiClient.get('incidents', { agents: [14], per_page: 100, page: 1 });
const list = Array.isArray(data) ? data : (data.items || data.data || Object.values(data));

console.log(`\nTotal: ${list.length} tickets\n`);
list.forEach(t => {
  const id = t.id || t.request_id;
  const title = t.title || t.subject || '(sin título)';
  const status = t.status;
  console.log(`#${id} [${status}] ${title}`);
});
