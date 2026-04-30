#!/usr/bin/env node
// Tickets con SLA de primera respuesta EXCEDIDO para un helpdesk y período dado
// Uso: node queries/get_sla_overdue.js [helpdesk_id] [año-mes] [category_ids]
// Ejemplo: node queries/get_sla_overdue.js 12 2025-11
// Ejemplo con filtro de categorias: node queries/get_sla_overdue.js 12 2025-11 38,137,185
//
// ── APRENDIZAJES CLAVE DE LA API OLAP ─────────────────────────────────────────
// 1. PAGINACIÓN: usar page=x,z (ej: page=1,5000). El timestamp NO funciona para paginar.
// 2. FILTROS: filter=campo,op,valor (sin corchetes). Operadores: eq, ge, le, gt, lt
//    Múltiples filtros: &filter=...&filter=...
// 3. JOIN: join=requests_details y join=users enriquece en una sola llamada.
//    Con join activo, los campos joinados se vuelven objetos (ej: request_id.id, request_id.title)
// 4. creation_time: es un ID de día. ID 1 = 2010-01-01, incremental +1 por día.
//    Calcular con: Math.round((new Date(fecha) - new Date('2010-01-01')) / 86400000) + 1
// 5. IDs de helpdesk en OLAP difieren del API regular:
//    OLAP hd12 = Mesa de Servicio | hd5 = DBA | hd7 = Infraestructura
//    hd3 = Telecomunicaciones | hd836 = SegInfo
// 6. El campo de ID de ticket en OLAP es request_id (no incident)
// 7. El endpoint api-olap/v1 base es distinto de api/v1 (API regular)
// ──────────────────────────────────────────────────────────────────────────────

require('dotenv').config();
const axios = require('axios');
const fs   = require('fs');
const path = require('path');

const OLAP_BASE = 'https://geocom.sd.cloud.invgate.net/api-olap/v1/records/';
const USER = process.env.INV_USER;
const PASS = process.env.INV_PASS;

if (!USER || !PASS) {
  console.error('Faltan INV_USER o INV_PASS en .env');
  process.exit(1);
}

const HELPDESK_ID   = process.argv[2] || '12'; // 12 = Mesa de Servicio en la OLAP
const PERIOD        = process.argv[3] || '2025-11';
const CATEGORY_IDS  = (process.argv[4] && process.argv[4] !== 'all') ? process.argv[4].split(',').map(s => s.trim()).filter(Boolean) : [];
const EXCLUDE_IDS   = process.argv[5] ? new Set(process.argv[5].split(',').map(s => Number(s.trim()))) : new Set();
const [year, month] = PERIOD.split('-').map(Number);
const lastDay = new Date(year, month, 0).getDate();

// creation_time en la OLAP es un ID de día: ID 1 = 2010-01-01
// Calculamos el rango de IDs para el mes dado
const EPOCH = new Date('2010-01-01');
const dayId = (dateStr) => Math.round((new Date(dateStr) - EPOCH) / 86400000) + 1;
const creationFrom = dayId(`${year}-${String(month).padStart(2,'0')}-01`);
const creationTo   = dayId(`${year}-${String(month).padStart(2,'0')}-${String(lastDay).padStart(2,'0')}`);

const auth    = { username: USER, password: PASS };
const timeout = 60000;
const PAGE_SIZE = 5000;

// Trae todas las páginas con paginación real page=x,z
async function fetchAllPages(endpoint, params = '') {
  const all = [];
  let page = 1;
  while (true) {
    const url = `${OLAP_BASE}${endpoint}?${params}&page=${page},${PAGE_SIZE}`;
    const res = await axios.get(url, { auth, timeout });
    const records = res.data.records || [];
    const total   = res.data.results;
    all.push(...records);
    console.log(`  p${page}: ${records.length} registros (total declarado: ${total}, acumulado: ${all.length})`);
    if (records.length < PAGE_SIZE) break;
    if (total && all.length >= total) break;
    page++;
  }
  return all;
}

