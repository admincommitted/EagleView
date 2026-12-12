import { orderedChecks } from '../shared/orderedChecks.js';

const filled = (value) => String(value ?? '').trim() !== '';

/** POST / and PUT /:id - a draft may be incomplete, but it must say which MAWB at which custom house. */
export const manifestBodySchema = orderedChecks((body) => {
  if (!filled(body.customHouse)) return 'Custom house is required';
  if (!filled(body.mawbNo)) return 'MAWB number is required';
  if (body.houses !== undefined && !Array.isArray(body.houses)) return 'houses must be a list';
  return '';
});

/** GET /houses-from-dockets?mawbNo= */
export const docketHousesQuerySchema = orderedChecks((query) =>
  filled(query.mawbNo) ? '' : 'Give the MAWB number first',
);

/** POST /filings/:filingId/reply { fileName, content } */
export const replyBodySchema = orderedChecks((body) => (filled(body.content) ? '' : 'The reply file is empty'));
