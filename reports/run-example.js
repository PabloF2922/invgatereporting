require('dotenv').config();
const apiClient = require('../lib/apiClient');
const config = require('../config.json');
const dayjs = require('dayjs');
const fs = require('fs');

function getLastWeekMondayFriday() {
  const today = dayjs();
  const offsetToMonday = (today.day() + 6) % 7; // 0=Mon..6=Sun
  const mondayThisWeek = today.subtract(offsetToMonday, 'day').startOf('day');
  const lastMonday = mondayThisWeek.subtract(7, 'day');
  const lastFriday = lastMonday.add(4, 'day').endOf('day');
  return { from: lastMonday.toISOString(), to: lastFriday.toISOString() };
}

function replaceTemplate(obj, vars) {
  if (obj == null) return obj;
  if (typeof obj === 'string') return obj.replace(/{{\s*(\w+)\s*}}/g, (_, k) => vars[k] ?? '');
  if (Array.isArray(obj)) return obj.map(o => replaceTemplate(o, vars));
  const out = {};
  for (const k of Object.keys(obj)) out[k] = replaceTemplate(obj[k], vars);
  return out;
}

async function run() {
  const agentsEndpoint = config.agentsEndpoint || 'agents';
  console.log('Fetching agents from', agentsEndpoint);
  let agentsList;
  try {
    agentsList = await apiClient.request({ method: 'GET', path: agentsEndpoint });
  } catch (err) {
    console.error('Error fetching agents:', err && err.message ? err.message : err);
    process.exit(1);
  }

  // Heurística: si la respuesta tiene 'items' o es un array
  let agentsArray = Array.isArray(agentsList) ? agentsList : agentsList.items || agentsList.data || [];
  if (!Array.isArray(agentsArray) || agentsArray.length === 0) {
    console.error('No agents found. Response sample:', JSON.stringify(agentsList, null, 2));
    process.exit(1);
  }

  // Si pasaste --agent <id> la usamos, sino usamos el primero
  const argv = process.argv.slice(2);
  let agentId = null;
  const idx = argv.indexOf('--agent');
  if (idx !== -1 && argv[idx+1]) agentId = argv[idx+1];
  if (!agentId) {
    const candidate = agentsArray[0];
    agentId = candidate.id || candidate._id || candidate.agentId || candidate.key || candidate.name || JSON.stringify(candidate).slice(0,20);
    console.log('No --agent provided, using first agent id heuristic:', agentId);
  }

  const range = getLastWeekMondayFriday();
  console.log('Querying last week:', range.from, '->', range.to);

  const task = (config.tasks && config.tasks[0]) || null;
  if (!task) {
    console.error('No task configured in config.json to use for OLAP query. Add one in `tasks[0]`.');
    process.exit(1);
  }

  const paramsTemplate = task.paramsTemplate || task.bodyTemplate;
  const params = replaceTemplate(paramsTemplate, { agent: agentId, from: range.from, to: range.to });

  console.log('Calling OLAP endpoint', task.endpoint, 'with params', params);
  let result;
  try {
    result = await apiClient.request({ method: 'GET', path: task.endpoint || '', params });
  } catch (err) {
    console.error('OLAP query error:', err && err.message ? err.message : err);
    process.exit(1);
  }

  const outDir = 'output';
  fs.mkdirSync(outDir, { recursive: true });
  const fname = `example_olap_${agentId}_${Date.now()}.json`;
  const outPath = `${outDir}/${fname}`;
  fs.writeFileSync(outPath, JSON.stringify({ meta: { agentId, range, params, calledAt: new Date().toISOString() }, result }, null, 2));
  console.log('Saved example result to', outPath);
}

run().catch(e => { console.error(e); process.exit(1); });
