const api = require('../apiClient');

// Lista todas las categorías de timetracking
async function getCategorias() {
  const data = await api.get('timetracking.attributes.category');
  const list = Array.isArray(data) ? data : data.items || data.data || [];
  return list.sort((a, b) => a.id - b.id);
}

module.exports = { getCategorias };
