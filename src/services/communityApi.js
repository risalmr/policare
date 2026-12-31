/**
 * COMMUNITY API CLIENT — Komunitas Pasien. Aturannya sama dengan radarApi.js:
 * tidak ada "sukses palsu", kegagalan selalu dilempar sebagai ApiError.
 */
import { request } from './radarApi';

const query = (params) => new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();
const write = (method, path) => (body, idempotencyKey) => request(method, path, { body, idempotencyKey });

export const communityApi = {
  /** Semua komunitas. meta: summary, latest (anggota terbaru), attention (perlu disapa). */
  list: () => request('GET', '/communities'),
  members: (id, params) => request('GET', `/communities/${id}/members?${query(params)}`),
  roster: (id) => request('GET', `/communities/${id}/roster`),
  activities: (id) => request('GET', `/communities/${id}/activities`),
  attendance: (activityId) => request('GET', `/communities/activities/${activityId}/attendance`),
  /** Setiap panggilan tercatat di Riwayat Aktivitas: hanya dipanggil dari tombol, jangan otomatis. */
  contact: (memberId) => request('POST', `/communities/members/${memberId}/contact`),

  save: (id, body, key) => (id ? write('PUT', `/communities/${id}`) : write('POST', '/communities'))(body, key),
  addMember: (id, body, key) => write('POST', `/communities/${id}/members`)(body, key),
  move: (memberId, communityId, key) => write('POST', `/communities/members/${memberId}/move`)({ communityId }, key),
  leave: (memberId, reason, key) => write('POST', `/communities/members/${memberId}/leave`)({ reason }, key),
  recordActivity: (id, body, key) => write('POST', `/communities/${id}/activities`)(body, key),
  correctActivity: (activityId, body, key) => write('PUT', `/communities/activities/${activityId}`)(body, key),
};
