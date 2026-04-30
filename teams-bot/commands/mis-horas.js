const api = require('../apiClient');

// Obtiene las horas de un usuario en un rango de fechas
async function misHoras({ userId, from, to, categoryId } = {}) {
  const now = new Date();
  const pad = n => String(n).padStart(2, '0');

  // Defaults: semana actual (lunes a hoy)
  if (!from || !to) {
    const dayOfWeek = now.getDay() || 7; // domingo = 7
    const monday = new Date(now);
    monday.setDate(now.getDate() - (dayOfWeek - 1));
    from = `${monday.getFullYear()}-${pad(monday.getMonth() + 1)}-${pad(monday.getDate())}`;
    to = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  }

  const data = await api.get('timetracking', {
    from: `${from}T00:00:00Z`,
    to: `${to}T23:59:59Z`,
  });

  const list = Array.isArray(data) ? data : data.items || data.data || [];
  let entries = list.filter(e => String(e.user_id) === String(userId) && e.status === 1);

  if (categoryId) {
    entries = entries.filter(e => Number(e.timetracking_category_id) === Number(categoryId));
  }

  const totalSeconds = entries.reduce((acc, e) => acc + Number(e.total ?? e.duration ?? 0), 0);
  const totalHours = (totalSeconds / 3600).toFixed(2);

  return { from, to, totalHours: parseFloat(totalHours), entries };
}

module.exports = { misHoras };
