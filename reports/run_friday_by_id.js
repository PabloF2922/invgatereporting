#!/usr/bin/env node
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

const TARGET_USER_IDS = [14, 13];
// categories to exclude (extras)
const EXCLUDE_CATEGORY_IDS = [9, 10];

function startOfWeekMonday(date) {
  const d = new Date(date);
  const day = d.getDay(); // 0 (Sun) - 6 (Sat)
  const diff = (day + 6) % 7;
  d.setHours(0,0,0,0);
  d.setDate(d.getDate() - diff);
  return d;
}

function toIsoNoMs(d) {
  return d.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

// compute last week's Friday (Mon-Fri week) -> only that Friday
const now = new Date();
const thisMonday = startOfWeekMonday(now);
const lastMonday = new Date(thisMonday);
lastMonday.setDate(thisMonday.getDate() - 7);
const friday = new Date(lastMonday);
friday.setDate(lastMonday.getDate() + 4); // Monday + 4 = Friday
const from = new Date(friday);
from.setHours(0,0,0,0);
const to = new Date(friday);
to.setHours(23,59,59,999);

const fromIso = toIsoNoMs(from);
const toIso = toIsoNoMs(to);

const endpoint = 'timetracking';
const url = new URL(endpoint, BASE).toString();

async function main() {
  try {
    console.log(`Requesting range: from=${fromIso} to=${toIso} for user_ids=${TARGET_USER_IDS.join(',')}`);
    const res = await axios.get(url, {
      auth: { username: USER, password: PASS },
      timeout: 30000,
      params: { from: fromIso, to: toIso }
    });

    const raw = res.data;
    const list = Array.isArray(raw) ? raw : raw.items || raw.data || [];

    const outDir = path.join(process.cwd(), 'output');
    fs.mkdirSync(outDir, { recursive: true });

    // Prepare combined outputs
    const combinedFull = [];
    const combinedSummaries = [];

    // For each target user id, filter, exclude categories, aggregate and resolve name
    for (const TARGET_USER_ID of TARGET_USER_IDS) {
      const byUser = (Array.isArray(list) ? list : [])
        .filter(it => String(it.user_id) === String(TARGET_USER_ID))
        .filter(it => {
          const cat = it.timetracking_category_id ?? it.category_id ?? it.timetracking_category;
          if (cat !== undefined && cat !== null) {
            const cnum = Number(cat);
            if (EXCLUDE_CATEGORY_IDS.includes(cnum)) return false;
          }
          return true;
        });

      const fullName = `timetracking_user_${TARGET_USER_ID}_friday_full_${Date.now()}.json`;
      const fullPath = path.join(outDir, fullName);
      fs.writeFileSync(fullPath, JSON.stringify(byUser, null, 2));
      console.log('Wrote user full data to', fullPath);

      const totalSeconds = byUser.reduce((acc, it) => acc + (Number(it.total ?? it.duration ?? 0) || 0), 0);
      const entries = byUser.length;

      // resolve user name for the specific id via /user?id=
      let userName = null;
      try {
        const userUrl = new URL('user', BASE).toString();
        const ur = await axios.get(userUrl, { auth: { username: USER, password: PASS }, params: { id: TARGET_USER_ID }, timeout: 30000 });
        let u = null;
        if (Array.isArray(ur.data)) u = ur.data[0];
        else if (ur.data && typeof ur.data === 'object') u = ur.data.user ?? ur.data.data ?? ur.data;
        userName = u ? (u.name ?? u.displayName ?? u.fullName ?? u.username ?? null) : null;
        console.log(`Resolved user_name for ${TARGET_USER_ID} via /user?id= :`, userName);
      } catch (e) {
        console.error(`Fetch /user?id=${TARGET_USER_ID} failed:`, e.response ? e.response.status : e.message);
      }

      const summary = {
        user_id: String(TARGET_USER_ID),
        user_name: userName,
        total_seconds: totalSeconds,
        total_hours: Math.round((totalSeconds / 3600) * 100) / 100,
        entries
      };
      const aggName = `timetracking_user_${TARGET_USER_ID}_friday_hours_${Date.now()}.json`;
      const aggPath = path.join(outDir, aggName);
      fs.writeFileSync(aggPath, JSON.stringify(summary, null, 2));
      console.log('Wrote user aggregated hours to', aggPath);

      // add to combined outputs
      combinedFull.push(...byUser.map(it => ({ ...it, _user_id: TARGET_USER_ID })));
      combinedSummaries.push(summary);

      console.log('Summary:', JSON.stringify(summary, null, 2));
    }

    // write combined full and combined summary files
    try {
      const combinedFullName = `timetracking_users_friday_full_${Date.now()}.json`;
      const combinedFullPath = path.join(outDir, combinedFullName);
      fs.writeFileSync(combinedFullPath, JSON.stringify(combinedFull, null, 2));
      console.log('Wrote combined full data to', combinedFullPath);

      const combinedAggName = `timetracking_users_friday_hours_${Date.now()}.json`;
      const combinedAggPath = path.join(outDir, combinedAggName);
      fs.writeFileSync(combinedAggPath, JSON.stringify(combinedSummaries, null, 2));
      console.log('Wrote combined aggregated hours to', combinedAggPath);
    } catch (e) {
      console.error('Failed writing combined outputs:', e.message || e);
    }
  } catch (err) {
    if (err.response) {
      console.error('Error HTTP', err.response.status, err.response.statusText);
      try { console.error(JSON.stringify(err.response.data, null, 2)); } catch (e) {}
    } else {
      console.error('Error', err.message || err);
    }
    process.exit(1);
  }
}

main();
