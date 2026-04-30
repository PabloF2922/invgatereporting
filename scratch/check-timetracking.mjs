import api from '../mcp-server/utils/apiClient.js';
const data = await api.get('timetracking', { from: '2026-04-28T00:00:00Z', to: '2026-04-28T23:59:59Z' });
const list = Array.isArray(data) ? data : data.items || data.data || [];
const entry = list.find(e => String(e.user_id) === '14');
console.log(JSON.stringify(entry, null, 2));