async function main() {
  try {
    const dateFrom = `${year}-${String(month).padStart(2,'0')}-01`;
    const dateTo   = `${year}-${String(month).padStart(2,'0')}-${String(lastDay).padStart(2,'0')}`;
    const catLabel = CATEGORY_IDS.length ? ` | Categorías: [${CATEGORY_IDS.join(', ')}]` : '';
    console.log(`\n=== SLA Primera Respuesta EXCEDIDO ===`);
    console.log(`Mesa: hd${HELPDESK_ID} | Período: ${dateFrom} → ${dateTo}${catLabel}`);
    console.log(`creation_time IDs: ${creationFrom} → ${creationTo}\n`);

    // 1. Tickets con SLA excedido en la mesa, creados en el período
    //    Filtramos por helpdesk + is_sla_first_response_overdue + rango de creation_time
    //    join=requests_details y join=users para obtener título y agente en una sola llamada
    const paramsOverdue = [
      `filter=helpdesk,eq,${HELPDESK_ID}`,
      `filter=is_sla_first_response_overdue,eq,1`,
      `filter=creation_time,ge,${creationFrom}`,
      `filter=creation_time,le,${creationTo}`,
      `join=requests_details`,
      `join=users`
    ].join('&');

    console.log('Descargando tickets con SLA excedido en el período...');
    let inPeriod = await fetchAllPages('requests', paramsOverdue);
    // Filtro de categorías del lado cliente (inclusión y exclusión)
    if (CATEGORY_IDS.length) {
      const catSet = new Set(CATEGORY_IDS.map(Number));
      inPeriod = inPeriod.filter(t => catSet.has(Number(t.category)));
    }
    if (EXCLUDE_IDS.size) {
      inPeriod = inPeriod.filter(t => !EXCLUDE_IDS.has(Number(t.category)));
    }
    console.log(`\nTotal tickets SLA excedido en el período: ${inPeriod.length}`);

    // 2. Todos los tickets con SLA en el período para calcular % cumplimiento
    console.log('\nDescargando TODOS los tickets con SLA del período...');
    const paramsTotal = [
      `filter=helpdesk,eq,${HELPDESK_ID}`,
      `filter=has_sla_first_response,eq,1`,
      `filter=creation_time,ge,${creationFrom}`,
      `filter=creation_time,le,${creationTo}`
    ].join('&');
    let allInPeriod = await fetchAllPages('requests', paramsTotal);
    // Filtro de categorías del lado cliente
    if (CATEGORY_IDS.length) {
      const catSet = new Set(CATEGORY_IDS.map(Number));
      allInPeriod = allInPeriod.filter(t => catSet.has(Number(t.category)));
    }
    if (EXCLUDE_IDS.size) {
      allInPeriod = allInPeriod.filter(t => !EXCLUDE_IDS.has(Number(t.category)));
    }
    const totalWithSla    = allInPeriod.length;
    const overdueInPeriod = inPeriod.length;
    const pctCumplido = totalWithSla > 0
      ? (((totalWithSla - overdueInPeriod) / totalWithSla) * 100).toFixed(1)
      : 'N/A';

    // Desglose por categoría (usando allInPeriod que tiene todos los tickets con SLA)
    // Cargar nombres de categorías
    const catsRes = await axios.get(`${OLAP_BASE}categories`, { auth, timeout });
    const catNames = {};
    for (const c of (catsRes.data.records || [])) catNames[c.id] = c.category;

    const catBreakdown = {};
    for (const t of allInPeriod) {
      const cid = Number(t.category);
      if (!catBreakdown[cid]) catBreakdown[cid] = { name: catNames[cid] || `cat_${cid}`, total: 0, overdue: 0 };
      catBreakdown[cid].total++;
      if (t.is_sla_first_response_overdue === 1) catBreakdown[cid].overdue++;
    }
    const sortedCats = Object.entries(catBreakdown).sort((a, b) => b[1].total - a[1].total);

    console.log(`\n→ ${totalWithSla} tickets con SLA en el período`);
    console.log(`→ ${overdueInPeriod} excedidos | ${totalWithSla - overdueInPeriod} cumplidos`);
    console.log(`→ % cumplimiento: ${pctCumplido}%`);
    console.log('\nDesglose por categoría:');
    console.log('─'.repeat(80));
    console.log('ID     Total  Exc  Categoría');
    console.log('─'.repeat(80));
    for (const [cid, data] of sortedCats) {
      const name = data.name.substring(0, 55).padEnd(55);
      const total = String(data.total).padStart(5);
      const exc   = String(data.overdue).padStart(3);
      console.log(`${String(cid).padEnd(6)} ${total}  ${exc}  ${name}`);
    }
    console.log('─'.repeat(80));

    if (inPeriod.length === 0) {
      console.log('\nNo se encontraron tickets excedidos en el período.');
      return;
    }

    // 3. Construir filas — con join, request_id y last_agent/user son objetos
    const rows = inPeriod.map(t => ({
      request_id: t.request_id?.id ?? t.request_id,
      titulo:     t.request_id?.title || '(sin título)',
      agente:     t.last_agent?.user || t.user?.user || `user_${t.last_agent}`,
      estado:     t.status,
      prioridad:  t.priority,
      sla_pct:    t.sla_percentage_first_response,
      timestamp:  t.timestamp,
    }));

    rows.sort((a, b) => a.request_id - b.request_id);

    // 5. Mostrar tabla
    console.log('\n' + '─'.repeat(115));
    console.log('Ticket   Agente                   SLA%  Estado  Pri  Modificado   Título');
    console.log('─'.repeat(115));
    for (const r of rows) {
      const titulo  = (r.titulo || '').substring(0, 40).padEnd(40);
      const agente  = (r.agente || '').substring(0, 22).padEnd(22);
      const sla     = String(r.sla_pct ?? '-').padStart(4);
      const estado  = String(r.estado).padStart(6);
      const pri     = String(r.prioridad).padStart(3);
      const ts      = (r.timestamp || '').padEnd(11);
      console.log(`#${String(r.request_id).padEnd(7)} ${agente} ${sla}  ${estado}  ${pri}  ${ts}  ${titulo}`);
    }
    console.log('─'.repeat(115));
    console.log(`\nResumen ${PERIOD} | Mesa hd${HELPDESK_ID}:`);
    console.log(`  Total tickets con SLA: ${totalWithSla}`);
    console.log(`  Excedidos:             ${overdueInPeriod}`);
    console.log(`  Cumplidos:             ${totalWithSla - overdueInPeriod}`);
    console.log(`  % cumplimiento:        ${pctCumplido}%`);
    console.log(pctCumplido < 98 ? '  ⚠ BAJO EL 98% ACUMULADO' : '  ✓ Por encima del 98%');

    // 6. Guardar JSON
    const outDir  = path.join(process.cwd(), 'output');
    fs.mkdirSync(outDir, { recursive: true });
    const outPath = path.join(outDir, `sla_overdue_hd${HELPDESK_ID}_${PERIOD.replace('-','')}_${Date.now()}.json`);
    fs.writeFileSync(outPath, JSON.stringify({
      period: PERIOD, helpdesk: HELPDESK_ID,
      totalWithSla, overdueInPeriod, pctCumplido,
      tickets: rows
    }, null, 2));
    console.log(`\nGuardado en: ${outPath}`);

  } catch (err) {
    console.error('Error:', err.response?.status, err.response?.data || err.message);
  }
}

main();
