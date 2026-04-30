const axios = require('axios');

function createClient() {
  const baseURL = process.env.INV_BASE_URL || '';
  const username = process.env.INV_USER;
  const password = process.env.INV_PASS;

  const instance = axios.create({
    baseURL,
    timeout: 30000,
    headers: { 'Content-Type': 'application/json' }
  });

  if (username && password) {
    instance.defaults.auth = { username, password };
  }

  async function request({ method = 'GET', path = '/', data = null, params = null }) {
    const res = await instance.request({ url: path, method, data, params });
    return res.data;
  }

  return { request };
}

module.exports = createClient();
