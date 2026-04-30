#!/usr/bin/env node
// Uso:
//   node queries/post_timetracking.js <request_id> <user_id> <category_id> <"YYYY-MM-DD HH:MM"> <"YYYY-MM-DD HH:MM"> "<comment>"
//
// Categorías:
//   5  = General / otros
//   11 = Capacitación
//   19 = Tareas varias
//
// Ejemplo:
//   node queries/post_timetracking.js 79175 14 5 "2026-03-30 13:00" "2026-03-30 16:00" "Desarrollo flujo SLA 70% en n8n."

require('dotenv').config();
const axios = require('axios');

const BASE = process.env.INV_BASE_URL || 'https://geocom.sd.cloud.invgate.net/api/v1/';
const USER = process.env.INV_USER;
const PASS = process.env.INV_PASS;

if (!USER || !PASS) {
  console.error('Faltan INV_USER o INV_PASS en .env');
  process.exit(1);
}

const [,, requestId, userId, categoryId, fromStr, toStr, ...commentParts] = process.argv;

if (!requestId || !userId || !categoryId || !fromStr || !toStr) {
  console.error('Uso: node queries/post_timetracking.js <request_id> <user_id> <category_id> <"YYYY-MM-DD HH:MM"> <"YYYY-MM-DD HH:MM"> "<comment>"');
  process.exit(1);
}

const comment = commentParts.join(' ');

// Convierte "YYYY-MM-DD HH:MM" a Unix timestamp (segundos, UTC-3 Uruguay)
function toUnix(dateStr) {
  // Interpreta la hora como UTC-3 (Uruguay)
  const [datePart, timePart] = dateStr.split(' ');
  const [year, month, day] = datePart.split('-').map(Number);
  const [hour, minute] = timePart.split(':').map(Number);
  const utcMs = Date.UTC(year, month - 1, day, hour + 3, minute, 0);
  return Math.floor(utcMs / 1000);
}

const body = {
  request_id: parseInt(requestId, 10),
  user_id: parseInt(userId, 10),
  category_id: parseInt(categoryId, 10),
  from: toUnix(fromStr),
  to: toUnix(toStr),
};

if (comment) body.comment = comment;

const url = new URL('timetracking', BASE).toString();

async function main() {
  console.log('POST', url);
  console.log('Body:', JSON.stringify(body, null, 2));

  try {
    const res = await axios.post(url, body, {
      auth: { username: USER, password: PASS },
      headers: { 'Content-Type': 'application/json' },
      timeout: 30000,
    });

    const data = res.data;
    console.log('\nRespuesta:', JSON.stringify(data, null, 2));

    if (data && (data.timetracking_id || (Array.isArray(data) && data[0]?.timetracking_id))) {
      const id = data.timetracking_id || data[0].timetracking_id;
      console.log(`\nOK — timetracking_id: ${id}`);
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
