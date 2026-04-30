import { apiClient } from '../utils/apiClient.js';

/**
 * Tool: Get Categories
 * Lista las categorías disponibles para timetracking desde la API de InvGate
 */
export async function getCategoriesTool(args, config) {
  let categories = [];
  let source = 'api';

  try {
    const data = await apiClient.get('timetracking.attributes.category');
    const list = Array.isArray(data) ? data : data.items || data.data || data.records || [];

    categories = list.map(cat => ({
      id: cat.id,
      name: cat.name || `Category ${cat.id}`,
      parent_id: cat.parent_id,
    })).sort((a, b) => a.id - b.id);
  } catch (err) {
    // Fallback to config if API fails
    source = 'config (API unavailable)';
    categories = Object.entries(config.categories).map(([id, name]) => ({
      id: parseInt(id, 10),
      name,
    }));
  }

  return {
    success: true,
    source,
    categories,
    usage_note: 'Usa el ID de categoría al registrar horas con invgate_post_timetracking.',
  };
}
