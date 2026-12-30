/**
 * ACTIVITY API CLIENT — Riwayat Aktivitas. Hanya membaca; catatan ditulis server saat aksinya terjadi.
 */
import { request } from './radarApi';

export const activityApi = {
  /** Filter: { type, q, from, to, page }. Tanggal YYYY-MM-DD (WITA). meta = { total, summary, types }. */
  list: (params = {}) => {
    const filled = Object.entries({ pageSize: 30, ...params }).filter(([, v]) => v);
    return request('GET', `/activities?${new URLSearchParams(filled)}`);
  },
};
