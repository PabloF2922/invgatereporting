import { apiClient } from '../utils/apiClient.js';
import {
  validateTicketId,
  validateCategoryId,
  validateDateTimeFormat,
  validateDateRange,
  validateNotFuture,
  validateHours,
  calculateHours,
  toUnixTimestamp,
} from '../utils/validators.js';
import { improveComment } from '../utils/commentImprover.js';

/**
 * Tool: Post Timetracking
 * Registra horas trabajadas en un ticket
 */
export async function postTimetrackingTool(args, config) {
  const { ticket_id, category_id, from, to, comment, improve_comment = false } = args;
  const userId = config.user_id;

  // Validate inputs
  const ticketId = validateTicketId(ticket_id);
  const categoryId = validateCategoryId(category_id);
  const fromDateTime = validateDateTimeFormat(from);
  const toDateTime = validateDateTimeFormat(to);

  // Validate date range
  validateDateRange(fromDateTime, toDateTime);
  validateNotFuture(toDateTime);

  // Calculate and validate hours
  const hours = calculateHours(fromDateTime, toDateTime);
  validateHours(hours, config.max_hours_per_day);

  // Improve comment if requested
  let finalComment = comment;
  let commentImprovement = null;

  if (improve_comment && comment) {
    commentImprovement = await improveComment(comment);
    finalComment = commentImprovement.improved;
  }

  // Convert to Unix timestamps
  const fromUnix = toUnixTimestamp(from);
  const toUnix = toUnixTimestamp(to);

  // Prepare request body
  const body = {
    request_id: ticketId,
    user_id: userId,
    category_id: categoryId,
    from: fromUnix,
    to: toUnix,
  };

  if (finalComment) {
    body.comment = finalComment;
  }

  // Call InvGate API
  const response = await apiClient.post('timetracking', body);

  // Extract timetracking ID from response
  let timetrackingId = null;
  if (response && response.timetracking_id) {
    timetrackingId = response.timetracking_id;
  } else if (Array.isArray(response) && response[0]?.timetracking_id) {
    timetrackingId = response[0].timetracking_id;
  }

  // Format response
  return {
    success: true,
    timetracking_id: timetrackingId,
    ticket_id: ticketId,
    user_id: userId,
    category_id: categoryId,
    category_name: config.categories[categoryId] || `Category ${categoryId}`,
    from: from,
    to: to,
    hours_registered: parseFloat(hours.toFixed(2)),
    comment: finalComment,
    comment_improvement: commentImprovement ? {
      original: commentImprovement.original,
      improved: commentImprovement.improved,
      method: commentImprovement.method,
    } : null,
    api_response: response,
  };
}
