const { ActivityHandler, CardFactory } = require('botbuilder');
const { misHoras } = require('./commands/mis-horas');
const { getCategorias } = require('./commands/categorias');
const { registrarHoras } = require('./commands/registrar-horas');
const { sugerirComentario } = require('./commands/sugerir');

// Usuario fijo para pruebas locales (en Teams se obtendría del contexto)
const DEFAULT_USER_ID = process.env.DEFAULT_USER_ID || 14;

function makeCard(body) {
  return {
    type: 'AdaptiveCard',
    $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
    version: '1.3',
    body,
  };
}

function sendCard(context, body) {
  return context.sendActivity({ type: 'message', attachments: [CardFactory.adaptiveCard(makeCard(body))] });
}

const HELP_CARD = makeCard([
  { type: 'TextBlock', text: '🤖 InvGate Bot — Comandos disponibles', weight: 'Bolder', size: 'Large' },
  { type: 'TextBlock', text: 'Horas', weight: 'Bolder', size: 'Medium', spacing: 'Medium' },
  {
    type: 'FactSet',
    facts: [
      { title: '/mis-horas', value: 'Horas de la semana actual' },
      { title: '/mis-horas hoy', value: 'Horas de hoy' },
      { title: '/mis-horas 2026-04-01 2026-04-24', value: 'Rango de fechas' },
    ]
  },
  { type: 'TextBlock', text: 'Categorías', weight: 'Bolder', size: 'Medium', spacing: 'Medium' },
  {
    type: 'FactSet',
    facts: [
      { title: '/categorias', value: 'Lista de categorías de timetracking' },
    ]
  },
  { type: 'TextBlock', text: 'Registrar horas', weight: 'Bolder', size: 'Medium', spacing: 'Medium' },
  { type: 'TextBlock', text: '`/registrar ticket_id category_id "YYYY-MM-DD HH:MM" "YYYY-MM-DD HH:MM" "comentario"`', wrap: true, size: 'Small', fontType: 'Monospace' },
  { type: 'TextBlock', text: 'Ej: `/registrar 79052 5 "2026-04-24 09:00" "2026-04-24 11:00" "Configuración servidor"`', wrap: true, size: 'Small', isSubtle: true },
  { type: 'TextBlock', text: 'Sugerir comentario con IA', weight: 'Bolder', size: 'Medium', spacing: 'Medium' },
  { type: 'TextBlock', text: '`/sugerir nro_ticket texto libre`', wrap: true, size: 'Small', fontType: 'Monospace' },
  { type: 'TextBlock', text: 'Ej: `/sugerir 79052 estuve configurando el servidor de pruebas`', wrap: true, size: 'Small', isSubtle: true },
]);

