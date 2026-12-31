/**
 * PROMOTION API CLIENT — Promosi & Edukasi. Aturannya sama dengan radarApi.js:
 * tidak ada "sukses palsu", kegagalan selalu dilempar sebagai ApiError.
 */
import { request } from './radarApi';

const query = (params) => new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();

export const promotionApi = {
  list: (params) => request('GET', `/promotions?${query(params)}`),
  detail: (id) => request('GET', `/promotions/${id}`),
  /** meta.signals = kategori keluhan terbanyak (kosong bila tidak punya akses Voice & Feedback). */
  ideas: () => request('GET', '/promotions/ideas'),
  createIdea: (body, idempotencyKey) => request('POST', '/promotions/ideas', { body, idempotencyKey }),
  dismissIdea: (id, idempotencyKey) => request('POST', `/promotions/ideas/${id}/dismiss`, { body: {}, idempotencyKey }),
  save: (id, body, idempotencyKey) => request(id ? 'PUT' : 'POST', id ? `/promotions/${id}` : '/promotions', { body, idempotencyKey }),
  /** action: submit, approve, schedule, publish, cancel, results */
  act: (id, action, body, idempotencyKey) => request(action === 'results' ? 'PUT' : 'POST', `/promotions/${id}/${action}`, { body: body ?? {}, idempotencyKey }),
};
