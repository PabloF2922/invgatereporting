#!/usr/bin/env node
// Busca tickets creados en una fecha específica sin filtrar por agente
// Uso: node queries/get_tickets_by_date.js <fecha>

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

const TARGET_DATE = process.argv[2] || '2026-03-25';

const auth = { username: USER, password: PASS };
const timeout = 60000;
const PAGE_SIZE = 5000;

const EPOCH = new Date('2010-01-01');
const dayId = (dateStr) => Math.round((new Date(dateStr) - EPOCH) / 86400000) + 1;
const targetDayId = dayId(TARGET_DATE);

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
    console.log(`\n=== Tickets creados el ${TARGET_DATE} ===\n`);

    const filters = [
      `filter=creation_time,eq,${targetDayId}`,
      `join=requests_details`,
      `join=users`,
    ].join('&');

    console.log('Consultando tickets...');
    const tickets = await fetchAllPages('requests', filters);
    
    console.log(`\nTotal tickets creados en la fecha: ${tickets.length}\n`);

    // Guardar resultado
    const outDir = path.join(process.cwd(), 'output');
    fs.mkdirSync(outDir, { recursive: true });
    const outPath = path.join(outDir, `tickets_date_${TARGET_DATE.replace(/[^\d]/g, '')}_${Date.now()}.json`);
    fs.writeFileSync(outPath, JSON.stringify(tickets, null, 2));
    console.log(`Guardado en ${outPath}\n`);

    if (tickets.length > 0) {
      console.log(`${'ID'.padEnd(8)} ${'Agente'.padEnd(20)} ${'Título'.padEnd(60)}`);
      console.log('─'.repeat(90));
      
      for (const t of tickets) {
        const id = String(t.request_id?.id || t.request_id || t.id || '').padEnd(8);
        const agentName = (t.last_agent_id?.name || `Agent ${t.last_agent || 'N/A'}`).substring(0, 20).padEnd(20);
        const title = (t.request_id?.title || 'Sin título').substring(0, 60).padEnd(60);
        
        console.log(`${id} ${agentName} ${title}`);
      }
      
      console.log('─'.repeat(90));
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
