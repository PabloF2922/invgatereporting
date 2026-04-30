const cron = require('node-cron');
const dayjs = require('dayjs');
const apiClient = require('./apiClient');
const fs = require('fs');

function replaceTemplate(obj, vars) {
  if (obj == null) return obj;
  if (typeof obj === 'string') {
    return obj.replace(/{{\s*(\w+)\s*}}/g, (_, k) => vars[k] ?? '');
  }
  if (Array.isArray(obj)) return obj.map(o => replaceTemplate(o, vars));
  const out = {};
  for (const k of Object.keys(obj)) out[k] = replaceTemplate(obj[k], vars);
  return out;
}

function scheduleTasks(config, opts = {}) {
  const jobs = [];

  for (const task of config.tasks || []) {
    // runner is an async function that executes this task immediately (ignores cron)
    const runner = async () => {
      const today = dayjs();
      const dow = today.day();
      const normalizedDow = dow === 0 ? 7 : dow; // dayjs: 0=Sun..6=Sat -> convert to 1..7

      if (Array.isArray(task.weekdays) && task.weekdays.length > 0 && !task.weekdays.includes(normalizedDow)) {
        console.log('Skipping task', task.name, 'today (weekday filter)');
        return;
      }

      const from = dayjs().startOf('day').toISOString();
      const to = dayjs().endOf('day').toISOString();

      for (const agent of task.agents || []) {
        try {
          const path = task.endpoint || '';
          const method = (task.method || 'GET').toUpperCase();

          // build params for GET or body for other methods
          let data = null;
          let params = null;
          if (method === 'GET') {
            params = replaceTemplate(task.paramsTemplate || task.bodyTemplate, { agent, from, to });
          } else {
            data = replaceTemplate(task.bodyTemplate, { agent, from, to });
          }

          console.log(new Date().toISOString(), 'Running task', task.name, 'agent', agent, 'method', method);

          const result = await apiClient.request({ method, path, data, params });

          const outDir = opts.outputDir || 'output';
          fs.mkdirSync(outDir, { recursive: true });
          const fname = `${task.name.replace(/[^a-z0-9_-]/gi,'_')}_${agent}_${Date.now()}.json`;
          const outPath = `${outDir}/${fname}`;
          fs.writeFileSync(outPath, JSON.stringify({ meta: { task: task.name, agent, executedAt: new Date().toISOString() }, request: { path, method, body }, result }, null, 2));
          console.log('Saved result to', outPath);
        } catch (err) {
          console.error('Task error', task.name, agent, err && err.message ? err.message : err);
        }
      }
    };

    const job = cron.schedule(task.cron, () => runner(), { scheduled: true });
    jobs.push({ task, job, runner });
  }

  return {
    startAll() { jobs.forEach(j => j.job.start()); },
    stopAll() { jobs.forEach(j => j.job.stop()); },
    runNow: async function() {
      for (const j of jobs) {
        await j.runner();
      }
    }
  };
}

module.exports = { scheduleTasks };
