import axios from 'axios';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: join(__dirname, '..', '.env') });

const BASE_URL = process.env.INV_BASE_URL || 'https://geocom.sd.cloud.invgate.net/api/v1/';
const OLAP_BASE_URL = process.env.OLAP_BASE_URL || 'https://geocom.sd.cloud.invgate.net/api-olap/v1/records/';
const USER = process.env.INV_USER;
const PASS = process.env.INV_PASS;

if (!USER || !PASS) {
  throw new Error('Missing INV_USER or INV_PASS in environment variables');
}

const auth = { username: USER, password: PASS };

/**
 * Generic API client for InvGate
 */
export class InvGateAPIClient {
  /**
   * Make a GET request to InvGate API
   */
  async get(endpoint, params = {}) {
    const url = new URL(endpoint, BASE_URL).toString();
    const response = await axios.get(url, {
      auth,
      params,
      timeout: 30000,
    });
    return response.data;
  }

  /**
   * Make a POST request to InvGate API
   */
  async post(endpoint, data = {}) {
    const url = new URL(endpoint, BASE_URL).toString();
    const response = await axios.post(url, data, {
      auth,
      headers: { 'Content-Type': 'application/json' },
      timeout: 30000,
    });
    return response.data;
  }

  /**
   * Make a GET request to InvGate OLAP API
   */
  async getOLAP(endpoint, params = '') {
    const url = `${OLAP_BASE_URL}${endpoint}${params ? '?' + params : ''}`;
    const response = await axios.get(url, {
      auth,
      timeout: 60000,
    });
    return response.data;
  }

  /**
   * Fetch paginated results from OLAP API
   */
  async fetchAllPagesOLAP(endpoint, params = '', pageSize = 5000) {
    const all = [];
    let page = 1;
    
    while (true) {
      const fullParams = params ? `${params}&page=${page},${pageSize}` : `page=${page},${pageSize}`;
      const url = `${OLAP_BASE_URL}${endpoint}?${fullParams}`;
      
      const res = await axios.get(url, { auth, timeout: 60000 });
      const records = res.data.records || [];
      const total = res.data.results;
      
      all.push(...records);
      
      if (records.length < pageSize) break;
      if (total && all.length >= total) break;
      
      page++;
    }
    
    return all;
  }
}

export const apiClient = new InvGateAPIClient();
