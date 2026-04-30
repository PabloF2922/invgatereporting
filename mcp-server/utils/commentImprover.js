/**
 * Comment Improver using AI
 * Mejora comentarios de timetracking para que sean profesionales y claros
 */

const SYSTEM_PROMPT = `Eres un asistente experto en redacción de registros de timetracking profesionales para un equipo de IT.

Tu tarea es mejorar comentarios de horas trabajadas manteniendo:
- Brevedad (máximo 100 caracteres)
- Claridad técnica
- Profesionalismo
- El contexto técnico real del trabajo

REGLAS:
- Si el comentario ya es bueno y profesional, devuélvelo sin cambios
- No inventes detalles que no están implícitos en el comentario original
- Usa terminología técnica apropiada para un equipo de IT (DBA, DevOps, etc.)
- Mantén el español rioplatense (Uruguay/Argentina)
- Si el comentario es muy vago, mejora lo que puedas pero no agregues información falsa

Responde SOLO con el comentario mejorado, sin explicaciones adicionales.`;

/**
 * Improve a timetracking comment using simple rules (fallback if no AI available)
 */
function improveFallback(comment) {
  // Simple improvements without AI
  let improved = comment.trim();
  
  // Capitalize first letter
  improved = improved.charAt(0).toUpperCase() + improved.slice(1);
  
  // Add period if missing
  if (!improved.endsWith('.') && !improved.endsWith('!') && !improved.endsWith('?')) {
    improved += '.';
  }
  
  // Common replacements for professional tone
  const replacements = {
    'arreglé': 'corregí',
    'arreglar': 'corregir',
    'bug': 'error',
    'revisar': 'analizar',
    'hacer': 'realizar',
    'ver': 'revisar',
  };
  
  for (const [casual, professional] of Object.entries(replacements)) {
    const regex = new RegExp(`\\b${casual}\\b`, 'gi');
    improved = improved.replace(regex, professional);
  }
  
  return improved;
}

/**
 * Improve a comment using AI (if configured) or fallback to simple rules
 */
export async function improveComment(comment) {
  // For now, use the fallback
  // TODO: Implement AI-based improvement when API key is configured
  const apiKey = process.env.OPENAI_API_KEY;
  
  if (!apiKey) {
    console.error('[CommentImprover] No OPENAI_API_KEY configured, using fallback');
    return {
      original: comment,
      improved: improveFallback(comment),
      method: 'fallback',
    };
  }
  
  try {
    // TODO: Implement OpenAI API call
    // For MVP, use fallback
    console.error('[CommentImprover] AI improvement not yet implemented, using fallback');
    return {
      original: comment,
      improved: improveFallback(comment),
      method: 'fallback',
    };
  } catch (error) {
    console.error('[CommentImprover] Error improving comment:', error.message);
    return {
      original: comment,
      improved: improveFallback(comment),
      method: 'fallback',
      error: error.message,
    };
  }
}
