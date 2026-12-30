/**
 * SURVEY API CLIENT — Studio Riset (SKM). Aturannya sama dengan radarApi.js:
 * tidak ada "sukses palsu", kegagalan selalu dilempar sebagai ApiError.
 */
import { BASE_URL } from './authApi';
import { ApiError, request } from './radarApi';

export const surveyApi = {
  units: () => request('GET', '/surveys/units'),
  template: () => request('GET', '/surveys/skm/template'),
  saveTemplate: (questions) => request('PUT', '/surveys/skm/template', { body: { questions } }),

  list: (type) => request('GET', `/surveys?type=${type}&pageSize=100`),
  detail: (id) => request('GET', `/surveys/${id}`),
  results: (id) => request('GET', `/surveys/${id}/results`),
  comments: (id) => request('GET', `/surveys/${id}/comments?pageSize=100`),

  /** idempotencyKey: pakai kunci yang sama saat mengulang, supaya tidak meluncurkan dua survei. */
  launchSkm: (body, idempotencyKey) => request('POST', '/surveys/skm', { body, idempotencyKey }),
  launchCustom: (body, idempotencyKey) => request('POST', '/surveys/custom', { body, idempotencyKey }),
  update: (id, body) => request('PATCH', `/surveys/${id}`, { body }),
};

/** Alamat yang dibuka responden saat memindai QR. */
export const surveyLink = (token) => `${window.location.origin}/s/${token}`;

// ── Sisi responden: tanpa login, jadi sengaja tidak memakai request() yang mengirim token petugas ──
async function publicRequest(path, options) {
  let res;
  try {
    res = await fetch(`${BASE_URL}/public/surveys/${path}`, options);
  } catch {
    throw new ApiError(0, 'Tidak ada koneksi. Periksa internet Anda lalu coba lagi.');
  }
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    const raw = json?.error?.message;
    throw new ApiError(res.status, (Array.isArray(raw) ? raw.join('; ') : raw) || 'Terjadi gangguan. Coba lagi sebentar.');
  }
  return json.data;
}
export const publicSurveyApi = {
  form: (token) => publicRequest(encodeURIComponent(token)),
  submit: (token, body) => publicRequest(`${encodeURIComponent(token)}/responses`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  }),
};
