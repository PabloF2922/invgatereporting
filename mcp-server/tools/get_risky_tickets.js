import { apiClient } from '../utils/apiClient.js';

// OLAP day ID: ID 1 = 2010-01-01
const EPOCH = new Date('2010-01-01');
function dateToDayId(date) {
  return Math.round((date - EPOCH) / 86400000) + 1;
}
function dayIdToDate(dayId) {
  const d = new Date(EPOCH);
  d.setDate(d.getDate() + dayId - 1);
  return d.toISOString().slice(0, 10);
}

// Helpdesk names map
const HELPDESK_NAMES = {
  12: 'Mesa de Servicio',
  5: 'DBA',
  7: 'Infraestructura',
  3: 'Telecomunicaciones',
  836: 'Seguridad Informática',
};

// OLAP status values: 1=Nuevo, 2=En espera, 3=En progreso, 4=Pausado, 5=Resuelto, 6=Cerrado
const STATUS_NAMES = {
  1: 'Nuevo',
  2: 'En espera',
  3: 'En progreso',
  4: 'Pausado',
  5: 'Resuelto',
  6: 'Cerrado',
};

/**
 * Tool: Get Risky Tickets
 * Detecta tickets abiertos sin actividad técnica pública reciente.
 *
 * Parámetros:
 *   helpdesk_id       - ID OLAP del helpdesk (opcional; si se omite, todas las mesas)
 *   days_without_reply - Umbral en días para considerar ticket "en riesgo" (default: 5)
 *   max_age_days      - Máximo de días hacia atrás para buscar tickets (default: 180)
 *   include_paused    - Si incluir tickets en estado Pausado (status=4). Default: false
 *   exclude_category_keywords - Array de palabras clave para excluir por categoría (case-insensitive).
 *                               Ej: ["capacitacion", "tareas"] excluye cualquier categoría que las contenga.
 */
export async function getRiskyTicketsTool(args) {
  const {
    helpdesk_id,
    days_without_reply = 5,
    max_age_days = 180,
    include_paused = false,
    exclude_category_keywords = [],
  } = args;

  const excludeKeywords = exclude_category_keywords.map(k => k.toLowerCase());

  const now = new Date();
  const thresholdDate = new Date(now - days_without_reply * 86400000);
  const oldestDate = new Date(now - max_age_days * 86400000);

  const thresholdDayId = dateToDayId(thresholdDate);
  const oldestDayId = dateToDayId(oldestDate);

  // Fetch open tickets (status <= 4 to include Pausado, or <= 3 to exclude it)
  // We filter client-side for fine control, but limit via creation_time range
  // Open = close_time = 0 can't be easily queried in OLAP; use status < 5 approach
  // Fetch with creation_time range + optional helpdesk filter
  // Then filter client-side by status and last_technical_public_reply_time

  const filters = [
    helpdesk_id ? `filter=helpdesk,eq,${helpdesk_id}` : null,
    `filter=creation_time,ge,${oldestDayId}`,
    // status < 5 means not resolved or closed — OLAP supports lt operator
    'filter=status,lt,5',
    'join=requests_details',
    'join=users',
    'join=categories',
  ].filter(Boolean).join('&');

  const records = await apiClient.fetchAllPagesOLAP('requests', filters);

  // Filter client-side
  const risky = records.filter(r => {
    const status = Number(r.status);

    // Optionally exclude paused (status=4)
    if (!include_paused && status === 4) return false;

    // Exclude by category keywords
    if (excludeKeywords.length > 0) {
      const catObj = r.category;
      const catText = (typeof catObj === 'object' && catObj !== null)
        ? (catObj.category ?? '').toLowerCase()
        : String(catObj ?? '').toLowerCase();
      if (excludeKeywords.some(kw => catText.includes(kw))) return false;
    }

    const lastReply = Number(r.last_technical_public_reply_time) || 0;

    // Risky if: never had a public reply (lastReply=0) OR last reply older than threshold
    return lastReply === 0 || lastReply < thresholdDayId;
  });

  // Sort by risk: never replied first, then by oldest last reply
  risky.sort((a, b) => {
    const ra = Number(a.last_technical_public_reply_time) || 0;
    const rb = Number(b.last_technical_public_reply_time) || 0;
    return ra - rb;
  });

  const helpdeskLabel = helpdesk_id
    ? `${HELPDESK_NAMES[helpdesk_id] ?? `Helpdesk ${helpdesk_id}`} (OLAP id=${helpdesk_id})`
    : 'Todas las mesas';

  const ticketList = risky.map(r => {
    const reqId = r.request_id?.id ?? r.request_id;
    const title = r.request_id?.title ?? '(sin título)';
    const agent = r.last_agent?.display_name ?? r.last_agent ?? '(sin agente)';
    const lastReplyRaw = Number(r.last_technical_public_reply_time) || 0;
    const createdRaw = Number(r.creation_time) || 0;
    const lastReplyDate = lastReplyRaw > 0 ? dayIdToDate(lastReplyRaw) : null;
    const createdDate = createdRaw > 0 ? dayIdToDate(createdRaw) : null;

    // Days without reply
    const daysWithoutReply = lastReplyRaw > 0
      ? dateToDayId(now) - lastReplyRaw
      : (createdRaw > 0 ? dateToDayId(now) - createdRaw : null);

    const hdId = Number(r.helpdesk);
    // Category: use last level that isn't 'Sin subcategoría', fallback to full path
    const catObj = r.category;
    let categoryName = null;
    if (catObj && typeof catObj === 'object') {
      // Find deepest meaningful level
      const levels = ['category_3','category_2','category_1','category_0'];
      for (const lvl of levels) {
        if (catObj[lvl] && catObj[lvl] !== 'Sin subcategoría') {
          // Show only the last segment after '>'
          const parts = catObj[lvl].split(' > ');
          categoryName = parts[parts.length - 1].trim();
          break;
        }
      }
    } else if (typeof catObj === 'string') {
      categoryName = catObj;
    }

    return {
      ticket: reqId,
      title,
      agent,
      helpdesk: HELPDESK_NAMES[hdId] ?? `hd${hdId}`,
      status: STATUS_NAMES[Number(r.status)] ?? r.status,
      category: categoryName,
      created: createdDate,
      last_reply: lastReplyDate ?? 'Nunca',
      days_without_reply: daysWithoutReply,
    };
  });

  return {
    helpdesk: helpdeskLabel,
    threshold_days: days_without_reply,
    max_age_days,
    total_open_en_rango: records.length,
    tickets_en_riesgo: risky.length,
    tickets: ticketList,
  };
}
