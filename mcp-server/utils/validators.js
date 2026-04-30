/**
 * Validation utilities for MCP tools
 */

/**
 * Validate date format YYYY-MM-DD
 */
export function validateDateFormat(dateStr) {
  const regex = /^\d{4}-\d{2}-\d{2}$/;
  if (!regex.test(dateStr)) {
    throw new Error(`Invalid date format: ${dateStr}. Expected YYYY-MM-DD`);
  }
  
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) {
    throw new Error(`Invalid date: ${dateStr}`);
  }
  
  return date;
}

/**
 * Validate datetime format YYYY-MM-DD HH:MM
 */
export function validateDateTimeFormat(dateTimeStr) {
  const regex = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/;
  if (!regex.test(dateTimeStr)) {
    throw new Error(`Invalid datetime format: ${dateTimeStr}. Expected YYYY-MM-DD HH:MM`);
  }
  
  const [datePart, timePart] = dateTimeStr.split(' ');
  const [year, month, day] = datePart.split('-').map(Number);
  const [hour, minute] = timePart.split(':').map(Number);
  
  const date = new Date(year, month - 1, day, hour, minute);
  if (isNaN(date.getTime())) {
    throw new Error(`Invalid datetime: ${dateTimeStr}`);
  }
  
  return date;
}

/**
 * Validate that 'from' date is before 'to' date
 */
export function validateDateRange(from, to) {
  if (from > to) {
    throw new Error(`'from' date must be before or equal to 'to' date`);
  }
}

/**
 * Validate that date is not in the future
 */
export function validateNotFuture(date) {
  const now = new Date();
  if (date > now) {
    throw new Error(`Date cannot be in the future`);
  }
}

/**
 * Calculate hours between two dates
 */
export function calculateHours(from, to) {
  const diff = to - from;
  return diff / (1000 * 60 * 60); // Convert milliseconds to hours
}

/**
 * Validate hours worked (max per day)
 */
export function validateHours(hours, maxHoursPerDay = 12) {
  if (hours <= 0) {
    throw new Error(`Hours must be positive, got: ${hours}`);
  }
  
  if (hours > maxHoursPerDay) {
    throw new Error(`Cannot register more than ${maxHoursPerDay} hours in a single entry (got ${hours.toFixed(2)}h)`);
  }
  
  return hours;
}

/**
 * Validate ticket ID
 */
export function validateTicketId(ticketId) {
  const id = Number(ticketId);
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error(`Invalid ticket ID: ${ticketId}`);
  }
  return id;
}

/**
 * Validate category ID
 */
export function validateCategoryId(categoryId) {
  const id = Number(categoryId);
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error(`Invalid category ID: ${categoryId}`);
  }
  return id;
}

/**
 * Convert "YYYY-MM-DD HH:MM" to Unix timestamp (seconds, UTC-3 Uruguay)
 */
export function toUnixTimestamp(dateTimeStr) {
  const [datePart, timePart] = dateTimeStr.split(' ');
  const [year, month, day] = datePart.split('-').map(Number);
  const [hour, minute] = timePart.split(':').map(Number);
  
  // Interpreta la hora como UTC-3 (Uruguay)
  const utcMs = Date.UTC(year, month - 1, day, hour + 3, minute, 0);
  return Math.floor(utcMs / 1000);
}
