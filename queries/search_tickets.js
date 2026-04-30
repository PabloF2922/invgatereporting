#!/usr/bin/env node
// Busca tickets por texto en título o descripción
// Uso: node queries/search_tickets.js <user_id> <search_term>

require('dotenv').config();
const axios = require('axios');
const fs = require('fs');
const path = require('path');

const OLAP_BASE = 'https://geocom.sd.cloud.invgate.net/api-olap/v1/records/';
const USER = process.env.INV_USER;
const PASS = process.env.INV_PASS;

if (!USER || !PASS) {
  console.error('Faltan INV_USER o INV_PASS en .env');
  process.exit(1);
}

const USER_ID = process.argv[2] ? parseInt(process.argv[2], 10) : 14;
const SEARCH_TERM = process.argv.slice(3).join(' ').toLowerCase();

if (!SEARCH_TERM) {
  console.error('Uso: node queries/search_tickets.js <user_id> <search_term>');
  console.error('Ejemplo: node queries/search_tickets.js 14 portoservicios sql');
  process.exit(1);
}

const auth = { username: USER, password: PASS };
const timeout = 60000;
const PAGE_SIZE = 5000;

const EPOCH = new Date('2010-01-01');
const dayId = (dateStr) => Math.round((new Date(dateStr) - EPOCH) / 86400000) + 1;
const recentDayId = dayId('2026-01-01'); // desde enero 2026

async function fetchAllPages(endpoint, params = '') {
  const all = [];
  let page = 1;
  while (true) {
    const url = `${OLAP_BASE}${endpoint}?${params}&page=${page},${PAGE_SIZE}`;
    console.log(`  Consultando página ${page}...`);
    const res = await axios.get(url, { auth, timeout });
    const records = res.data.records || [];
    all.push(...records);
    console.log(`    → ${records.length} registros (acumulado: ${all.length})`);
    if (records.length < PAGE_SIZE) break;
    page++;
  }
  return all;
}

async function main() {
  try {
    console.log(`\n=== Buscando tickets de usuario ${USER_ID} ===`);
    console.log(`Término de búsqueda: "${SEARCH_TERM}"\n`);

    const filters = [
      `filter=last_agent,eq,${USER_ID}`,
      `filter=creation_time,ge,${recentDayId}`,
      `join=requests_details`,
    ].join('&');

    console.log('Consultando tickets recientes...');
    const tickets = await fetchAllPages('requests', filters);
    
    console.log(`\nTotal tickets del usuario desde 2026: ${tickets.length}`);

    // Buscar en los datos retornados
    const matches = tickets.filter(t => {
      const ticketData = JSON.stringify(t).toLowerCase();
      const title = (t.request_id?.title || t.title || '').toLowerCase();
      const desc = (t.request_id?.description || t.description || '').toLowerCase();
      
      // Buscar por término
      return ticketData.includes(SEARCH_TERM) || 
             title.includes(SEARCH_TERM) ||
             desc.includes(SEARCH_TERM);
    });

    console.log(`\nTickets que coinciden: ${matches.length}\n`);

    if (matches.length > 0) {
      const outDir = path.join(process.cwd(), 'output');
      fs.mkdirSync(outDir, { recursive: true });
      const outPath = path.join(outDir, `search_${USER_ID}_${Date.now()}.json`);
      fs.writeFileSync(outPath, JSON.stringify(matches, null, 2));
      console.log(`Guardado en ${outPath}\n`);

      console.log(`${'ID'.padEnd(8)} ${'Título'.padEnd(60)} ${'Estado'.padEnd(12)}`);
      console.log('─'.repeat(85));
      
      for (const t of matches) {
        const id = String(t.request_id?.id || t.request_id || t.id || '').padEnd(8);
        const title = (t.request_id?.title || t.title || 'Sin título').substring(0, 60).padEnd(60);
        const statusMap = { 1: 'Nuevo', 2: 'En espera', 3: 'En progreso', 4: 'Pausado', 5: 'Resuelto', 6: 'Cerrado' };
        const status = String(statusMap[t.status] || t.status || '').padEnd(12);
        
        console.log(`${id} ${title} ${status}`);
      }
      
      console.log('─'.repeat(85));
    }

  } catch (err) {
    if (err.response) {
      console.error('Error HTTP', err.response.status, err.response.statusText);
      try { console.error(JSON.stringify(err.response.data, null, 2)); } catch (e) {}
    } else {
      console.error('Error:', err.message || err);
    }
    process.exit(1);
  }
}

main();
