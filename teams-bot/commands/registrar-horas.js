const api = require('../apiClient');

// Registra horas en un ticket
async function registrarHoras({ userId, ticketId, categoryId, from, to, comment }) {
  if (!ticketId || !categoryId || !from || !to) {
    throw new Error('Faltan parámetros: ticket_id, category_id, from (YYYY-MM-DD HH:MM), to (YYYY-MM-DD HH:MM)');
  }

  const toUnix = (str) => {
    const [date, time] = str.split(' ');
    const [y, m, d] = date.split('-').map(Number);
    const [h, min] = (time || '00:00').split(':').map(Number);
    return Math.floor(new Date(y, m - 1, d, h, min).getTime() / 1000);
  };

  const body = {
    request_id: Number(ticketId),
    user_id: Number(userId),
    category_id: Number(categoryId),
    from: toUnix(from),
    to: toUnix(to),
  };

  if (comment) body.comment = comment;

  const response = await api.post('timetracking', body);
  return response;
}

module.exports = { registrarHoras };
