#!/usr/bin/env node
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

const AGENT_ID = process.argv[2] ? parseInt(process.argv[2], 10) : 14;
const url = new URL(`incidents.by.agent?id=${AGENT_ID}`, BASE).toString();

async function main() {
  try {
    console.log(`Consultando tickets del agente id=${AGENT_ID} ->`, url);
    const res = await axios.get(url, { auth: { username: USER, password: PASS }, timeout: 30000 });
    const data = res.data;

    const outDir = path.join(process.cwd(), 'output');
    fs.mkdirSync(outDir, { recursive: true });
    const outPath = path.join(outDir, `tickets_agent_${AGENT_ID}_${Date.now()}.json`);
    fs.writeFileSync(outPath, JSON.stringify(data, null, 2));

    const tickets = Array.isArray(data) ? data : (data.result || data.incidents || [data]);
    console.log(`Total tickets: ${tickets.length}`);
    console.log('Guardado en', outPath);
    console.log('\nPrimeros 3:');
    console.log(JSON.stringify(tickets.slice(0, 3), null, 2));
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
