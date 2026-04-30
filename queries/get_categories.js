#!/usr/bin/env node
// Lista todas las categorías de tickets disponibles
// Uso: node queries/get_categories.js [--save]
// Usar --save para guardar el resultado en output/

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

const SAVE_TO_FILE = process.argv.includes('--save');
const auth = { username: USER, password: PASS };
const timeout = 30000;

async function main() {
  try {
    console.log('\n=== Categorías de Tickets Disponibles ===\n');
    console.log('Consultando endpoint OLAP...');

    const url = `${OLAP_BASE}categories`;
    const res = await axios.get(url, { auth, timeout });
    
    const categories = res.data.records || [];
    console.log(`\nTotal de categorías encontradas: ${categories.length}\n`);

    // Ordenar por ID
    categories.sort((a, b) => a.id - b.id);

    // Mostrar en consola
    console.log('─'.repeat(80));
    console.log(`${'ID'.padEnd(6)} ${'Nombre de Categoría'.padEnd(70)}`);
    console.log('─'.repeat(80));
    
    for (const cat of categories) {
      const id = String(cat.id).padEnd(6);
      const name = (cat.category || cat.name || 'Sin nombre').substring(0, 70);
      console.log(`${id} ${name}`);
    }
    
    console.log('─'.repeat(80));

    // Guardar a archivo si se pidió
    if (SAVE_TO_FILE) {
      const outDir = path.join(process.cwd(), 'output');
      fs.mkdirSync(outDir, { recursive: true });
      const outPath = path.join(outDir, `categories_${Date.now()}.json`);
      fs.writeFileSync(outPath, JSON.stringify(categories, null, 2));
      console.log(`\n✓ Guardado en ${outPath}`);
    }

    // Mostrar categorías relevantes al final
    console.log('\n💡 Tip: Para filtrar por categorías en otros scripts:');
    console.log('   - En get_sla_overdue.js: node queries/get_sla_overdue.js 12 2025-11 38,137,185');
    console.log('   - Para excluir: node queries/get_sla_overdue.js 12 2025-11 all 9,10,15\n');

  } catch (err) {
    if (err.response) {
      console.error('Error HTTP', err.response.status, err.response.statusText);
      try { 
        console.error(JSON.stringify(err.response.data, null, 2)); 
      } catch (e) {}
    } else {
      console.error('Error', err.message || err);
    }
    process.exit(1);
  }
}

main();
