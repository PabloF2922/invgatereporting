const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'output/search_14_1776362578609.json'), 'utf8'));

const EPOCH = new Date('2010-01-01');
const toDate = (dayId) => new Date(EPOCH.getTime() + (dayId - 1) * 86400000).toISOString().split('T')[0];

// Filtrar tickets creados cerca del 25 de marzo (dayId 5928)
const tickets = data.filter(t => t.creation_time >= 5925 && t.creation_time <= 5930);

console.log('Tickets con SQL creados entre 22-27 marzo 2026:\n');
tickets.forEach(t => {
  console.log(`ID: ${t.request_id?.id || t.id}`);
  console.log(`Título: ${t.request_id?.title || 'N/A'}`);
  console.log(`Fecha creación: ${toDate(t.creation_time)} (dayId: ${t.creation_time})`);
  console.log(`Cliente:`, t.request_id?.custom_fields || {});
  console.log('---\n');
});
