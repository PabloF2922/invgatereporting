#!/usr/bin/env node
// get_my_timetracking.js
// Consulta las cargas de horas de un usuario y opcionalmente filtra por ticket.
//
// Uso:
//   node queries/get_my_timetracking.js                          → horas de hoy del user 14
//   node queries/get_my_timetracking.js <user_id>               → horas de hoy del user indicado
//   node queries/get_my_timetracking.js <user_id> <request_id>  → horas de ese ticket
//   node queries/get_my_timetracking.js <user_id> all <from> <to>  → rango YYYY-MM-DD HH:MM

require('dotenv').config();
const axios = require('axios');
const fs = require('fs');
const path = require('path');

const BASE = process.env.INV_BASE_URL || 'https://geocom.sd.cloud.invgate.net/api/v1/';
const USER = process.env.INV_USER;
const PASS = process.env.INV_PASS;

if (!USER || !PASS) {
  console.error('Faltan INV_USER o INV_PASS en .env');
  process.exit(1);
}

const AGENT_ID   = process.argv[2] ? parseInt(process.argv[2], 10) : 14;
const REQUEST_ID = process.argv[3] && process.argv[3] !== 'all' ? parseInt(process.argv[3], 10) : null;

// Rango por defecto: día de hoy 00:00 → 23:59 en formato "YYYY-MM-DD HH:MM"
function toApiDate(date) {
  const pad = n => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const now = new Date();
const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
const todayEnd   = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);

let fromTs, toTs;

if (process.argv[3] === 'all' && process.argv[4] && process.argv[5]) {
  fromTs = process.argv[4];
  toTs   = process.argv[5];
} else if (!REQUEST_ID) {
  fromTs = toApiDate(todayStart);
  toTs   = toApiDate(todayEnd);
}

async function main() {
  try {
    let url;
    if (REQUEST_ID) {
      url = new URL(`timetracking?request_id=${REQUEST_ID}&user_id=${AGENT_ID}`, BASE).toString();
      console.log(`Consultando horas del ticket #${REQUEST_ID} para user_id=${AGENT_ID} ->`, url);
    } else {
      url = new URL(`timetracking`, BASE).toString();
      const label = process.argv[3] === 'all'
        ? `${process.argv[4]} → ${process.argv[5]}`
        : todayStart.toLocaleDateString('es-UY');
      console.log(`Consultando horas del ${label} para user_id=${AGENT_ID} ->`, url);
    }

    const params = REQUEST_ID
      ? { request_id: REQUEST_ID, user_id: AGENT_ID }
      : { user_id: AGENT_ID, from: fromTs, to: toTs };

    const res = await axios.get(url, { auth: { username: USER, password: PASS }, timeout: 30000, params });
    const data = res.data;

    const all = Array.isArray(data) ? data : (data.result || data.timetracking || []);
    // La API ignora user_id en el GET — filtrar del lado cliente; status=0 = borrado
    const entries = all.filter(e => (!e.user_id || parseInt(e.user_id, 10) === AGENT_ID) && e.status !== 0);

    // Guardar output
    const outDir = path.join(process.cwd(), 'output');
    fs.mkdirSync(outDir, { recursive: true });
    const tag = REQUEST_ID ? `ticket_${REQUEST_ID}` : `user_${AGENT_ID}_today`;
    const outPath = path.join(outDir, `timetracking_${tag}_${Date.now()}.json`);
    fs.writeFileSync(outPath, JSON.stringify(data, null, 2));
    console.log(`Guardado en ${outPath}\n`);

    if (entries.length === 0) {
      console.log('Sin cargas de horas para ese período/ticket.');
      return;
    }

    // Resumen en consola
    let totalSeconds = 0;
    console.log(`${'ID'.padEnd(10)} ${'Ticket'.padEnd(8)} ${'Desde'.padEnd(18)} ${'Hasta'.padEnd(18)} ${'Horas'.padStart(6)}  Comentario`);
    console.log('─'.repeat(100));
    for (const e of entries) {
      const total = typeof e.total === 'number' ? e.total : 0;
      totalSeconds += total;
      const hs = (total / 3600).toFixed(2).padStart(6);
      const desde = String(e.from || '').padEnd(18);
      const hasta = String(e.to   || '').padEnd(18);
      const id    = String(e.timetracking_id || e.id || '').padEnd(10);
      const req   = String(e.incident || e.request_id || '').padEnd(8);
      const comment = String(e.comment || '').substring(0, 60);
      console.log(`${id} ${req} ${desde} ${hasta} ${hs}  ${comment}`);
    }
    console.log('─'.repeat(100));
    console.log(`Total: ${(totalSeconds / 3600).toFixed(2)} hs en ${entries.length} entrada(s)`);

  } catch (err) {
    if (err.response) {
      console.error('Error HTTP', err.response.status, err.response.statusText);
      try { console.error(JSON.stringify(err.response.data, null, 2)); } catch (e) {}
    } else {
      console.error('Error', err.message || err);
    }
    process.exit(1);
  }
}

main();
