import { apiClient } from '../utils/apiClient.js';

// OLAP creation_time is a day ID: ID 1 = 2010-01-01
const EPOCH = new Date('2010-01-01');
function dateToDayId(dateStr) {
  return Math.round((new Date(dateStr) - EPOCH) / 86400000) + 1;
}

// Helpdesk names map for display
const HELPDESK_NAMES = {
  12: 'Mesa de Servicio',
  5: 'DBA',
  7: 'Infraestructura',
  3: 'Telecomunicaciones',
  836: 'Seguridad Informática',
};

/**
 * Tool: Get SLA Report
 * Calcula % cumplimiento SLA de primera respuesta para un helpdesk y período dado.
 *
 * Parámetros:
 *   helpdesk_id  - ID de helpdesk en OLAP (12=Mesa, 5=DBA, 7=Infra, 3=Teleco, 836=SegInfo)
 *                  Si se omite, aplica a todas las mesas visibles.
 *   from         - Fecha inicio YYYY-MM-DD (creation_time range)
 *   to           - Fecha fin YYYY-MM-DD
 *   period       - Alternativa a from/to: "YYYY-MM" → calcula el mes completo
 */
export async function getSlaReportTool(args) {
  const { helpdesk_id, period, from: fromArg, to: toArg } = args;

  // Resolve date range
  let fromDate, toDate;
  if (period) {
    const [year, month] = period.split('-').map(Number);
    const lastDay = new Date(year, month, 0).getDate();
    fromDate = `${year}-${String(month).padStart(2, '0')}-01`;
    toDate = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  } else if (fromArg && toArg) {
    fromDate = fromArg;
    toDate = toArg;
  } else {
    throw new Error('Se requiere "period" (ej: "2025-04") o bien "from" y "to" en formato YYYY-MM-DD');
  }

  const creationFrom = dateToDayId(fromDate);
  const creationTo = dateToDayId(toDate);

  // Build filter string
  const helpdeskFilter = helpdesk_id ? `filter=helpdesk,eq,${helpdesk_id}&` : '';

  // 1. Fetch overdue tickets
  const paramsOverdue = [
    helpdesk_id ? `filter=helpdesk,eq,${helpdesk_id}` : null,
    'filter=is_sla_first_response_overdue,eq,1',
    `filter=creation_time,ge,${creationFrom}`,
    `filter=creation_time,le,${creationTo}`,
    'join=requests_details',
    'join=users',
  ].filter(Boolean).join('&');

  const overdueRecords = await apiClient.fetchAllPagesOLAP('requests', paramsOverdue);

  // 2. Fetch total tickets with SLA
  const paramsTotal = [
    helpdesk_id ? `filter=helpdesk,eq,${helpdesk_id}` : null,
    'filter=has_sla_first_response,eq,1',
    `filter=creation_time,ge,${creationFrom}`,
    `filter=creation_time,le,${creationTo}`,
  ].filter(Boolean).join('&');

  const totalRecords = await apiClient.fetchAllPagesOLAP('requests', paramsTotal);

  const total = totalRecords.length;
  const overdue = overdueRecords.length;
  const compliant = total - overdue;
  const pct = total > 0 ? Math.round((compliant / total) * 100) : null;

  // Build overdue ticket list
  const overdueList = overdueRecords.map(r => {
    const reqId = r.request_id?.id ?? r.request_id;
    const title = r.request_id?.title ?? '(sin título)';
    const agent = r.last_agent?.display_name ?? r.last_agent ?? '(sin agente)';
    const slaPct = r.sla_percentage_first_response != null
      ? `${Math.round(r.sla_percentage_first_response)}%`
      : null;
    return { ticket: reqId, title, agent, sla_pct: slaPct };
  });

  const helpdeskLabel = helpdesk_id
    ? `${HELPDESK_NAMES[helpdesk_id] ?? `Helpdesk ${helpdesk_id}`} (OLAP id=${helpdesk_id})`
    : 'Todas las mesas';

  return {
    helpdesk: helpdeskLabel,
    period: `${fromDate} → ${toDate}`,
    total_con_sla: total,
    excedidos: overdue,
    cumplidos: compliant,
    cumplimiento_pct: pct !== null ? `${pct}%` : 'N/A',
    tickets_excedidos: overdueList,
  };
}
