const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const EPOCH = new Date('2010-01-01');
const dayId = (dateStr) => Math.round((new Date(dateStr) - EPOCH) / 86400000) + 1;
const toDate = (dayId) => new Date(EPOCH.getTime() + (dayId - 1) * 86400000).toISOString().split('T')[0];

// Leer el archivo de tickets abiertos del 25 de marzo
const ticketsOpen = JSON.parse(fs.readFileSync(path.join(ROOT, 'output/tickets_open_14_20260325_1776362473861.json'), 'utf8'));

console.log('\nTickets abiertos el 25 de marzo 2026 que contengan "porto" o sean sobre SQL Server:\n');

ticketsOpen.forEach(t => {
  const ticketData = JSON.stringify(t).toLowerCase();
  const id = t.request_id || t.id;
  
  // Buscar tickets de Portoservicios o con SQL
  if (ticketData.includes('porto') || ticketData.includes('sqlserver') || 
      ticketData.includes('sql server') || ticketData.includes('172.38')) {
    console.log(`ID: ${id}`);
    console.log(`Creation time: ${toDate(t.creation_time)}`);
    console.log(`Status: ${t.status}`);
    console.log('---');
  }
});

// Buscar también en todos los tickets recientes
const allTickets = JSON.parse(fs.readFileSync('output/search_14_1776362578609.json', 'utf8'));
console.log('\n\nTodos los tickets de 2026 que contengan "porto":\n');

allTickets.forEach(t => {
  const ticketData = JSON.stringify(t).toLowerCase();
  if (ticketData.includes('porto')) {
    console.log(`ID: ${t.request_id?.id || t.id}`);
    console.log(`Título: ${t.request_id?.title || 'N/A'}`);
    console.log(`Fecha: ${toDate(t.creation_time)}`);
    console.log('---');
  }
});
