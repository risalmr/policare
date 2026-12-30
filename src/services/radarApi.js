/**
 * =============================================================================
 * RADAR API CLIENT — Voice & Feedback Radar
 * Menghubungkan RadarScreen ke backend (NestJS) di /api/v1.
 *
 * ATURAN PENTING (berbeda dari policareApi.js lama):
 *  - TIDAK ADA fallback "sukses palsu". Bila server mati, ditolak (401/403), atau
 *    data tidak valid, fungsi ini MELEMPAR ApiError dan layar menampilkan kegagalan.
 *  - Setiap aksi tulis mengirim header Idempotency-Key, jadi kirim ulang yang sama
 *    (klik ganda / koneksi putus lalu diulang) tidak membuat data ganda.
 *  - Teks TIDAK di-escape di sini. React sudah meng-escape saat menampilkan, dan
 *    meng-escape sebelum disimpan akan merusak data (misal "Kasir & Admisi" menjadi
 *    "Kasir &amp; Admisi" di database).
 * =============================================================================
 */

import { SecuritySession } from '../utils/security';
import { refreshSession } from './authApi';

const BASE_URL = `${import.meta.env?.VITE_API_URL || 'http://localhost:3000'}/api/v1`;

/** Error dari API. status 0 = server tidak terjangkau. */
export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

/** UUID baru untuk Idempotency-Key. Ada cadangan bila crypto.randomUUID tidak tersedia (bukan HTTPS). */
export function newIdempotencyKey() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  const b = globalThis.crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/**
 * Hasil tidak pasti (jaringan putus / server error): kunci boleh dipakai lagi saat mengulang.
 * Ditolak karena isi salah (4xx): isi akan diubah, jadi wajib pakai kunci baru.
 */
export const isUncertainFailure = (err) => !err?.status || err.status >= 500;

