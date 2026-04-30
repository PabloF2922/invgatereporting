#!/usr/bin/env node
require('dotenv').config();
const axios = require('axios');
const fs = require('fs');
const path = require('path');

const BASE = process.env.INV_BASE_URL || 'https://geocom.sd.cloud.invgate.net/api/v1/';
const USER = process.env.INV_USER;
const PASS = process.env.INV_PASS;

if (!USER || !PASS) {
  console.error('Faltan INV_USER o INV_PASS en .env (usa .env.example como referencia)');
  process.exit(1);
}

const endpoint = 'helpdesks';
const url = new URL(endpoint, BASE).toString();

async function main() {
  try {
    const res = await axios.get(url, { auth: { username: USER, password: PASS }, timeout: 30000 });
    const raw = res.data;
    const list = Array.isArray(raw) ? raw : raw.items || raw.data || [];
    const simplified = (Array.isArray(list) ? list : []).map(item => ({
      id: item.id ?? item._id ?? item.key ?? null,
      name: item.name ?? item.displayName ?? item.title ?? null
    }));

    const outDir = path.join(process.cwd(), 'output');
    fs.mkdirSync(outDir, { recursive: true });
    const timestamp = Date.now();
    const simplifiedName = `helpdesks_simplified_${timestamp}.json`;
    const fullName = `helpdesks_full_${timestamp}.json`;
    const simplifiedPath = path.join(outDir, simplifiedName);
    const fullPath = path.join(outDir, fullName);
    fs.writeFileSync(simplifiedPath, JSON.stringify(simplified, null, 2));
    fs.writeFileSync(fullPath, JSON.stringify(raw, null, 2));
    console.log('Wrote:', simplifiedPath);
    console.log('Wrote:', fullPath);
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
