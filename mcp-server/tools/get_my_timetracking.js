import { apiClient } from '../utils/apiClient.js';
import { validateDateFormat, validateDateRange } from '../utils/validators.js';

/**
 * Tool: Get My Timetracking
 * Obtiene el registro de horas del usuario en un rango de fechas
 */
export async function getMyTimetrackingTool(args, config) {
  const { from, to, category_id } = args;
  const userId = config.user_id;

  // Validate dates
  const fromDate = validateDateFormat(from);
  const toDate = validateDateFormat(to);
  validateDateRange(fromDate, toDate);

  // Convert to ISO format for API
  const fromISO = `${from}T00:00:00Z`;
  const toISO = `${to}T23:59:59Z`;

  // Call InvGate API
  const data = await apiClient.get('timetracking', {
    from: fromISO,
    to: toISO,
  });

  // Extract and filter data
  const list = Array.isArray(data) ? data : data.items || data.data || [];
  
  // Filter by user
  let userEntries = list.filter(it => String(it.user_id) === String(userId));

  // Filter by category if specified
  if (category_id) {
    userEntries = userEntries.filter(it => {
      const cat = it.timetracking_category_id ?? it.category_id ?? it.timetracking_category;
      return Number(cat) === Number(category_id);
    });
  }

  // Calculate total hours
  const totalSeconds = userEntries.reduce((acc, it) => {
    const duration = Number(it.total ?? it.duration ?? 0) || 0;
    return acc + duration;
  }, 0);
  const totalHours = (totalSeconds / 3600).toFixed(2);

  // Format entries
  const entries = userEntries.map(entry => ({
    date: entry.date || (() => { const d = new Date((entry.from || 0) * 1000); return isNaN(d.getTime()) ? null : d.toISOString().split('T')[0]; })(),
    ticket_id: entry.request_id,
    category_id: entry.timetracking_category_id ?? entry.category_id,
    duration_seconds: entry.total ?? entry.duration,
    hours: ((entry.total ?? entry.duration ?? 0) / 3600).toFixed(2),
    comment: entry.comment || '',
    from_timestamp: entry.from,
    to_timestamp: entry.to,
  }));

  return {
    success: true,
    user_id: userId,
    user_name: config.user_name,
    from_date: from,
    to_date: to,
    total_hours: parseFloat(totalHours),
    entries_count: entries.length,
    entries,
  };
}
