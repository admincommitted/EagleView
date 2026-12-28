// MS SQL gives up on one query that lists tens of thousands of ids ("the query processor ran out of internal
// resources"): the cost centre report of a full year did, and the screen showed nothing. A long list of ids is asked
// for in pieces of this size instead, and the answers are put together.
export const IDS_PER_QUERY = 1000;

/** [1 ... 2500] -> [[1 ... 1000], [1001 ... 2000], [2001 ... 2500]]; an empty list gives no piece at all. */
export function idChunks(ids, size = IDS_PER_QUERY) {
  const list = Array.isArray(ids) ? ids : [];
  const step = Math.max(1, Math.floor(Number(size)) || IDS_PER_QUERY);
  const pieces = [];
  for (let start = 0; start < list.length; start += step) pieces.push(list.slice(start, start + step));
  return pieces;
}
