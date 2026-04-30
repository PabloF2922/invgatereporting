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

const USER_ID = 14;
const endpoint = `users/${USER_ID}`;
const url = new URL(endpoint, BASE).toString();

async function main() {
  try {
    console.log('Requesting user id', USER_ID, '->', url);
    const res = await axios.get(url, { auth: { username: USER, password: PASS }, timeout: 30000 });
    const data = res.data;

    const outDir = path.join(process.cwd(), 'output');
    fs.mkdirSync(outDir, { recursive: true });
    const outPath = path.join(outDir, `user_${USER_ID}.json`);
    fs.writeFileSync(outPath, JSON.stringify(data, null, 2));
    console.log('Wrote user data to', outPath);
    console.log('Sample:');
    try { console.log(JSON.stringify(data, null, 2)); } catch (e) { console.log(data); }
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
