/**
 * Vector helpers for CLIP similarity search.
 *
 * Everything is L2-normalized on the way in, which turns cosine similarity into
 * a plain dot product — the only operation on the hot path.
 */

/** Normalizes a vector in place to unit length and returns it. */
export function normalize(vector: Float32Array): Float32Array {
  let sumSquares = 0;
  for (const value of vector) sumSquares += value * value;

  const magnitude = Math.sqrt(sumSquares);
  if (magnitude === 0) return vector;

  for (let i = 0; i < vector.length; i += 1) vector[i] /= magnitude;
  return vector;
}

/**
 * Dot product of a query vector against one row of a flat matrix.
 *
 * @param matrix Row-major matrix of normalized vectors.
 * @param row Row index.
 * @param dim Vector length.
 * @param query Normalized query vector.
 */
export function dotRow(
  matrix: Float32Array,
  row: number,
  dim: number,
  query: Float32Array
): number {
  const offset = row * dim;
  let sum = 0;
  for (let i = 0; i < dim; i += 1) sum += matrix[offset + i] * query[i];
  return sum;
}
