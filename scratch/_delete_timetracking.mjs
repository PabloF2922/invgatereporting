import axios from '../mcp-server/node_modules/axios/index.js';
import dotenv from '../mcp-server/node_modules/dotenv/lib/main.js';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: join(__dirname, '../mcp-server/.env') });

const BASE = process.env.INV_BASE_URL || 'https://geocom.sd.cloud.invgate.net/api/v1/';
const auth = { username: process.env.INV_USER, password: process.env.INV_PASS };

const ids = [122301, 122302];

for (const id of ids) {
  console.log(`Borrando timetracking_id ${id}...`);
  const res = await axios.delete(`${BASE}timetracking/${id}`, { auth });
  console.log('Respuesta:', JSON.stringify(res.data));
}
