import { apiClient } from '../mcp-server/utils/apiClient.js';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const config = JSON.parse(readFileSync(join(__dirname, '../mcp-server/config.json'), 'utf8'));

const fecha = process.argv[2] || '2026-04-23';

const data = await apiClient.get('timetracking', {
  from: `${fecha}T00:00:00Z`,
  to:   `${fecha}T23:59:59Z`,
});
const entries = (Array.isArray(data) ? data : Object.values(data)).filter(e => e.user_id == config.user_id && e.status !== 0);

if (entries.length === 0) {
  console.log(`Sin entradas para ${fecha}`);
  process.exit(0);
}

let total = 0;
console.log(`\nHoras del ${fecha}:\n`);
entries.forEach(e => {
  const h = (e.total / 3600).toFixed(2);
  total += parseFloat(h);
  const cat = config.categories[e.timetracking_category_id] || `cat_${e.timetracking_category_id}`;
  console.log(`  Ticket #${e.incident} | ${h}h | ${cat} | ${e.from} → ${e.to}`);
  if (e.comment) console.log(`           "${e.comment}"`);
});
console.log(`\nTotal: ${total.toFixed(2)}h en ${entries.length} entrada(s)`);
