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

function startOfWeekMonday(date) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = (day + 6) % 7;
  d.setHours(0,0,0,0);
  d.setDate(d.getDate() - diff);
  return d;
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

function toIsoNoMs(d) {
  return d.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

const fromIso = toIsoNoMs(from);
const toIso = toIsoNoMs(to);

const endpoint = 'timetracking';
const url = new URL(endpoint, BASE).toString();

// user cache file
const outDirRoot = path.join(process.cwd(), 'output');
const userCachePath = path.join(outDirRoot, 'user_cache.json');

async function loadUserCache() {
  try {
    if (fs.existsSync(userCachePath)) {
      const raw = fs.readFileSync(userCachePath, 'utf8');
      return JSON.parse(raw);
    }
  } catch (e) {}
  return {};
}

async function saveUserCache(cache) {
  try {
    fs.mkdirSync(outDirRoot, { recursive: true });
    fs.writeFileSync(userCachePath, JSON.stringify(cache, null, 2));
  } catch (e) {}
}

// Try bulk fetch of users via /users?ids=1,2,3 — fallback to per-id fetch
async function fetchNamesForIds(ids, auth) {
  const idList = ids.filter(Boolean).map(String);
  const result = {};
  if (idList.length === 0) return result;

  // Attempt bulk GET /users?ids=1,2,3
  try {
    const bulkUrl = new URL('users', BASE).toString();
    const res = await axios.get(bulkUrl, { auth, params: { ids: idList.join(',') }, timeout: 30000 });
    const users = Array.isArray(res.data) ? res.data : res.data.items || res.data.data || [];
    users.forEach(u => {
      const id = u.id ?? u.user_id ?? u._id ?? String(u.id);
      const name = u.name ?? u.displayName ?? u.fullName ?? u.username ?? String(id);
      if (id !== undefined) result[String(id)] = name;
    });
    return result;
  } catch (e) {
    // ignore and fallback
  }

  // Fallback: one-by-one
  await Promise.all(idList.map(async id => {
    try {
      const res = await axios.get(new URL(`users/${id}`, BASE).toString(), { auth, timeout: 30000 });
      const u = res.data;
      const name = u.name ?? u.displayName ?? u.fullName ?? u.username ?? String(id);
      result[String(id)] = name;
    } catch (e) {
      // leave undefined
    }
  }));

  return result;
}

async function main() {
  try {
    console.log(`Requesting Friday range: from=${fromIso} to=${toIso}`);
    const res = await axios.get(url, {
      auth: { username: USER, password: PASS },
      timeout: 30000,
      params: { from: fromIso, to: toIso }
    });

    const raw = res.data;
    const list = Array.isArray(raw) ? raw : raw.items || raw.data || [];

    const outDir = outDirRoot;
    fs.mkdirSync(outDir, { recursive: true });

    const fullName = `timetracking_friday_full_${Date.now()}.json`;
    const fullPath = path.join(outDir, fullName);
    fs.writeFileSync(fullPath, JSON.stringify(list, null, 2));
    console.log('Wrote full Friday data to', fullPath);

    // Aggregate by user_id only
    const agg = {};
    (Array.isArray(list) ? list : []).forEach(item => {
      const uidRaw = item.user_id;
      if (uidRaw === undefined || uidRaw === null) return;
      const uid = String(uidRaw);
      const seconds = Number(item.total ?? item.duration ?? 0) || 0;
      if (!agg[uid]) agg[uid] = { user_id: uid, total_seconds: 0, entries: 0 };
      agg[uid].total_seconds += seconds;
      agg[uid].entries += 1;
    });

    // load cache, fetch missing names, attach names to aggregated results
    const cache = await loadUserCache();
    const idsToFetch = Object.keys(agg).filter(id => !cache[id]);
    if (idsToFetch.length > 0) {
      const fetched = await fetchNamesForIds(idsToFetch, { username: USER, password: PASS });
      Object.assign(cache, fetched);
      await saveUserCache(cache);
    }

    const aggregated = Object.values(agg).map(a => ({
      user_id: a.user_id,
      user_name: cache[a.user_id] || null,
      total_seconds: a.total_seconds,
      total_hours: Math.round((a.total_seconds / 3600) * 100) / 100,
      entries: a.entries
    }));

    const aggName = `timetracking_friday_hours_${Date.now()}.json`;
    const aggPath = path.join(outDir, aggName);
    fs.writeFileSync(aggPath, JSON.stringify(aggregated, null, 2));
    console.log('Wrote aggregated Friday hours to', aggPath);

    console.log('Sample response (first 3 entries):');
    console.log(JSON.stringify((Array.isArray(list) ? list.slice(0,3) : []).map(x=>x), null, 2));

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
