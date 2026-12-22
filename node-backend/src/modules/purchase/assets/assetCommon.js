// Small helpers shared by the asset services: the Indian date, day checks and the error the screens read.
import { BadRequestError } from '../../../core/http/index.js';

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
export const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

export const todayIst = () => new Date(Date.now() + IST_OFFSET_MS).toISOString().slice(0, 10);
export const dayOr = (value, fallback) => (ISO_DAY.test(String(value || '').trim()) ? String(value).trim() : fallback);
export const text = (value) => String(value ?? '').trim();
export const tagOf = (id) => 'AST-' + String(id).padStart(5, '0');
export const errorBody = (message) => ({ body: { error: message } });
export const badRequest = (message) => new BadRequestError(message, errorBody(message));

/** Ids from a body's ids list: whole numbers above 0, each once. */
export const idsOf = (body) => [...new Set((Array.isArray(body && body.ids) ? body.ids : []).map((id) => parseInt(id, 10)).filter((id) => id > 0))];