/** Unduh berkas dari API yang butuh token (tidak bisa lewat tautan biasa). */
async function downloadFile(path, filename, retried = false) {
  let res;
  try {
    res = await fetch(`${BASE_URL}${path}`, { headers: { Authorization: `Bearer ${SecuritySession.getToken()}` } });
  } catch {
    throw new ApiError(0, 'Server tidak dapat dihubungi.');
  }
  if (res.status === 401 && !retried && SecuritySession._accessToken) {
    try { await refreshSession(); return downloadFile(path, filename, true); } catch { /* tampilkan 401 */ }
  }
  if (!res.ok) {
    const json = await res.json().catch(() => null);
    throw new ApiError(res.status, json?.error?.message || `Gagal mengunduh (HTTP ${res.status})`);
  }
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Permintaan ke API dengan token login. Dipakai juga oleh surveyApi.js. */
export async function request(method, path, { body, idempotencyKey } = {}, retried = false) {
  const token = SecuritySession.getToken();
  // FormData (unggah berkas): biarkan browser mengatur Content-Type beserta batas multipart-nya.
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  const headers = isForm ? {} : { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (method !== 'GET') headers['Idempotency-Key'] = idempotencyKey || newIdempotencyKey();

  let res;
  try {
    res = await fetch(`${BASE_URL}${path}`, { method, headers, body: isForm ? body : body ? JSON.stringify(body) : undefined });
  } catch {
    throw new ApiError(0, 'Server tidak dapat dihubungi. Periksa koneksi atau pastikan backend berjalan.');
  }

  // Access token (15 menit) habis: tukar lewat cookie refresh sekali, lalu ulangi permintaan yang sama
  // (dengan Idempotency-Key yang sama, jadi aman).
  if (res.status === 401 && !retried && SecuritySession._accessToken) {
    try {
      await refreshSession();
      return request(method, path, { body, idempotencyKey: headers['Idempotency-Key'] }, true);
    } catch { /* gagal refresh: lanjut tampilkan 401 apa adanya */ }
  }

  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    const raw = json?.error?.message;
    const message = Array.isArray(raw) ? raw.join('; ') : raw || `Permintaan gagal (HTTP ${res.status})`;
    throw new ApiError(res.status, message);
  }
  return json; // { success, data, meta }
}

export const radarApi = {
  // ── Data master (untuk dropdown) ───────────────────────────────────────────
  departments: () => request('GET', '/departments'),
  categories: () => request('GET', '/categories'),

  // ── Baca ───────────────────────────────────────────────────────────────────
  /** domain: 'PATIENT_VOICE_VOC' | 'STAFF_VOICE_VOE'. Maksimal 100 data terbaru per panggilan. */
  list: (domain) => request('GET', `/feedbacks?domain=${encodeURIComponent(domain)}&pageSize=100`),
  detail: (id) => request('GET', `/feedbacks/${id}`),
  /** KPI + agregat dari database. days = lebar rentang (hari terakhir sampai hari ini, tanggal WITA). */
  analytics: ({ days = 30 } = {}) => {
    const wita = (back) => new Date(Date.now() + 8 * 3600e3 - back * 864e5).toISOString().slice(0, 10);
    return request('GET', `/feedbacks/analytics?from=${wita(days - 1)}&to=${wita(0)}`);
  },

  /** Korelasi 360° (keluhan pasien <-> masukan staf) + bukti. days = rentang hari terakhir (7-180). */
  matrix: ({ days = 30, includeDismissed = false } = {}) =>
    request('GET', `/feedbacks/360-matrix?days=${days}${includeDismissed ? '&includeDismissed=true' : ''}`),
  /** Keputusan peninjau: status 'CONFIRMED' | 'DISMISSED' | 'PENDING' (batalkan). Aman diulang (PUT). */
  reviewCorrelation: (payload) => request('PUT', '/feedbacks/360-matrix/review', { body: payload }),

  /** Catat di Riwayat Aktivitas bahwa laporan disiapkan. channel: 'SYSTEM' | 'PDF_WHATSAPP' | 'PRINT'. */
  logCorrelationReport: (payload, key) => request('POST', '/feedbacks/360-matrix/reports', { body: payload, idempotencyKey: key }),

  // ── Impor spreadsheet / Excel ──
  /** dryRun=true: pratinjau (tidak menyimpan). dryRun=false: simpan. Kirim `file` ATAU `url`. */
  importData: ({ domain, sourceKind, file, url, dryRun }) => {
    const form = new FormData();
    form.set('domain', domain);
    form.set('sourceKind', sourceKind);
    form.set('dryRun', String(!!dryRun));
    if (url) form.set('url', url);
    if (file) form.set('file', file, file.name);
    return request('POST', '/imports', { body: form });
  },
  importHistory: () => request('GET', '/imports'),
  /** Unduh template (dengan token). format: 'xlsx' | 'csv'. */
  downloadTemplate: (domain, format) => downloadFile(`/imports/template?domain=${domain}&format=${format}`,
    `template-impor-${domain === 'VOC' ? 'keluhan-pasien' : 'masukan-staf'}.${format}`),

  // ── Tugas tindak lanjut ──
  /** Filter: { status, active, overdue, departmentId, feedbackId, correlationKey, page, pageSize }. meta.summary = { active, overdue }. */
  tasks: (filter = {}) => {
    const q = new URLSearchParams(Object.entries(filter).filter(([, v]) => v !== undefined && v !== ''));
    return request('GET', `/tasks?${q}`);
  },
  /** source: { feedbackId } (keluhan/masukan) atau { correlationKey } (korelasi yang sudah dikonfirmasi). */
  createTask: (source, payload, key) => (source.correlationKey
    ? request('POST', '/feedbacks/360-matrix/tasks', { body: { ...payload, correlationKey: source.correlationKey }, idempotencyKey: key })
    : request('POST', `/feedbacks/${source.feedbackId}/tasks`, { body: payload, idempotencyKey: key })),
  updateTask: (id, payload) => request('PATCH', `/tasks/${id}`, { body: payload }),
  updateTaskStatus: (id, payload) => request('PATCH', `/tasks/${id}/status`, { body: payload }),

  // ── Kotak masuk WhatsApp (butuh hak ubah di Radar) ──
  /** view: 'new' | 'handled'. meta: { summary: { unhandled }, connected, simulation }. */
  whatsappConversations: (filter = {}) => request('GET', `/whatsapp/conversations?${new URLSearchParams(filter)}`),
  whatsappConversation: (id) => request('GET', `/whatsapp/conversations/${id}`),
  /** Jadikan pesan terpilih satu keluhan. Hasil: { feedbackId }. */
  whatsappConvert: (id, payload, key) => request('POST', `/whatsapp/conversations/${id}/feedback`, { body: payload, idempotencyKey: key }),
  /** status: 'DISMISSED' (bukan keluhan) | 'NEW' (kembalikan). */
  whatsappMark: (id, payload) => request('PATCH', `/whatsapp/conversations/${id}/messages`, { body: payload }),
  /** Buat satu chat contoh. Ditolak server di produksi. */
  whatsappSimulate: () => request('POST', '/whatsapp/simulate'),

  // ── Tulis ──────────────────────────────────────────────────────────────────
  createManual: (payload, key) => request('POST', '/feedbacks/manual', { body: payload, idempotencyKey: key }),
  createStaffVoice: (payload, key) => request('POST', '/feedbacks/internal-voice', { body: payload, idempotencyKey: key }),
  reply: (id, payload) => request('POST', `/feedbacks/${id}/replies`, { body: payload }),
  /** status: 'RESOLVED' dll. resolutionNote: catatan penyelesaian (maks. 2000 karakter). */
  updateStatus: (id, payload) => request('PATCH', `/feedbacks/${id}/status`, { body: payload }),
  retryReply: (id, replyId) => request('POST', `/feedbacks/${id}/replies/${replyId}/retry`),
  escalate: (id, payload) => request('POST', `/feedbacks/${id}/escalations`, { body: payload }),
  crisis: (id) => request('POST', `/feedbacks/${id}/crisis`),
  /** Toggle: klik pertama = dukung, klik kedua = batal. Hasil: { upvoted, upvotesCount } */
  toggleUpvote: (id) => request('POST', `/feedbacks/internal-voice/${id}/upvotes`),
};

export default radarApi;