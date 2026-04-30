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

// users to include and categories to exclude
const TARGET_USER_IDS = [13, 14];
const EXCLUDE_CATEGORY_IDS = [9, 10];

function startOfWeekMonday(date) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = (day + 6) % 7;
  d.setHours(0,0,0,0);
  d.setDate(d.getDate() - diff);
  return d;
}

function toIsoNoMs(d) {
  return d.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

// compute last work week's Monday 00:00:00 and Friday 23:59:59.999 (Mon-Fri)
const now = new Date();
const thisMonday = startOfWeekMonday(now);
const lastMonday = new Date(thisMonday);
lastMonday.setDate(thisMonday.getDate() - 7);
const lastFriday = new Date(lastMonday);
lastFriday.setDate(lastMonday.getDate() + 4);
lastFriday.setHours(23,59,59,999);

const fromIso = toIsoNoMs(lastMonday);
const toIso = toIsoNoMs(lastFriday);

const endpoint = 'timetracking';
const url = new URL(endpoint, BASE).toString();

async function resolveUserName(id) {
  try {
    const userUrl = new URL('user', BASE).toString();
    const ur = await axios.get(userUrl, { auth: { username: USER, password: PASS }, params: { id }, timeout: 30000 });
    let u = null;
    if (Array.isArray(ur.data)) u = ur.data[0];
    else if (ur.data && typeof ur.data === 'object') u = ur.data.user ?? ur.data.data ?? ur.data;
    return u ? (u.name ?? u.displayName ?? u.fullName ?? u.username ?? null) : null;
  } catch (e) {
    return null;
  }
}

async function main() {
  try {
    console.log(`Requesting week range: from=${fromIso} to=${toIso} for user_ids=${TARGET_USER_IDS.join(',')}`);
    const res = await axios.get(url, {
      auth: { username: USER, password: PASS },
      timeout: 30000,
      params: { from: fromIso, to: toIso }
    });

    const raw = res.data;
    const list = Array.isArray(raw) ? raw : raw.items || raw.data || [];

    const outDir = path.join(process.cwd(), 'output');
    fs.mkdirSync(outDir, { recursive: true });

    const combinedFull = [];
    const combinedSummaries = [];

    for (const uid of TARGET_USER_IDS) {
      const entries = (Array.isArray(list) ? list : []).filter(it => String(it.user_id) === String(uid))
        .filter(it => {
          const cat = it.timetracking_category_id ?? it.category_id ?? it.timetracking_category;
          if (cat !== undefined && cat !== null) {
            if (EXCLUDE_CATEGORY_IDS.includes(Number(cat))) return false;
          }
          return true;
        });

      const totalSeconds = entries.reduce((acc, it) => acc + (Number(it.total ?? it.duration ?? 0) || 0), 0);
      const summary = {
        user_id: String(uid),
        user_name: await resolveUserName(uid),
        total_seconds: totalSeconds,
        total_hours: Math.round((totalSeconds / 3600) * 100) / 100,
        entries: entries.length
      };

      // per-user full and summary
      const userFullName = `timetracking_user_${uid}_weekly_full_${Date.now()}.json`;
      fs.writeFileSync(path.join(outDir, userFullName), JSON.stringify(entries, null, 2));
      const userAggName = `timetracking_user_${uid}_weekly_hours_${Date.now()}.json`;
      fs.writeFileSync(path.join(outDir, userAggName), JSON.stringify(summary, null, 2));

      combinedFull.push(...entries.map(e => ({ ...e, _user_id: uid })));
      combinedSummaries.push(summary);
    }

    // combined outputs
    const combinedFullName = `timetracking_users_weekly_full_${Date.now()}.json`;
    const combinedAggName = `timetracking_users_weekly_hours_${Date.now()}.json`;
    fs.writeFileSync(path.join(outDir, combinedFullName), JSON.stringify(combinedFull, null, 2));
    fs.writeFileSync(path.join(outDir, combinedAggName), JSON.stringify(combinedSummaries, null, 2));

    console.log('Wrote per-user and combined weekly outputs:');
    console.log('-', combinedFullName);
    console.log('-', combinedAggName);
    console.log('Summaries:', JSON.stringify(combinedSummaries, null, 2));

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
