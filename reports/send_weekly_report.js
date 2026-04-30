#!/usr/bin/env node
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const axios = require('axios');
const nodemailer = require('nodemailer');

const outDir = path.join(process.cwd(), 'output');
const EXPECTED_HOURS = Number(process.env.WEEKLY_EXPECTED_HOURS || 40);

function findLatestSummaryFile() {
  if (!fs.existsSync(outDir)) return null;
  const files = fs.readdirSync(outDir).filter(f => f.startsWith('timetracking_users_weekly_hours_') && f.endsWith('.json'));
  if (files.length === 0) return null;
  files.sort();
  return path.join(outDir, files[files.length - 1]);
}

function formatDiff(h) {
  const diff = Math.round((h - EXPECTED_HOURS) * 100) / 100;
  return (diff > 0 ? '+' : '') + diff;
}

async function main() {
  const file = findLatestSummaryFile();
  if (!file) {
    console.error('No se encontró JSON de resumen en output/. Ejecute run_weekly_dba.js primero.');
    process.exit(1);
  }

  const raw = fs.readFileSync(file, 'utf8');
  const summaries = JSON.parse(raw);

  // build HTML table
  const rows = summaries.map(s => {
    const name = s.user_name || `user_${s.user_id}`;
    const hours = s.total_hours ?? Math.round((s.total_seconds || 0) / 3600 * 100) / 100;
    const diff = formatDiff(hours);
    return `<tr><td style="padding:6px;border:1px solid #ccc">${name}</td><td style="padding:6px;border:1px solid #ccc;text-align:right">${hours}</td><td style="padding:6px;border:1px solid #ccc;text-align:right">${diff}</td></tr>`;
  }).join('\n');

  const html = `
  <html>
  <body>
    <p>Reporte semanal (Lun-Vie)</p>
    <table style="border-collapse:collapse;border:1px solid #ccc">
      <thead>
        <tr><th style="padding:6px;border:1px solid #ccc">Agente</th><th style="padding:6px;border:1px solid #ccc">Horas</th><th style="padding:6px;border:1px solid #ccc">Diferencia (h)</th></tr>
      </thead>
      <tbody>
        ${rows}
      </tbody>
    </table>
    <p>Horas semanales esperadas: ${EXPECTED_HOURS}</p>
  </body>
  </html>`;

  // save HTML preview
  const htmlPath = path.join(outDir, `weekly_report_preview_${Date.now()}.html`);
  fs.writeFileSync(htmlPath, html);
  console.log('Se guardó la vista previa HTML en', htmlPath);

  // prepare email if SMTP config exists
  const SMTP_HOST = process.env.SMTP_HOST;
  const SMTP_PORT = Number(process.env.SMTP_PORT || 587);
  const SMTP_USER = process.env.SMTP_USER;
  const SMTP_PASS = process.env.SMTP_PASS;
  const EMAIL_FROM = process.env.EMAIL_FROM || (process.env.SMTP_USER || 'noreply@example.com');
  const EMAIL_TO = process.env.EMAIL_TO;
  const EMAIL_SUBJECT = process.env.EMAIL_SUBJECT || `Weekly DBA report ${new Date().toISOString().slice(0,10)}`;

  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS || !EMAIL_TO) {
    console.log('SMTP no está completamente configurado. Se omitirá el envío. Configure SMTP_HOST, SMTP_USER, SMTP_PASS y EMAIL_TO en .env para habilitar el envío.');
    console.log('Adjunte este archivo manualmente si es necesario:', file);
    return;
  }

  const transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port: SMTP_PORT,
    secure: SMTP_PORT === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS }
  });

  const mail = {
    from: EMAIL_FROM,
    to: EMAIL_TO,
    subject: EMAIL_SUBJECT,
    html,
    attachments: [
      { filename: path.basename(file), path: file, contentType: 'application/json' }
    ]
  };

  try {
    const info = await transporter.sendMail(mail);
    console.log('Correo enviado:', info.messageId || info.response);
  } catch (e) {
    console.error('Error al enviar correo:', e.message || e);
  }
}

main();
