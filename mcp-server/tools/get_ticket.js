import { apiClient } from '../utils/apiClient.js';
import { validateTicketId } from '../utils/validators.js';

/**
 * Tool: Get Ticket
 * Obtiene los detalles de un ticket específico, incluyendo sus comentarios.
 */
export async function getTicketTool(args, config) {
  const { ticket_id, include_comments = true } = args;

  // Validate ticket ID
  const ticketId = validateTicketId(ticket_id);

  // Call InvGate API — ticket data and comments in parallel
  const [data, commentsRaw] = await Promise.all([
    apiClient.get('incidents', { ids: [ticketId] }),
    include_comments
      ? apiClient.get(`incident.comment`, { request_id: ticketId }).catch(() => null)
      : Promise.resolve(null),
  ]);

  // Extract ticket data
  let ticket = null;
  if (typeof data === 'object' && data[ticketId]) {
    ticket = data[ticketId];
  } else if (Array.isArray(data) && data.length > 0) {
    ticket = data[0];
  } else if (data.result) {
    ticket = data.result;
  }

  if (!ticket) {
    throw new Error(`Ticket #${ticketId} not found or you don't have access to it`);
  }

  // Status mapping
  const statusMap = {
    1: 'Nuevo',
    2: 'En espera',
    3: 'En progreso',
    4: 'Pausado',
    5: 'Resuelto',
    6: 'Cerrado',
  };

  // Priority mapping
  const priorityMap = {
    1: 'Baja',
    2: 'Media',
    3: 'Alta',
    4: 'Crítica',
  };

  // Format comments
  const comments = commentsRaw
    ? Object.values(commentsRaw)
        .sort((a, b) => a.created_at - b.created_at)
        .map(c => ({
          id: c.id,
          author_id: c.author_id,
          message: c.message?.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() ?? '',
          created_at: c.created_at ? new Date(c.created_at * 1000).toISOString() : null,
          customer_visible: c.customer_visible,
          is_solution: c.is_solution,
        }))
    : undefined;

  // Format response
  return {
    success: true,
    ticket: {
      id: ticket.id,
      pretty_id: ticket.pretty_id || `#${ticket.id}`,
      title: ticket.title,
      description: ticket.description,
      status: statusMap[ticket.status_id] || `Status ${ticket.status_id}`,
      status_id: ticket.status_id,
      priority: priorityMap[ticket.priority_id] || `Priority ${ticket.priority_id}`,
      priority_id: ticket.priority_id,
      category_id: ticket.category_id,
      assigned_to: ticket.assigned_id,
      creator_id: ticket.creator_id,
      user_id: ticket.user_id,
      created_at: ticket.created_at ? new Date(ticket.created_at * 1000).toISOString() : null,
      last_update: ticket.last_update ? new Date(ticket.last_update * 1000).toISOString() : null,
      solved_at: ticket.solved_at ? new Date(ticket.solved_at * 1000).toISOString() : null,
      closed_at: ticket.closed_at ? new Date(ticket.closed_at * 1000).toISOString() : null,
      sla_resolution: ticket.sla_incident_resolution,
      sla_first_reply: ticket.sla_incident_first_reply,
      rating: ticket.rating,
    },
    comments,
  };
}
