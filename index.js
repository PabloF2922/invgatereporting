require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { scheduleTasks } = require('./lib/scheduler');

const configPath = path.join(__dirname, 'config.json');
if (!fs.existsSync(configPath)) {
  console.error('No config.json found in project root.');
  process.exit(1);
}

const config = require(configPath);

const scheduler = scheduleTasks(config, { outputDir: path.join(__dirname, 'output') });

const args = process.argv.slice(2);
if (args.includes('--runNow')) {
  console.log('Running configured tasks once now...');
  (async () => {
    await scheduler.runNow();
    console.log('One-time run finished.');
    process.exit(0);
  })();
} else {
  scheduler.startAll();
  console.log('Scheduler started. Press Ctrl+C to stop.');
}
