/**
 * =============================================================================
 * AUTH API CLIENT — login, sesi, dan kelola pengguna/role (backend /api/v1)
 *
 * Rancangan sesi:
 *  - Access token (15 menit) disimpan DI MEMORI saja (lewat SecuritySession). Tidak di localStorage,
 *    jadi tidak bisa dicuri skrip lain dari penyimpanan browser.
 *  - Refresh token ada di cookie httpOnly yang diatur server. JavaScript tidak bisa membacanya;
 *    browser mengirimnya otomatis (credentials: 'include') ke /auth/refresh.
 *  - Saat halaman dibuka/dimuat ulang, memori kosong → aplikasi memanggil refresh untuk memulihkan sesi.
 *  - Header X-Requested-With: policare wajib pada refresh/logout (perlindungan CSRF).
 * =============================================================================
 */

import { SecuritySession } from '../utils/security';

export const BASE_URL = `${import.meta.env?.VITE_API_URL || 'http://localhost:3000'}/api/v1`;

export class AuthError extends Error {
  constructor(status, message, code) {
    super(message);
    this.name = 'AuthError';
    this.status = status;
    this.code = code;
  }
}

async function raw(method, path, { body, token, csrf } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (csrf) headers['X-Requested-With'] = 'policare';
  let res;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      method, headers, credentials: 'include', body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new AuthError(0, 'Server tidak dapat dihubungi. Periksa koneksi atau pastikan backend berjalan.');
  }
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    const m = json?.error?.message;
    throw new AuthError(res.status, Array.isArray(m) ? m.join('; ') : m || `Permintaan gagal (HTTP ${res.status})`, json?.error?.code ?? json?.code);
  }
  return json.data;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Beberapa permintaan serentak yang butuh token baru berbagi SATU panggilan refresh (single-flight).
let inflight = null;

/** Tukar cookie refresh dengan access token baru. Mengembalikan { user } atau melempar AuthError(401). */
export function refreshSession() {
  if (!inflight) {
    inflight = (async () => {
      try {
        let data;
        try {
          data = await raw('POST', '/auth/refresh', { csrf: true });
        } catch (err) {
          if (err.status !== 409) throw err; // 409 = tab lain sedang menukar; coba sekali lagi
          await sleep(400);
          data = await raw('POST', '/auth/refresh', { csrf: true });
        }
        SecuritySession.setAccessToken(data.accessToken);
        return data;
      } catch (err) {
        // Sesi benar-benar berakhir (bukan sekadar jaringan putus): beri tahu AuthGate agar kembali ke layar login.
        if (err.status === 401) {
          SecuritySession.clearSession();
          window.dispatchEvent(new Event('policare:session-expired'));
        }
        throw err;
      } finally {
        inflight = null;
      }
    })();
  }
  return inflight;
}

export const authApi = {
  async login(email, password) {
    const data = await raw('POST', '/auth/login', { body: { email, password } });
    SecuritySession.setAccessToken(data.accessToken);
    return data;
  },
  refresh: refreshSession,
  async logout() {
    try { await raw('POST', '/auth/logout', { csrf: true }); } catch { /* tetap keluar di sisi browser */ }
    SecuritySession.clearSession();
  },
  me: () => raw('GET', '/auth/me', { token: SecuritySession.getToken() }),
  async changePassword(currentPassword, newPassword) {
    const data = await raw('POST', '/auth/change-password', {
      token: SecuritySession.getToken(), body: { currentPassword, newPassword },
    });
    SecuritySession.setAccessToken(data.accessToken);
    return data;
  },
};

/** Permintaan terautentikasi untuk /admin/*: otomatis refresh sekali bila access token habis. */
async function authed(method, path, body) {
  const attempt = () => raw(method, path, { body, token: SecuritySession.getToken() });
  try {
    return await attempt();
  } catch (err) {
    if (err.status !== 401) throw err;
    await refreshSession();
    return attempt();
  }
}

export const adminApi = {
  listUsers: () => authed('GET', '/admin/users'),
  createUser: (p) => authed('POST', '/admin/users', p),
  updateUser: (id, p) => authed('PATCH', `/admin/users/${id}`, p),
  resetPassword: (id) => authed('POST', `/admin/users/${id}/reset-password`),
  deleteUser: (id) => authed('DELETE', `/admin/users/${id}`),
  listRoles: () => authed('GET', '/admin/roles'),
  createRole: (p) => authed('POST', '/admin/roles', p),
  updateRole: (id, p) => authed('PATCH', `/admin/roles/${id}`, p),
  deleteRole: (id) => authed('DELETE', `/admin/roles/${id}`),
};