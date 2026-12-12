import { orderedChecks } from '../shared/orderedChecks.js';

const filled = (value) => String(value ?? '').trim() !== '';

/** POST / and PUT /:id - a draft may be incomplete, but it must say at which custom house it is filed. */
export const jobBodySchema = orderedChecks((body) => {
  if (!filled(body.customHouse)) return 'Custom house is required';
  if (body.masters !== undefined && !Array.isArray(body.masters)) return 'masters must be a list';
  return '';
});

/** GET /bls-from-dockets?mblNo=&direction= */
export const docketBlsQuerySchema = orderedChecks((query) =>
  filled(query.mblNo) ? '' : 'Give the master BL number first',
);

/** POST /filings/:filingId/reply { fileName, content } */
export const replyBodySchema = orderedChecks((body) => (filled(body.content) ? '' : 'The reply file is empty'));
