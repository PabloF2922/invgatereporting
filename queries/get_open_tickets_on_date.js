#!/usr/bin/env node
// Obtiene tickets que estaban abiertos en una fecha específica
// Uso: node queries/get_open_tickets_on_date.js <user_id> <fecha>
// Ejemplo: node queries/get_open_tickets_on_date.js 14 "2026-03-25"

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
const TARGET_DATE = process.argv[3] || '2026-03-25';

const auth = { username: USER, password: PASS };
const timeout = 60000;
const PAGE_SIZE = 5000;

// creation_time en la OLAP es un ID de día: ID 1 = 2010-01-01
const EPOCH = new Date('2010-01-01');
const dayId = (dateStr) => Math.round((new Date(dateStr) - EPOCH) / 86400000) + 1;
const targetDayId = dayId(TARGET_DATE);
const targetTimestamp = Math.floor(new Date(TARGET_DATE).getTime() / 1000);

// Trae todas las páginas
async function fetchAllPages(endpoint, params = '') {
  const all = [];
  let page = 1;
  while (true) {
    const url = `${OLAP_BASE}${endpoint}?${params}&page=${page},${PAGE_SIZE}`;
    console.log(`  Consultando página ${page}...`);
    const res = await axios.get(url, { auth, timeout });
    const records = res.data.records || [];
    const total = res.data.results;
    all.push(...records);
    console.log(`    → ${records.length} registros (acumulado: ${all.length})`);
    if (records.length < PAGE_SIZE) break;
    if (total && all.length >= total) break;
    page++;
  }
  return all;
}

async function main() {
  try {
    console.log(`\n=== Tickets abiertos el ${TARGET_DATE} ===`);
    console.log(`Usuario: ${USER_ID}`);
    console.log(`Buscando tickets creados antes/en ${TARGET_DATE} y no cerrados antes de esa fecha\n`);

    // Filtros:
    // 1. last_agent = USER_ID
    // 2. creation_time <= targetDayId (creados antes o en la fecha)
    
    const filters = [
      `filter=last_agent,eq,${USER_ID}`,
      `filter=creation_time,le,${targetDayId}`,
    ].join('&');

    console.log('Consultando tickets...');
    let tickets = await fetchAllPages('requests', filters);
    
    console.log(`\nTotal tickets del usuario creados hasta la fecha: ${tickets.length}`);

    // Filtrar manualmente los que NO estaban cerrados en esa fecha
    // close_time es un dayId, igual que creation_time
    const openOnDate = tickets.filter(t => {
      // Si no tiene close_time o es null/0, estaba abierto
      if (!t.close_time || t.close_time === 0) return true;
      // Si tiene close_time pero es después de la fecha objetivo, estaba abierto
      return t.close_time > targetDayId;
    });

    console.log(`Tickets que estaban abiertos el ${TARGET_DATE}: ${openOnDate.length}\n`);

    // Guardar resultado
    const outDir = path.join(process.cwd(), 'output');
    fs.mkdirSync(outDir, { recursive: true });
    const outPath = path.join(outDir, `tickets_open_${USER_ID}_${TARGET_DATE.replace(/[^\d]/g, '')}_${Date.now()}.json`);
    fs.writeFileSync(outPath, JSON.stringify(openOnDate, null, 2));
    console.log(`Guardado en ${outPath}\n`);

    // Mostrar tabla
    if (openOnDate.length > 0) {
      console.log(`${'ID'.padEnd(8)} ${'Título'.padEnd(50)} ${'Estado'.padEnd(12)} ${'Creado'.padEnd(12)} ${'Cerrado'.padEnd(12)}`);
      console.log('─'.repeat(110));
      
      for (const t of openOnDate) {
        const id = String(t.request_id || t.id || '').padEnd(8);
        const title = '(consultar en web)'.padEnd(50); // No tenemos título sin join
        const statusMap = { 1: 'Nuevo', 2: 'En espera', 3: 'En progreso', 4: 'Pausado', 5: 'Resuelto', 6: 'Cerrado' };
        const status = String(statusMap[t.status] || t.status || '').padEnd(12);
        
        // creation_time y close_time son day IDs, convertir a fecha
        const createdDate = t.creation_time 
          ? new Date(EPOCH.getTime() + (t.creation_time - 1) * 86400000).toISOString().split('T')[0]
          : 'N/A';
        const closedDate = t.close_time && t.close_time > 0
          ? new Date(EPOCH.getTime() + (t.close_time - 1) * 86400000).toISOString().split('T')[0]
          : 'Abierto';
        
        console.log(`${id} ${title} ${status} ${createdDate.padEnd(12)} ${closedDate.padEnd(12)}`);
      }
      
      console.log('─'.repeat(110));
      console.log(`\nTotal: ${openOnDate.length} tickets`);
      
      // Estadísticas
      const nowClosed = openOnDate.filter(t => t.close_time && t.close_time > 0).length;
      const stillOpen = openOnDate.length - nowClosed;
      console.log(`\nEstado actual:`);
      console.log(`  - Cerrados desde entonces: ${nowClosed}`);
      console.log(`  - Aún abiertos: ${stillOpen}`);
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
