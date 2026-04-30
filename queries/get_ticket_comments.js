#!/usr/bin/env node
// Obtiene comentarios/audit de un ticket (incluye cambios de estado/SLA)
// Uso: node queries/get_ticket_comments.js <ticket_id>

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
  console.error('Uso: node queries/get_ticket_comments.js <ticket_id>');
  process.exit(1);
}

const auth = { username: USER, password: PASS };

async function tryEndpoint(name, endpoint, params) {
  const url = new URL(endpoint, BASE).toString();
  console.log(`\n→ ${name}: ${url}`);
  console.log(`  Params:`, JSON.stringify(params));
  
  try {
    const res = await axios.get(url, { auth, timeout: 15000, params });
    console.log('✓ OK - Status:', res.status);
    
    const outDir = path.join(process.cwd(), 'output');
    fs.mkdirSync(outDir, { recursive: true });
    const safeName = name.replace(/[\/\?\s]/g, '_');
    const outPath = path.join(outDir, `ticket_${TICKET_ID}_${safeName}_${Date.now()}.json`);
    fs.writeFileSync(outPath, JSON.stringify(res.data, null, 2));
    
    console.log('  Guardado en:', outPath);
    
    // Mostrar estructura
    if (typeof res.data === 'object') {
      console.log('  Estructura:', Object.keys(res.data));
    }
    
    return { name, success: true, data: res.data, file: outPath };
  } catch (err) {
    if (err.response) {
      console.log(`✗ Error ${err.response.status}: ${err.response.statusText}`);
      if (err.response.data && typeof err.response.data === 'object') {
        console.log('  Mensaje:', JSON.stringify(err.response.data));
      }
    } else {
      console.log('✗ Error:', err.message);
    }
    return { name, success: false, error: err.message };
  }
}

async function main() {
  console.log(`\n=== Buscando historial del ticket #${TICKET_ID} ===`);
  
  const tests = [
    { name: 'Comments', endpoint: 'comments', params: { incident_id: TICKET_ID } },
    { name: 'Incident Comments', endpoint: 'incidents.comments', params: { incident_id: TICKET_ID } },
    { name: 'Audit', endpoint: 'audit', params: { incident_id: TICKET_ID } },
    { name: 'Incident Audit', endpoint: 'incident.audit', params: { incident_id: TICKET_ID } },
    { name: 'Timeline', endpoint: 'timeline', params: { incident_id: TICKET_ID } },
    { name: 'Comments Array', endpoint: 'comments', params: { ids: [TICKET_ID] } },
    { name: 'Incident with events', endpoint: 'incidents', params: { ids: [TICKET_ID], expand: 'events' } },
    { name: 'Incident with comments', endpoint: 'incidents', params: { ids: [TICKET_ID], expand: 'comments' } },
    { name: 'Incident with audit', endpoint: 'incidents', params: { ids: [TICKET_ID], expand: 'audit' } },
  ];
  
  const results = [];
  for (const test of tests) {
    const result = await tryEndpoint(test.name, test.endpoint, test.params);
    results.push(result);
    await new Promise(resolve => setTimeout(resolve, 300));
  }
  
  console.log('\n\n=== RESUMEN ===');
  const successful = results.filter(r => r.success);
  console.log(`\nEndpoints exitosos: ${successful.length}/${results.length}`);
  
  if (successful.length > 0) {
    console.log('\n✓ Endpoints que funcionaron:');
    successful.forEach(r => {
      console.log(`  - ${r.name}`);
      console.log(`    ${r.file}`);
    });
  }
}

main();
