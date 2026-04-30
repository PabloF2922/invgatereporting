#!/usr/bin/env node
// get_timetracking_categories.js
// Lista todas las categorías disponibles para timetracking.
//
// Uso:
//   node queries/get_timetracking_categories.js           → muestra en consola
//   node queries/get_timetracking_categories.js --save    → guarda en output/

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

const SAVE_TO_FILE = process.argv.includes('--save');
const auth = { username: USER, password: PASS };

async function main() {
  try {
    const url = new URL('timetracking.attributes.category', BASE).toString();
    console.log('\n=== Categorías de Timetracking ===\n');
    console.log('Consultando:', url);

    const res = await axios.get(url, { auth, timeout: 15000 });
    const categories = Array.isArray(res.data) ? res.data : res.data.items || res.data.data || [];

    categories.sort((a, b) => a.id - b.id);

    console.log(`\nTotal: ${categories.length} categorías\n`);
    console.log('─'.repeat(60));
    console.log(`${'ID'.padEnd(6)} ${'Nombre'.padEnd(30)} ${'Parent ID'.padEnd(10)} Cost/h`);
    console.log('─'.repeat(60));

    for (const cat of categories) {
      const id = String(cat.id).padEnd(6);
      const name = (cat.name || 'Sin nombre').padEnd(30);
      const parent = String(cat.parent_id ?? '-').padEnd(10);
      const cost = cat.cost_per_hour ?? 0;
      console.log(`${id} ${name} ${parent} ${cost}`);
    }

    console.log('─'.repeat(60));

    if (SAVE_TO_FILE) {
      const outDir = path.join(process.cwd(), 'output');
      fs.mkdirSync(outDir, { recursive: true });
      const outPath = path.join(outDir, `timetracking_categories_${Date.now()}.json`);
      fs.writeFileSync(outPath, JSON.stringify(categories, null, 2));
      console.log(`\n✓ Guardado en ${outPath}`);
    }

  } catch (err) {
    if (err.response) {
      console.error('Error HTTP', err.response.status, err.response.statusText);
      console.error(JSON.stringify(err.response.data, null, 2));
    } else {
      console.error('Error:', err.message);
    }
    process.exit(1);
  }
}

main();
