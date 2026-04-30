require('dotenv').config(); // teams-bot/.env
require('dotenv').config({ path: require('path').join(__dirname, '..', 'mcp-server', '.env'), override: false });
const express = require('express');
const { BotFrameworkAdapter } = require('botbuilder');
const { InvGateBot } = require('./bot');

const app = express();
app.use(express.json());

const adapter = new BotFrameworkAdapter({
  appId: process.env.MicrosoftAppId || '',
  appPassword: process.env.MicrosoftAppPassword || '',
});

adapter.onTurnError = async (context, error) => {
  console.error('Error en el bot:', error);
  await context.sendActivity(`Error: ${error.message}`);
};

const bot = new InvGateBot();

app.post('/api/messages', (req, res) => {
  adapter.processActivity(req, res, async (context) => {
    await bot.run(context);
  });
});

app.get('/', (req, res) => res.send('InvGate Teams Bot corriendo ✓'));

const PORT = process.env.PORT || 3978;
app.listen(PORT, () => {
  console.log(`\nBot corriendo en http://localhost:${PORT}`);
  console.log(`Endpoint para el emulator: http://localhost:${PORT}/api/messages\n`);
});
