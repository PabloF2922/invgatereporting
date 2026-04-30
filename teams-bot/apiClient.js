require('dotenv').config();
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env'), override: false });
const axios = require('axios');

const BASE = process.env.INV_BASE_URL || 'https://geocom.sd.cloud.invgate.net/api/v1/';
const auth = {
  username: process.env.INV_USER,
  password: process.env.INV_PASS,
};

async function get(endpoint, params = {}) {
  const url = new URL(endpoint, BASE).toString();
  const res = await axios.get(url, { auth, params, timeout: 30000 });
  return res.data;
}

async function post(endpoint, data = {}) {
  const url = new URL(endpoint, BASE).toString();
  const res = await axios.post(url, data, {
    auth,
    headers: { 'Content-Type': 'application/json' },
    timeout: 30000,
  });
  return res.data;
}

module.exports = { get, post };
