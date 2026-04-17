import { encodingForModel, Tiktoken } from 'js-tiktoken';

let enc: Tiktoken | null = null;

function getEncoder(): Tiktoken {
  if (!enc) {
    // cl100k_base is used by text-embedding-3-* and gpt-4o
    enc = encodingForModel('gpt-4o-mini');
  }
  return enc;
}

/**
 * Accurate token count using tiktoken.
 * Falls back to char/4 heuristic if encoder fails.
 */
export function countTokens(text: string): number {
  try {
    return getEncoder().encode(text).length;
  } catch {
    return Math.ceil(text.length / 4);
  }
}

/**
 * Fast estimate for code. Uses char/3 — more accurate than char/4 for
 * source code which has heavier punctuation than prose. Still ~10–20%
 * optimistic vs tiktoken, so downstream code should budget accordingly.
 */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 3);
}
