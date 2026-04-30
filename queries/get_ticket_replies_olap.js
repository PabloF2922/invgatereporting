#!/usr/bin/env node
// Obtiene comentarios/respuestas de un ticket desde OLAP
// Uso: node queries/get_ticket_replies_olap.js <ticket_id>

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

const TICKET_ID = process.argv[2] ? parseInt(process.argv[2], 10) : null;

if (!TICKET_ID) {
  console.error('Uso: node queries/get_ticket_replies_olap.js <ticket_id>');
  process.exit(1);
}

const auth = { username: USER, password: PASS };
const timeout = 30000;

async function main() {
  try {
    console.log(`\n=== Obteniendo comentarios del ticket #${TICKET_ID} ===\n`);
    
    // Buscar en la tabla de replies/comments
    const url = `${OLAP_BASE}replies?filter=request_id,eq,${TICKET_ID}`;
    console.log(`Consultando: ${url}\n`);
    
    const res = await axios.get(url, { auth, timeout });
    const data = res.data;
    
    const outDir = path.join(process.cwd(), 'output');
    fs.mkdirSync(outDir, { recursive: true });
    const outPath = path.join(outDir, `ticket_${TICKET_ID}_replies_${Date.now()}.json`);
    fs.writeFileSync(outPath, JSON.stringify(data, null, 2));
    
    console.log(`Guardado en: ${outPath}\n`);
    
    const replies = data.records || [];
    console.log(`=== RESPUESTAS/COMENTARIOS (${replies.length}) ===\n`);
    
    if (replies.length === 0) {
      console.log('No se encontraron comentarios para este ticket.');
      return;
    }
    
    // Ordenar por timestamp
    replies.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
    
    for (let i = 0; i < replies.length; i++) {
      const r = replies[i];
      console.log(`─── Comentario ${i + 1} ───`);
      console.log(`ID: ${r.id || r.reply_id || 'N/A'}`);
      console.log(`Usuario: ${r.user || r.user_id || 'N/A'}`);
      
      // Convertir timestamp a fecha
      if (r.timestamp) {
        try {
          const date = new Date(r.timestamp);
          console.log(`Fecha: ${date.toLocaleString('es-UY')}`);
        } catch(e) {
          console.log(`Timestamp: ${r.timestamp}`);
        }
      }
      
      console.log(`Tipo: ${r.is_private === 1 ? 'Privado' : 'Público'}`);
      console.log(`Contenido:`);
      
      // Intentar obtener el contenido
      const content = r.content || r.comment || r.text || r.body || r.message || '';
      
      // Si el contenido tiene HTML, intentar limpiarlo un poco
      let cleanContent = content;
      if (typeof cleanContent === 'string') {
        cleanContent = cleanContent
          .replace(/<br\s*\/?>/gi, '\n')
          .replace(/<p>/gi, '\n')
          .replace(/<\/p>/gi, '')
          .replace(/<[^>]+>/g, '')
          .replace(/&nbsp;/g, ' ')
          .replace(/&#xA0;/g, ' ')
          .replace(/&#xE1;/g, 'á')
          .replace(/&#xE9;/g, 'é')
          .replace(/&#xED;/g, 'í')
          .replace(/&#xF3;/g, 'ó')
          .replace(/&#xFA;/g, 'ú')
          .replace(/&#xF1;/g, 'ñ')
          .trim();
      }
      
      console.log(cleanContent || '(sin contenido de texto)');
      console.log('');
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
