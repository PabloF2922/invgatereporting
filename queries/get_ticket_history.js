#!/usr/bin/env node
// Intenta obtener el historial/auditoría de un ticket
// Uso: node queries/get_ticket_history.js <ticket_id>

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

const TICKET_ID = process.argv[2] ? parseInt(process.argv[2], 10) : null;

if (!TICKET_ID) {
  console.error('Uso: node queries/get_ticket_history.js <ticket_id>');
  process.exit(1);
}

const auth = { username: USER, password: PASS };

// Intentamos varios endpoints posibles para el historial
const endpoints = [
  `incidents/${TICKET_ID}/timeline`,
  `incidents/${TICKET_ID}/events`,
  `incidents/${TICKET_ID}/audit`,
  `incidents/${TICKET_ID}/history`,
  `incidents/${TICKET_ID}/comments`,
  `incidents.audit?incident_id=${TICKET_ID}`,
  `activity?incident_id=${TICKET_ID}`,
  `timeline?incident_id=${TICKET_ID}`,
];

async function tryEndpoint(endpoint) {
  const url = new URL(endpoint, BASE).toString();
  console.log(`\n→ Probando: ${url}`);
  
  try {
    const res = await axios.get(url, { auth, timeout: 15000 });
    console.log('✓ OK - Status:', res.status);
    
    const outDir = path.join(process.cwd(), 'output');
    fs.mkdirSync(outDir, { recursive: true });
    const safeName = endpoint.replace(/[\/\?=]/g, '_');
    const outPath = path.join(outDir, `ticket_${TICKET_ID}_${safeName}_${Date.now()}.json`);
    fs.writeFileSync(outPath, JSON.stringify(res.data, null, 2));
    
    console.log('  Guardado en:', outPath);
    console.log('  Preview:', JSON.stringify(res.data).substring(0, 200) + '...');
    
    return { endpoint, success: true, data: res.data };
  } catch (err) {
    if (err.response) {
      console.log(`✗ Error ${err.response.status}: ${err.response.statusText}`);
      if (err.response.data) {
        console.log('  Mensaje:', JSON.stringify(err.response.data).substring(0, 150));
      }
    } else {
      console.log('✗ Error:', err.message);
    }
    return { endpoint, success: false, error: err.message };
  }
}

async function main() {
  console.log(`\n=== Explorando historial del ticket #${TICKET_ID} ===`);
  
  const results = [];
  for (const endpoint of endpoints) {
    const result = await tryEndpoint(endpoint);
    results.push(result);
    await new Promise(resolve => setTimeout(resolve, 500)); // pequeña pausa entre requests
  }
  
  console.log('\n\n=== RESUMEN ===');
  const successful = results.filter(r => r.success);
  console.log(`\nEndpoints exitosos: ${successful.length}/${results.length}`);
  
  if (successful.length > 0) {
    console.log('\nEndpoints que funcionaron:');
    successful.forEach(r => console.log(`  ✓ ${r.endpoint}`));
  } else {
    console.log('\n⚠ Ningún endpoint devolvió datos. Es posible que:');
    console.log('  - El historial no esté disponible en la API REST');
    console.log('  - Se requiera un endpoint diferente o parámetros específicos');
    console.log('  - El acceso al historial requiera permisos especiales');
  }
}

main();