class InvGateBot extends ActivityHandler {
  constructor() {
    super();

    this.onMessage(async (context, next) => {
      const text = (context.activity.text || '').trim();
      const lower = text.toLowerCase();

      try {
        if (lower === '/ayuda' || lower === '/help' || lower === 'hola' || lower === 'ayuda') {
          await context.sendActivity({ type: 'message', attachments: [CardFactory.adaptiveCard(HELP_CARD)] });

        } else if (lower.startsWith('/categorias')) {
          await context.sendActivity('Consultando categorías...');
          const cats = await getCategorias();
          await sendCard(context, [
            { type: 'TextBlock', text: '📂 Categorías de Timetracking', weight: 'Bolder', size: 'Large' },
            {
              type: 'FactSet',
              facts: cats.map(c => ({ title: String(c.id), value: c.name }))
            }
          ]);

        } else if (lower.startsWith('/mis-horas')) {
          const parts = text.split(/\s+/);
          let from, to;

          if (parts[1] === 'hoy') {
            const today = new Date();
            const pad = n => String(n).padStart(2, '0');
            const d = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
            from = d;
            to = d;
          } else if (parts[1] && parts[2]) {
            from = parts[1];
            to = parts[2];
          }

          await context.sendActivity('Consultando horas...');
          const [result, cats] = await Promise.all([
            misHoras({ userId: DEFAULT_USER_ID, from, to }),
            getCategorias(),
          ]);
          const catMap = Object.fromEntries(cats.map(c => [String(c.id), c.name]));

          // Agrupar por día
          const byDay = {};
          for (const e of result.entries) {
            const date = (e.from || e.date || '?').substring(0, 10);
            if (!byDay[date]) byDay[date] = [];
            byDay[date].push(e);
          }

          // Construir bloques por día
          const dayBlocks = [];
          for (const [date, entries] of Object.entries(byDay)) {
            const dayTotal = entries.reduce((acc, e) => acc + Number(e.total ?? e.duration ?? 0), 0);
            const dayHrs = (dayTotal / 3600).toFixed(2);

            // Header del día
            dayBlocks.push({
              type: 'Container',
              separator: dayBlocks.length > 0,
              style: 'emphasis',
              items: [{
                type: 'ColumnSet',
                columns: [
                  { type: 'Column', width: 'stretch', items: [{ type: 'TextBlock', text: `📅 ${date}`, weight: 'Bolder', size: 'Medium', wrap: false }] },
                  { type: 'Column', width: 'auto',    items: [{ type: 'TextBlock', text: `**${dayHrs} hs**`, weight: 'Bolder', size: 'Medium', wrap: false, horizontalAlignment: 'Right' }] },
                ]
              }]
            });

            // Header de columnas
            dayBlocks.push({
              type: 'ColumnSet',
              columns: [
                { type: 'Column', width: '70px',  items: [{ type: 'TextBlock', text: 'Ticket', weight: 'Bolder', size: 'Small', color: 'Accent' }] },
                { type: 'Column', width: '120px', items: [{ type: 'TextBlock', text: 'Categoría', weight: 'Bolder', size: 'Small' }] },
                { type: 'Column', width: '55px',  items: [{ type: 'TextBlock', text: 'Horas', weight: 'Bolder', size: 'Small' }] },
                { type: 'Column', width: 'stretch', items: [{ type: 'TextBlock', text: 'Comentario', weight: 'Bolder', size: 'Small' }] },
              ]
            });

            // Filas
            for (const e of entries) {
              const hrs = ((e.total ?? e.duration ?? 0) / 3600).toFixed(2);
              const catName = catMap[String(e.timetracking_category_id)] || `Cat ${e.timetracking_category_id}`;
              dayBlocks.push({
                type: 'ColumnSet',
                separator: true,
                columns: [
                  { type: 'Column', width: '70px',  items: [{ type: 'TextBlock', text: `#${e.incident ?? e.request_id}`, weight: 'Bolder', size: 'Small', wrap: false, color: 'Accent' }] },
                  { type: 'Column', width: '120px', items: [{ type: 'TextBlock', text: catName, size: 'Small', wrap: true }] },
                  { type: 'Column', width: '55px',  items: [{ type: 'TextBlock', text: `${hrs} hs`, weight: 'Bolder', size: 'Small', wrap: false }] },
                  { type: 'Column', width: 'stretch', items: [{ type: 'TextBlock', text: e.comment || '—', size: 'Small', wrap: true, isSubtle: true }] },
                ]
              });
            }
          }

          const card = {
            type: 'AdaptiveCard',
            $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
            version: '1.3',
            body: [
              { type: 'TextBlock', text: '⏱ Horas registradas', weight: 'Bolder', size: 'Large' },
              { type: 'TextBlock', text: `${result.from} → ${result.to}  |  Total: **${result.totalHours} hs**`, wrap: true },
              ...(result.entries.length === 0
                ? [{ type: 'TextBlock', text: 'Sin registros en este período.', isSubtle: true }]
                : dayBlocks
              )
            ]
          };

          await context.sendActivity({ type: 'message', attachments: [CardFactory.adaptiveCard(card)] });

        } else if (lower.startsWith('/sugerir')) {
          // /sugerir nro_ticket texto libre...
          const partes = text.split(/\s+/);
          const ticketId = partes[1];
          const textoRough = partes.slice(2).join(' ');

          if (!ticketId || !textoRough) {
            await sendCard(context, [
              { type: 'TextBlock', text: '⚠️ Uso incorrecto', weight: 'Bolder', color: 'Warning' },
              { type: 'TextBlock', text: '`/sugerir nro_ticket texto libre`', fontType: 'Monospace', wrap: true },
              { type: 'TextBlock', text: 'Ej: `/sugerir 79052 estuve configurando el servidor de pruebas`', isSubtle: true, wrap: true },
            ]);
          } else {
            await context.sendActivity(`🔍 Leyendo ticket #${ticketId} y generando sugerencia...`);
            const result = await sugerirComentario({ ticketId, textoRough });
            await sendCard(context, [
              { type: 'TextBlock', text: `🎫 Ticket #${result.ticketId} — ${result.titulo}`, weight: 'Bolder', size: 'Medium', wrap: true },
              { type: 'TextBlock', text: 'Tu texto', weight: 'Bolder', spacing: 'Medium' },
              { type: 'TextBlock', text: result.original, isSubtle: true, wrap: true },
              { type: 'TextBlock', text: '✨ Comentario sugerido', weight: 'Bolder', spacing: 'Medium', color: 'Accent' },
              { type: 'TextBlock', text: result.sugerido, wrap: true },
              { type: 'TextBlock', text: 'Para registrar con este comentario:', isSubtle: true, spacing: 'Medium' },
              { type: 'TextBlock', text: `/registrar ${ticketId} [category_id] "[desde]" "[hasta]" "${result.sugerido}"`, fontType: 'Monospace', wrap: true, size: 'Small' },
            ]);
          }

        } else if (lower.startsWith('/registrar')) {
          // /registrar ticket_id category_id "from" "to" "comentario"
          // Parsear respetando strings entre comillas
          const args = text.match(/(?:[^\s"]+|"[^"]*")+/g) || [];
          const [, ticketId, categoryId, from, to, ...commentParts] = args;
          const comment = commentParts.join(' ').replace(/^"|"$/g, '');

          if (!ticketId || !categoryId || !from || !to) {
            await sendCard(context, [
              { type: 'TextBlock', text: '⚠️ Uso incorrecto', weight: 'Bolder', color: 'Warning' },
              { type: 'TextBlock', text: '`/registrar ticket_id category_id "YYYY-MM-DD HH:MM" "YYYY-MM-DD HH:MM" "comentario"`', fontType: 'Monospace', wrap: true },
              { type: 'TextBlock', text: 'Ej: `/registrar 79052 5 "2026-04-24 09:00" "2026-04-24 11:00" "Configuración servidor"`', isSubtle: true, wrap: true },
            ]);
          } else {
            await context.sendActivity('Registrando horas...');
            const fromClean = from.replace(/"/g, '');
            const toClean = to.replace(/"/g, '');
            await registrarHoras({
              userId: DEFAULT_USER_ID,
              ticketId,
              categoryId,
              from: fromClean,
              to: toClean,
              comment: comment || undefined,
            });
            const hrs = ((new Date(toClean).getTime() - new Date(fromClean).getTime()) / 3600000).toFixed(2);
            await sendCard(context, [
              { type: 'TextBlock', text: '✅ Horas registradas', weight: 'Bolder', size: 'Medium', color: 'Good' },
              {
                type: 'FactSet',
                facts: [
                  { title: 'Ticket', value: `#${ticketId}` },
                  { title: 'Categoría', value: categoryId },
                  { title: 'Desde', value: fromClean },
                  { title: 'Hasta', value: toClean },
                  { title: 'Total', value: `${hrs} hs` },
                  ...(comment ? [{ title: 'Comentario', value: comment }] : []),
                ]
              }
            ]);
          }

        } else {
          await sendCard(context, [
            { type: 'TextBlock', text: 'No entendí ese comando.', weight: 'Bolder' },
            { type: 'TextBlock', text: 'Escribí `/ayuda` para ver los comandos disponibles.', isSubtle: true },
          ]);
        }

      } catch (err) {
        await sendCard(context, [
          { type: 'TextBlock', text: '❌ Error', weight: 'Bolder', color: 'Attention' },
          { type: 'TextBlock', text: err.message, wrap: true, isSubtle: true },
        ]);
      }

      await next();
    });

    this.onMembersAdded(async (context, next) => {
      for (const member of context.activity.membersAdded) {
        if (member.id !== context.activity.recipient.id) {
          await context.sendActivity({ type: 'message', attachments: [CardFactory.adaptiveCard(HELP_CARD)] });
        }
      }
      await next();
    });
  }
}

module.exports = { InvGateBot };
