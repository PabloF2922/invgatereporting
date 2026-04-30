#!/usr/bin/env node
require('dotenv').config();
const axios = require('axios');
const fs = require('fs');
const path = require('path');

const BASE = process.env.INV_BASE_URL || 'https://geocom.sd.cloud.invgate.net/api/v1/';
const USER = process.env.INV_USER;
const PASS = process.env.INV_PASS;
const auth = { username: USER, password: PASS };

if (!USER || !PASS) {
  console.error('Faltan INV_USER o INV_PASS en .env');
  process.exit(1);
}

// Argumento opcional: filtrar por helpdesk ID
const filterHelpdesk = process.argv[2] ? parseInt(process.argv[2]) : null;

async function get(endpoint) {
  const url = new URL(endpoint, BASE).toString();
  const res = await axios.get(url, { auth, timeout: 30000 });
  return res.data;
}

async function main() {
  try {
    // 1. Obtener helpdesks
    console.log('\n=== HELPDESKS ===');
    const helpdesksRaw = await get('helpdesks');
    const helpdesks = Array.isArray(helpdesksRaw) ? helpdesksRaw : helpdesksRaw.items || helpdesksRaw.data || [];
    helpdesks.forEach(h => console.log(`  [${h.id}] ${h.name}`));

    // Filtrar helpdesks a procesar
    const targets = filterHelpdesk
      ? helpdesks.filter(h => h.id === filterHelpdesk)
      : helpdesks;

    if (targets.length === 0) {
      console.error(`No se encontró helpdesk con ID ${filterHelpdesk}`);
      process.exit(1);
    }

    // 2. Para cada helpdesk, obtener helpdesksandlevels
    const agentMap = {}; // user_id -> datos del usuario
    const result = [];

    for (const hd of targets) {
      console.log(`\n=== HELPDESK [${hd.id}] ${hd.name} — niveles y agentes ===`);
      let levels;
      try {
        levels = await get(`helpdesksandlevels?id=${hd.id}`);
      } catch (e) {
        console.warn(`  No se pudo obtener niveles para helpdesk ${hd.id}: ${e.message}`);
        continue;
      }

      const levelList = Array.isArray(levels) ? levels : levels.items || levels.data || [levels];

      // Separar registro raíz (leads) de niveles operativos (equipo real)
      const rootRecord = levelList.find(l => l.id === hd.id);
      const teamLevels = levelList.filter(l => l.parent_id === hd.id);

      // Resolver todos los IDs relevantes
      const allIds = new Set();
      if (rootRecord) (rootRecord.members_ids || []).forEach(id => allIds.add(id));
      teamLevels.forEach(l => (l.members_ids || []).forEach(id => allIds.add(id)));

      for (const uid of allIds) {
        if (agentMap[uid]) continue;
        try {
          const userData = await get(`user?id=${uid}`);
          agentMap[uid] = {
            id: uid,
            name: userData.name ?? userData.display_name ?? userData.fullname ?? `Usuario ${uid}`,
            email: userData.email ?? null,
            role: userData.role ?? null,
          };
        } catch (e) {
          agentMap[uid] = { id: uid, name: `Usuario ${uid}`, email: null, role: null };
        }
      }

      const leadIds = rootRecord ? (rootRecord.members_ids || []) : [];
      const teamIds = [...new Set(teamLevels.flatMap(l => l.members_ids || []))];

      console.log(`  Leads:  ${leadIds.map(id => agentMap[id]?.name || id).join(', ') || '(ninguno)'}`);
      console.log(`  Equipo: ${teamIds.map(id => agentMap[id]?.name || id).join(', ') || '(ninguno)'}`);

      result.push({
        helpdesk_id: hd.id,
        helpdesk_name: hd.name,
        leads: leadIds.map(uid => agentMap[uid] || { id: uid }),
        team: teamIds.map(uid => agentMap[uid] || { id: uid }),
        levels: teamLevels.map(l => ({
          level_id: l.id,
          level_name: l.name ?? null,
          members: (l.members_ids || []).map(uid => agentMap[uid] || { id: uid }),
        })),
      });
    }

    // Mostrar agentes resueltos
    console.log('\n=== AGENTES RESUELTOS ===');
    Object.values(agentMap).forEach(a =>
      console.log(`  [${a.id}] ${a.name}${a.email ? ' — ' + a.email : ''}`)
    );

    // Guardar output
    const outDir = path.join(process.cwd(), 'output');
    fs.mkdirSync(outDir, { recursive: true });
    const suffix = filterHelpdesk ? `_hd${filterHelpdesk}` : '';
    const outPath = path.join(outDir, `helpdesk_agents${suffix}_${Date.now()}.json`);
    fs.writeFileSync(outPath, JSON.stringify(result, null, 2));
    console.log(`\nGuardado en: ${outPath}`);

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
