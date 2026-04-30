#!/usr/bin/env node
// Obtiene comentarios de un ticket específico
// Uso: node queries/get_ticket_with_comments.js <ticket_id>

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
  console.error('Uso: node queries/get_ticket_with_comments.js <ticket_id>');
  process.exit(1);
}

const auth = { username: USER, password: PASS };

async function main() {
  try {
    // Intentar obtener comentarios
    console.log(`\n=== Obteniendo comentarios del ticket #${TICKET_ID} ===\n`);
    
    const endpoints = [
      { name: 'Replies', url: `replies?incident_id=${TICKET_ID}` },
      { name: 'Comments via params', url: 'comments', params: { incident_id: TICKET_ID } },
      { name: 'Incident replies', url: 'incidents.replies', params: { incident_id: TICKET_ID } },
    ];

    for (const endpoint of endpoints) {
      const url = new URL(endpoint.url, BASE).toString();
      console.log(`→ Probando: ${url}`);
      
      try {
        const res = await axios.get(url, { 
          auth, 
          timeout: 15000,
          params: endpoint.params
        });
        
        console.log('✓ OK - Respuesta recibida\n');
        
        const outDir = path.join(process.cwd(), 'output');
        fs.mkdirSync(outDir, { recursive: true });
        const outPath = path.join(outDir, `ticket_${TICKET_ID}_comments_${Date.now()}.json`);
        fs.writeFileSync(outPath, JSON.stringify(res.data, null, 2));
        
        console.log(`Guardado en: ${outPath}\n`);
        
        // Mostrar comentarios
        const data = res.data;
        let comments = [];
        
        if (Array.isArray(data)) {
          comments = data;
        } else if (data.replies) {
          comments = Array.isArray(data.replies) ? data.replies : Object.values(data.replies);
        } else if (data.comments) {
          comments = Array.isArray(data.comments) ? data.comments : Object.values(data.comments);
        } else if (typeof data === 'object') {
          comments = Object.values(data).filter(v => typeof v === 'object');
        }
        
        console.log(`=== COMENTARIOS (${comments.length}) ===\n`);
        
        comments.forEach((c, i) => {
          console.log(`─── Comentario ${i + 1} ───`);
          console.log(`Usuario: ${c.user_id || c.creator_id || 'N/A'}`);
          console.log(`Fecha: ${c.created_at ? new Date(c.created_at * 1000).toLocaleString() : 'N/A'}`);
          console.log(`Tipo: ${c.is_private ? 'Privado' : 'Público'}`);
          console.log(`Contenido:`);
          const content = c.content || c.comment || c.text || c.body || '';
          console.log(content.substring(0, 500));
          if (content.length > 500) console.log('...');
          console.log('');
        });
        
        return; // Salir si encontramos comentarios
        
      } catch (err) {
        if (err.response) {
          console.log(`✗ Error ${err.response.status}: ${err.response.statusText}\n`);
        } else {
          console.log(`✗ Error: ${err.message}\n`);
        }
      }
    }
    
    console.log('⚠ No se encontró un endpoint válido para comentarios');

  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  }
}

main();
