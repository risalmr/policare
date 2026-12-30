/**
 * CRISIS API CLIENT — Crisis Management. Aturannya sama dengan radarApi.js:
 * tidak ada "sukses palsu", kegagalan selalu dilempar sebagai ApiError.
 */
import { request } from './radarApi';

const query = (params) => new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();

export const crisisApi = {
  list: (params = {}) => request('GET', `/crises?${query({ pageSize: 20, ...params })}`),
  units: () => request('GET', '/crises/units'),
  detail: (id) => request('GET', `/crises/${id}`),
  create: (body, idempotencyKey) => request('POST', '/crises', { body, idempotencyKey }),
  /** Setiap panggilan tercatat di rekam jejak: hanya dipanggil dari tombol, jangan otomatis. */
  identity: (id) => request('POST', `/crises/${id}/verification/identity`),
  /** action: plan, notes, verification/request, verification/result, escalate, resume, resolve, reopen */
  act: (id, action, body, idempotencyKey) => request(action === 'plan' ? 'PUT' : 'POST', `/crises/${id}/${action}`, { body, idempotencyKey }),
};
