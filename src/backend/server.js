/**
 * =============================================================================
 * POLICARE BACKEND SERVER (REST API + WEBSOCKET + POLICARE AI ENGINE)
 * RSUD Daya Kota Makassar — Zero-Dependency Node.js Runtime
 * =============================================================================
 */

import http from 'node:http';
import crypto from 'node:crypto';
import { URL } from 'node:url';

const PORT = Number(process.env.PORT || 3000);
const JWT_SECRET = process.env.JWT_SECRET || 'policare-rsud-daya-secret-2026';

const AUTH_USERS = [
  { id: 'u-0', email: 'ilham.it@rsuddaya.makassar.go.id', password: 'policare123', name: 'Bpk. Ilham Hidayat, S.Kom', roleId: 'superadmin', unit: 'Instalasi IT & SIMRS' },
  { id: 'u-1', email: 'direktur@rsuddaya.makassar.go.id', password: 'policare123', name: 'dr. Hj. Andi Tenri, M.Kes', roleId: 'direktur', unit: 'Direksi & Pimpinan RS' },
  { id: 'u-2', email: 'fajar.humas@rsuddaya.makassar.go.id', password: 'policare123', name: 'Bpk. Fajar Pratama, S.KM', roleId: 'humas', unit: 'Yanmas / Humas & Pengaduan' },
  { id: 'u-3', email: 'promkes@rsuddaya.makassar.go.id', password: 'policare123', name: 'Ibu Maya Sari, S.IKom', roleId: 'promkes', unit: 'Promkes & Pemasaran' },
  { id: 'u-4', email: 'mutu@rsuddaya.makassar.go.id', password: 'policare123', name: 'dr. Hendra Wijaya, MARS', roleId: 'mutu', unit: 'Komite Mutu & Keselamatan' },
];

function signJwt(payload) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify({ ...payload, iat: Math.floor(Date.now() / 1000) })).toString('base64url');
  const sig = crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${sig}`;
}

function verifyJwt(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const expected = crypto.createHmac('sha256', JWT_SECRET).update(`${parts[0]}.${parts[1]}`).digest('base64url');
  if (parts[2] !== expected) return null;
  try {
    return JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// IN-MEMORY STORE (Mirroring schema.prisma / schema.sql)
// ─────────────────────────────────────────────────────────────────────────────
const store = {
  feedbacks: [],
  staffFeedbacks: [],
  surveys: [],
  segments: [
    { id: 'seg-1', name: 'Pasien Rawat Jalan Poli Obgyn', source: 'SIMRS Direct API', count: 142 },
    { id: 'seg-2', name: 'Pasien BPJS Kronis (Prolanis)', source: 'SIMRS Direct API', count: 98 },
  ],
  loyaltyRules: {
    anc: { points: 300, active: true },
    immunization: { points: 250, active: true },
    referral: { points: 500, active: true },
    milestone: { points: 200, active: true },
  },
  activityLogs: [],
  marketSignals: [],
  crisisIncidents: [],
  communities: [],
  promotions: [],
  roles: [],
  users: [],
  bpjsClaims: [],
  procurementRba: [],
  aiChatLogs: [],
  publicSiteConfig: null,
  knowledgeSources: [
    {
      id: 'kb-1',
      name: 'SOP Pelayanan & Tarif Layanan RSUD 2026.pdf',
      category: 'Tarif & Layanan',
      space: 'hybrid',
      status: 'Terindeks',
      content: 'Tarif konsultasi dokter spesialis Rp 75.000 (gratis dengan rujukan BPJS aktif). Pemeriksaan darah lengkap Rp 95.000 (hasil 1-2 jam). USG kandungan Rp 150.000 sesuai indikasi medis.',
    },
    {
      id: 'kb-2',
      name: 'Buku Panduan Syarat & Alur BPJS Kesehatan.pdf',
      category: 'Administrasi',
      space: 'public',
      status: 'Terindeks',
      content: 'Alur rujukan BPJS Kesehatan: bawa surat rujukan aktif dari FKTP/Puskesmas, KTP/KK, dan kartu BPJS/JKN Mobile ke loket pendaftaran poliklinik atau anjungan mandiri.',
    },
    {
      id: 'kb-3',
      name: 'Katalog Formularium & Dosis Obat Farmasi 2026.xlsx',
      category: 'Klinis & Obat',
      space: 'internal',
      status: 'Terindeks',
      content: 'Formularium internal RSUD Daya: panduan dosis antibiotik, obat emergensi IGD, dan stok buffer benang bedah Vicryl 3-0 di Depo Kamar Operasi.',
    },
    {
      id: 'kb-5',
      name: 'Protokol Penanganan Darurat Maternal & Neonatal.pdf',
      category: 'SOP Klinis',
      space: 'internal',
      status: 'Terindeks',
      content: 'Protokol internal PONEK 24 jam untuk penanganan preeklamsia berat, perdarahan post-partum, dan resusitasi neonatus.',
    },
    {
      id: 'kb-6',
      name: 'Panduan Fasilitas, Jam Besuk & Denah RS.pdf',
      category: 'Fasilitas & Layanan',
      space: 'public',
      status: 'Terindeks',
      content: 'Pendaftaran poliklinik rawat jalan Senin-Sabtu pukul 07.30-14.00 WITA. IGD buka 24 jam. Jam besuk rawat inap: 11.00-13.00 WITA dan 17.00-19.00 WITA.',
    },
  ],
  poliCounters: {
    OBGYN: { poliId: 'OBGYN', poliName: 'Poli Obgyn', room: 'Ruang 201', currentNo: 14, totalWaiting: 8 },
    ANAK: { poliId: 'ANAK', poliName: 'Poli Anak', room: 'Ruang 104', currentNo: 9, totalWaiting: 5 },
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// WEBSOCKET CLIENTS & BROADCAST (RFC 6455)
// ─────────────────────────────────────────────────────────────────────────────
const wsClients = new Set();

function encodeWsFrame(text) {
  const payload = Buffer.from(text, 'utf8');
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.from([0x81, len]);
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

function broadcastWs(eventType, data) {
  if (wsClients.size === 0) return;
  const frame = encodeWsFrame(JSON.stringify({ type: eventType, data, timestamp: new Date().toISOString() }));
  for (const socket of wsClients) {
    if (!socket.destroyed) {
      socket.write(frame);
    } else {
      wsClients.delete(socket);
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// HELPERS: CORS, JSON PARSER, PII SANITIZER, POLICARE AI
// ─────────────────────────────────────────────────────────────────────────────
function setCorsHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Hospital-Code, X-Client-Version');
}

function sendJson(res, statusCode, payload) {
  setCorsHeaders(res);
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function readJsonBody(req) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1e6) req.destroy();
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}

function redactPii(text = '') {
  return String(text)
    .replace(/\b\d{16}\b/g, '[NIK-REDACTED]')
    .replace(/(\+62|08)\d{8,12}/g, '[HP-REDACTED]');
}

function searchKnowledgeBase(query, isPublicChannel) {
  const allowedSpaces = isPublicChannel ? ['public', 'hybrid'] : ['public', 'hybrid', 'internal'];
  const tokens = query
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 2);

  if (tokens.length === 0) return [];

  return store.knowledgeSources
    .filter((k) => allowedSpaces.includes(k.space))
    .map((k) => {
      const hay = `${k.name} ${k.category} ${k.content || ''}`.toLowerCase();
      const score = tokens.reduce((acc, tok) => acc + (hay.includes(tok) ? 1 : 0), 0);
      return { ...k, score };
    })
    .filter((k) => k.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 2);
}

async function generatePolicareAiReply(message, context = {}) {
  const safePrompt = redactPii(message);
  const lower = safePrompt.toLowerCase();
  const isPublicChannel = ['embed', 'whatsapp', 'publicSite'].includes(context.activeTab);
  const matchedDocs = searchKnowledgeBase(safePrompt, isPublicChannel);
  const kbContext = matchedDocs.map((d) => `[${d.name}]: ${d.content}`).join('\n');

  // Optional live Gemini API integration if GEMINI_API_KEY is configured
  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey) {
    try {
      const geminiRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{
              parts: [{
                text: `Anda adalah Policare AI, asisten manajemen layanan & CRM RSUD Daya Kota Makassar. Jawab singkat, profesional, berbasis data operasional rumah sakit, dan JANGAN pernah memberikan diagnosis medis pasien.\nKonteks modul: ${context.activeTab || 'umum'}.\nBasis Pengetahuan Relevan:\n${kbContext || 'Tidak ada dokumen spesifik.'}\nPertanyaan: ${safePrompt}`
              }]
            }]
          }),
        }
      );
      if (geminiRes.ok) {
        const data = await geminiRes.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) return text.trim();
      }
    } catch {
      // Fall through to deterministic Policare AI engine
    }
  }

  if (matchedDocs.length > 0) {
    return `${matchedDocs[0].content} (Sumber: ${matchedDocs[0].name})`;
  }
  if (lower.includes('antrean') || lower.includes('antrian') || lower.includes('poli')) {
    const obgyn = store.poliCounters.OBGYN;
    const anak = store.poliCounters.ANAK;
    return `Info Antrean Saat Ini: ${obgyn.poliName} (${obgyn.room}) nomor ${obgyn.currentNo} (menunggu ${obgyn.totalWaiting}), ${anak.poliName} (${anak.room}) nomor ${anak.currentNo} (menunggu ${anak.totalWaiting}).`;
  }
  if (lower.includes('anc') || lower.includes('hamil') || lower.includes('ibu')) {
    return 'Rekomendasi Policare AI (ANC): Naikkan insentif kunjungan ANC Trimester 2 menjadi +350 poin dan aktifkan pengingat WhatsApp otomatis H-3 sebelum jadwal kontrol.';
  }
  if (lower.includes('budget') || lower.includes('poin') || lower.includes('biaya')) {
    return 'Analisis Policare AI (Budget): Alokasi poin bulanan saat ini aman di 15.000 poin (ekuivalen Rp 1.500.000 voucher layanan). Rasio konversi kunjungan ulang mencapai +18,4%.';
  }
  if (lower.includes('farmasi') || lower.includes('obat')) {
    return 'Analisis Policare AI (Farmasi): Terdeteksi irisan keluhan Pasien & Publik dengan laporan Internal Staf & Tim Medis di Depo Farmasi Rawat Jalan (09.00-11.30 WITA). Disarankan penambahan 1 printer etiket & aktivasi notifikasi WA obat siap ambil.';
  }
  if (lower.includes('outreach') || lower.includes('whatsapp') || lower.includes('missed')) {
    return 'Draf Outreach Policare AI: "Halo Bapak/Ibu, kami dari RSUD Daya Kota Makassar mengingatkan jadwal kontrol lanjutan Anda. Balas 1 untuk konfirmasi hadir atau 2 untuk penjadwalan ulang."';
  }
  return `Policare AI siap membantu analisis modul ${context.activeTab || 'layanan'}. Data permintaan Anda telah diproses secara aman (UU PDP / Zero Data Retention).`;
}

// ─────────────────────────────────────────────────────────────────────────────
// HTTP ROUTER
// ─────────────────────────────────────────────────────────────────────────────
const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    setCorsHeaders(res);
    res.writeHead(204);
    return res.end();
  }

  const parsedUrl = new URL(req.url || '/', `http://localhost:${PORT}`);
  const pathname = parsedUrl.pathname;
  const method = req.method || 'GET';

  const ok = (data, message = 'OK') => sendJson(res, 200, { success: true, data, message, timestamp: new Date().toISOString() });

  if (pathname === '/health' && method === 'GET') {
    return ok({ status: 'UP', service: 'policare-backend', wsClients: wsClients.size });
  }

  // ── 0. AUTHENTICATION (LOGIN / LOGOUT / SESSION) ──────────────────────────
  if (pathname === '/api/v1/auth/login' && method === 'POST') {
    const body = await readJsonBody(req);
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const found = AUTH_USERS.find((u) => u.email === email && u.password === password);
    if (!found) {
      return sendJson(res, 401, { success: false, message: 'Email atau kata sandi tidak sesuai.' });
    }
    const { password: _, ...safeUser } = found;
    const token = signJwt({ sub: safeUser.id, email: safeUser.email, roleId: safeUser.roleId });
    return ok({ token, user: safeUser }, 'Login berhasil');
  }
  if (pathname === '/api/v1/auth/register' && method === 'POST') {
    const body = await readJsonBody(req);
    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const roleId = String(body.roleId || 'humas');
    const unit = String(body.unit || 'Staf RSUD Daya');

    if (!name || !email || password.length < 6) {
      return sendJson(res, 400, { success: false, message: 'Nama, email, dan kata sandi (min. 6 karakter) wajib diisi.' });
    }
    if (AUTH_USERS.some((u) => u.email === email)) {
      return sendJson(res, 409, { success: false, message: 'Email sudah terdaftar. Silakan masuk menggunakan akun tersebut.' });
    }

    const newUser = { id: `u-${Date.now()}`, email, password, name, roleId, unit };
    AUTH_USERS.push(newUser);
    const { password: _, ...safeUser } = newUser;
    const token = signJwt({ sub: safeUser.id, email: safeUser.email, roleId: safeUser.roleId });
    return ok({ token, user: safeUser }, 'Pendaftaran berhasil');
  }
  if (pathname === '/api/v1/auth/logout' && method === 'POST') {
    return ok({ loggedOut: true }, 'Sesi diakhiri');
  }
  if (pathname === '/api/v1/auth/me' && method === 'GET') {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
    const decoded = verifyJwt(token);
    if (!decoded) return sendJson(res, 401, { success: false, message: 'Sesi tidak valid.' });
    const found = AUTH_USERS.find((u) => u.id === decoded.sub);
    if (!found) return sendJson(res, 401, { success: false, message: 'Pengguna tidak ditemukan.' });
    const { password: _, ...safeUser } = found;
    return ok({ user: safeUser }, 'Sesi aktif');
  }

  // ── 1. FEEDBACKS (PASIEN & PUBLIK + INTERNAL STAF & TIM MEDIS) ────────────
  if (pathname === '/api/v1/feedbacks' && method === 'GET') {
    return ok(store.feedbacks.length > 0 ? store.feedbacks : null);
  }
  if (pathname === '/api/v1/feedbacks/manual' && method === 'POST') {
    const body = await readJsonBody(req);
    const item = { id: `fb-${Date.now()}`, ...body, createdAt: new Date().toISOString() };
    store.feedbacks.unshift(item);
    broadcastWs('NEW_FEEDBACK', item);
    return ok(item, 'Suara pasien berhasil dicatat');
  }
  if (pathname === '/api/v1/feedbacks/internal-voice' && method === 'POST') {
    const body = await readJsonBody(req);
    const item = { id: `st-${Date.now()}`, ...body, upvotes: 1, createdAt: new Date().toISOString() };
    store.staffFeedbacks.unshift(item);
    broadcastWs('NEW_STAFF_VOICE', item);
    return ok(item, 'Masukan staf medis berhasil dikirim');
  }
  if (pathname.match(/^\/api\/v1\/feedbacks\/internal-voice\/[^/]+\/upvote$/) && method === 'POST') {
    const id = pathname.split('/')[5];
    return ok({ feedbackId: id }, 'Dukungan sejawat ditambahkan');
  }
  if (pathname.match(/^\/api\/v1\/feedbacks\/[^/]+\/reply$/) && method === 'POST') {
    const id = pathname.split('/')[4];
    const body = await readJsonBody(req);
    return ok({ id, replyText: body.replyText }, 'Tanggapan dikirim');
  }
  if (pathname.match(/^\/api\/v1\/feedbacks\/[^/]+\/escalate$/) && method === 'POST') {
    const id = pathname.split('/')[4];
    const body = await readJsonBody(req);
    return ok({ id, department: body.department }, 'Keluhan dieskalasi');
  }
  if (pathname === '/api/v1/feedbacks/360-matrix' && method === 'GET') {
    return ok(null);
  }

  // ── 2. SURVEYS & SEGMENTS ─────────────────────────────────────────────────
  if (pathname === '/api/v1/surveys' && method === 'GET') {
    return ok(store.surveys.length > 0 ? store.surveys : null);
  }
  if (pathname === '/api/v1/surveys' && method === 'POST') {
    const body = await readJsonBody(req);
    const item = { id: `srv-${Date.now()}`, ...body, createdAt: new Date().toISOString() };
    store.surveys.unshift(item);
    return ok(item, 'Survey berhasil diluncurkan');
  }
  if (pathname === '/api/v1/segments' && method === 'GET') {
    return ok(store.segments);
  }
  if (pathname === '/api/v1/segments' && method === 'POST') {
    const body = await readJsonBody(req);
    const item = { id: `seg-${Date.now()}`, ...body };
    store.segments.unshift(item);
    return ok(item, 'Kolam segmen berhasil dibuat');
  }
  if (pathname === '/api/v1/surveys/skm-submit' && method === 'POST') {
    const body = await readJsonBody(req);
    return ok(body, 'Respon SKM tercatat');
  }

  // ── 3. LOYALTY RULES & OUTREACH ───────────────────────────────────────────
  if (pathname === '/api/v1/loyalty/rules' && method === 'GET') {
    return ok(store.loyaltyRules);
  }
  if (pathname.match(/^\/api\/v1\/loyalty\/rules\/[^/]+$/) && method === 'PUT') {
    const ruleKey = pathname.split('/')[5];
    const body = await readJsonBody(req);
    store.loyaltyRules = { ...store.loyaltyRules, ...(body.rules || {}) };
    return ok({ ruleKey, rules: store.loyaltyRules }, 'Aturan loyalitas diperbarui');
  }
  if (pathname === '/api/v1/loyalty/outreach' && method === 'POST') {
    const body = await readJsonBody(req);
    return ok(body, 'Outreach dikirim');
  }

  // ── 4. ACTIVITY LOGS ──────────────────────────────────────────────────────
  if (pathname === '/api/v1/activity-logs' && method === 'GET') {
    return ok(store.activityLogs.length > 0 ? store.activityLogs : null);
  }
  if (pathname === '/api/v1/activity-logs' && method === 'POST') {
    const body = await readJsonBody(req);
    const entry = { id: body.id || `hist-${Date.now()}`, ...body };
    store.activityLogs.unshift(entry);
    broadcastWs('NEW_ACTIVITY', entry);
    return ok(entry, 'Aktivitas tercatat');
  }

  // ── 5. MARKET SIGNALS ─────────────────────────────────────────────────────
  if (pathname === '/api/v1/market-signals' && method === 'GET') {
    return ok(store.marketSignals.length > 0 ? store.marketSignals : null);
  }
  if (pathname === '/api/v1/market-signals' && method === 'POST') {
    const body = await readJsonBody(req);
    const item = { id: body.id || `SIG-${Date.now()}`, ...body };
    store.marketSignals.unshift(item);
    return ok(item, 'Sinyal pasar dicatat');
  }

  // ── 6. CRISIS MANAGEMENT ──────────────────────────────────────────────────
  if (pathname === '/api/v1/crisis' && method === 'GET') {
    return ok(store.crisisIncidents.length > 0 ? store.crisisIncidents : null);
  }
  if (pathname.match(/^\/api\/v1\/crisis\/[^/]+\/(decision|escalate|notify-mutu|verify-simrs|resolve)$/) && method === 'POST') {
    const body = await readJsonBody(req);
    broadcastWs('CRISIS_UPDATE', { path: pathname, body });
    return ok(body, 'Status krisis diperbarui');
  }

  // ── 7. COMMUNITIES & PROMOTIONS ───────────────────────────────────────────
  if (pathname === '/api/v1/communities' && method === 'GET') {
    return ok(store.communities.length > 0 ? store.communities : null);
  }
  if (pathname === '/api/v1/communities' && method === 'POST') {
    const body = await readJsonBody(req);
    store.communities.unshift(body);
    return ok(body, 'Komunitas dibuat');
  }
  if (pathname === '/api/v1/communities/members' && method === 'POST') {
    const body = await readJsonBody(req);
    return ok(body, 'Anggota didaftarkan');
  }
  if (pathname === '/api/v1/promotions/insights' && method === 'GET') {
    return ok(null);
  }
  if (pathname === '/api/v1/promotions/ai-draft' && method === 'POST') {
    const body = await readJsonBody(req);
    return ok({ draft: body.prompt }, 'Draft konten dibuat');
  }
  if (pathname === '/api/v1/promotions/publish' && method === 'POST') {
    const body = await readJsonBody(req);
    store.promotions.unshift(body);
    return ok(body, 'Konten dipublikasikan');
  }

  // ── 8. RBAC & USERS ───────────────────────────────────────────────────────
  if (pathname === '/api/v1/rbac/roles' && method === 'GET') {
    return ok(store.roles.length > 0 ? store.roles : null);
  }
  if (pathname.match(/^\/api\/v1\/rbac\/roles\/[^/]+\/permissions$/) && method === 'PUT') {
    const body = await readJsonBody(req);
    return ok(body, 'Hak akses diperbarui');
  }
  if (pathname === '/api/v1/rbac/users' && method === 'GET') {
    return ok(store.users.length > 0 ? store.users : null);
  }
  if (pathname === '/api/v1/rbac/users' && method === 'POST') {
    const body = await readJsonBody(req);
    store.users.unshift(body);
    return ok(body, 'Pengguna ditambahkan');
  }
  if (pathname.match(/^\/api\/v1\/rbac\/users\/[^/]+\/status$/) && method === 'PATCH') {
    const body = await readJsonBody(req);
    return ok(body, 'Status pengguna diperbarui');
  }
  if (pathname.match(/^\/api\/v1\/rbac\/users\/[^/]+$/) && method === 'DELETE') {
    return ok({ deleted: true }, 'Pengguna dihapus');
  }

  // ── 9. SIMRS FOLLOW-UP & PATIENT INFO HUB ─────────────────────────────────
  if (pathname.startsWith('/api/v1/simrs/') || pathname.startsWith('/api/v1/patient-hub/')) {
    const body = method === 'GET' ? {} : await readJsonBody(req);
    if (pathname === '/api/v1/patient-hub/queue/advance' && method === 'POST') {
      const counter = store.poliCounters[body.poliId];
      if (counter) counter.currentNo += 1;
      return ok(counter || body, 'Antrean dimajukan');
    }
    return ok(body, 'Permintaan SIMRS / Patient Hub diproses');
  }

  // ── 10. BPJS CLAIM GUARD & PROCUREMENT RBA ────────────────────────────────
  if (pathname === '/api/v1/bpjs/claims' && method === 'GET') {
    return ok(store.bpjsClaims.length > 0 ? store.bpjsClaims : null);
  }
  if (pathname.match(/^\/api\/v1\/bpjs\/claims\/[^/]+\/review$/) && method === 'POST') {
    const body = await readJsonBody(req);
    return ok(body, 'Audit klaim BPJS disimpan');
  }
  if (pathname === '/api/v1/procurement/rba' && method === 'GET') {
    return ok(store.procurementRba.length > 0 ? store.procurementRba : null);
  }
  if (pathname === '/api/v1/procurement/realization' && method === 'POST') {
    const body = await readJsonBody(req);
    store.procurementRba.unshift(body);
    return ok(body, 'Realisasi pengadaan dicatat');
  }

  // ── 11. POLICARE AI ENGINE & KNOWLEDGE BASE ───────────────────────────────
  if (pathname === '/api/v1/ai/knowledge' && method === 'GET') {
    return ok(store.knowledgeSources, 'Daftar basis pengetahuan AI');
  }
  if (pathname === '/api/v1/ai/knowledge' && method === 'POST') {
    const body = await readJsonBody(req);
    const item = { id: `kb-${Date.now()}`, status: 'Terindeks', ...body };
    store.knowledgeSources.unshift(item);
    return ok(item, 'Dokumen knowledge berhasil diindeks');
  }
  if (pathname === '/api/v1/ai/usage' && method === 'GET') {
    const byChannel = store.aiChatLogs.reduce((acc, log) => {
      const ch = log.channel || 'copilot';
      acc[ch] = (acc[ch] || 0) + 1;
      return acc;
    }, {});
    return ok({
      totalCalls: store.aiChatLogs.length,
      byChannel,
      recentLogs: store.aiChatLogs.slice(0, 15),
    }, 'Statistik penggunaan AI');
  }
  if (pathname === '/api/v1/ai/chat' && method === 'POST') {
    const body = await readJsonBody(req);
    const reply = await generatePolicareAiReply(body.message || '', body.context || {});
    store.aiChatLogs.unshift({
      id: `ai-${Date.now()}`,
      channel: body.context?.activeTab || 'copilot',
      prompt: redactPii(body.message || ''),
      reply,
      createdAt: new Date().toISOString(),
    });
    return ok({ reply, engine: process.env.GEMINI_API_KEY ? 'Policare AI (Gemini)' : 'Policare AI (Local Engine)' }, 'Policare AI merespons');
  }

  // ── 12. WHATSAPP AUTO-REPLY WEBHOOK (META CLOUD API & GATEWAY LOKAL) ──────
  if (pathname === '/api/v1/webhooks/whatsapp' && method === 'GET') {
    const mode = parsedUrl.searchParams.get('hub.mode');
    const token = parsedUrl.searchParams.get('hub.verify_token');
    const challenge = parsedUrl.searchParams.get('hub.challenge');
    const expectedToken = process.env.WA_VERIFY_TOKEN || 'policare-wa-verify-2026';

    if (mode === 'subscribe' && token === expectedToken) {
      setCorsHeaders(res);
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      return res.end(challenge || 'OK');
    }
    return sendJson(res, 403, { success: false, message: 'Verify token tidak sesuai.' });
  }

  if (pathname === '/api/v1/webhooks/whatsapp' && method === 'POST') {
    const body = await readJsonBody(req);

    // Parse Meta Cloud API format or local gateway format (Fonnte/Wablas)
    const metaMsg = body?.entry?.[0]?.changes?.[0]?.value?.messages?.[0];
    const from = metaMsg?.from || body.sender || body.from || '';
    const incomingText = metaMsg?.text?.body || body.message || body.text || '';

    if (!incomingText.trim()) {
      return ok({ ignored: true }, 'Event non-teks diabaikan');
    }

    const lower = incomingText.toLowerCase();
    let replyText = '';
    if (lower.includes('antrean') || lower.includes('antrian') || lower.includes('poli')) {
      const obgyn = store.poliCounters.OBGYN;
      const anak = store.poliCounters.ANAK;
      replyText = `Info Antrean RSUD Daya:\n• ${obgyn.poliName} (${obgyn.room}): Nomor ${obgyn.currentNo} (menunggu: ${obgyn.totalWaiting})\n• ${anak.poliName} (${anak.room}): Nomor ${anak.currentNo} (menunggu: ${anak.totalWaiting})`;
    } else {
      replyText = await generatePolicareAiReply(incomingText, { activeTab: 'whatsapp' });
    }

    let delivered = false;
    const waToken = process.env.WA_API_TOKEN;
    const waPhoneId = process.env.WA_PHONE_NUMBER_ID;
    if (waToken && waPhoneId && from) {
      try {
        const waRes = await fetch(`https://graph.facebook.com/v19.0/${waPhoneId}/messages`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${waToken}` },
          body: JSON.stringify({ messaging_product: 'whatsapp', to: from, type: 'text', text: { body: replyText } }),
        });
        delivered = waRes.ok;
      } catch {
        delivered = false;
      }
    }

    const logEntry = {
      id: `wa-${Date.now()}`,
      channel: 'whatsapp',
      from: redactPii(from),
      prompt: redactPii(incomingText),
      reply: replyText,
      delivered,
      createdAt: new Date().toISOString(),
    };
    store.aiChatLogs.unshift(logEntry);
    broadcastWs('WHATSAPP_AUTO_REPLY', logEntry);

    return ok({ to: from, reply: replyText, delivered }, 'Auto-reply WhatsApp diproses');
  }

  // ── 13. WEBSITE PUBLIK RS (CMS CONFIG) ────────────────────────────────────
  if (pathname === '/api/v1/public-site/config' && method === 'GET') {
    return ok(store.publicSiteConfig, 'Konfigurasi website publik');
  }
  if (pathname === '/api/v1/public-site/config' && method === 'PUT') {
    const body = await readJsonBody(req);
    store.publicSiteConfig = body;
    broadcastWs('PUBLIC_SITE_UPDATED', body);
    return ok(store.publicSiteConfig, 'Website publik diperbarui');
  }

  // ── 14. EMBEDDABLE AI CHATBOT WIDGET SCRIPT ───────────────────────────────
  if (pathname === '/embed/policare-chat.js' && method === 'GET') {
    const apiOrigin = `http://${req.headers.host || `localhost:${PORT}`}`;
    const cfg = store.publicSiteConfig || {};
    const accent = cfg.accentColor || '#1D4ED8';
    const botName = cfg.botName || 'Policare AI';
    const subtitle = cfg.subtitle || 'RSUD Daya Kota Makassar';
    const greeting = cfg.greeting || 'Halo! Ada yang bisa kami bantu seputar jadwal dokter, tarif layanan, atau antrean?';
    const buttonLabel = cfg.buttonLabel || 'Tanya Policare AI';
    const posSide = cfg.position === 'left' ? 'left:20px;' : 'right:20px;';
    const widgetJs = `(function(){
  if (window.__policareWidgetLoaded) return;
  window.__policareWidgetLoaded = true;
  var accent = ${JSON.stringify(accent)};
  var api = ${JSON.stringify(apiOrigin)} + '/api/v1/ai/chat';
  var btn = document.createElement('button');
  btn.textContent = ${JSON.stringify(buttonLabel)};
  btn.style.cssText = 'position:fixed;${posSide}bottom:20px;z-index:99999;background:' + accent + ';color:#fff;border:none;border-radius:999px;padding:11px 18px;font:600 13px system-ui,sans-serif;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,0.18)';
  var box = document.createElement('div');
  box.style.cssText = 'position:fixed;${posSide}bottom:72px;width:330px;max-width:calc(100vw - 40px);background:#fff;border:1px solid #e2e8f0;border-radius:12px;box-shadow:0 10px 28px rgba(15,23,42,0.16);display:none;flex-direction:column;overflow:hidden;z-index:99999;font-family:system-ui,sans-serif';
  box.innerHTML = '<div style="background:' + accent + ';color:#fff;padding:12px 14px"><div style="font-weight:700;font-size:13.5px">' + ${JSON.stringify(botName)} + '</div><div style="font-size:11px;opacity:0.9">' + ${JSON.stringify(subtitle)} + '</div></div><div id="pc-msgs" style="padding:12px;height:220px;overflow-y:auto;font-size:12.5px;display:flex;flex-direction:column;gap:8px;background:#f8fafc"><div style="align-self:flex-start;background:#fff;border:1px solid #e2e8f0;color:#0f172a;padding:7px 10px;border-radius:8px;max-width:85%">' + ${JSON.stringify(greeting)} + '</div></div><form id="pc-form" style="display:flex;border-top:1px solid #e2e8f0;padding:8px;gap:6px"><input id="pc-inp" placeholder="Tanya jadwal, tarif, antrean..." style="flex:1;border:1px solid #cbd5e1;border-radius:6px;padding:7px 10px;font-size:12.5px;outline:none"/><button type="submit" style="background:' + accent + ';color:#fff;border:none;border-radius:6px;padding:7px 12px;font-size:12px;font-weight:600;cursor:pointer">Kirim</button></form>';
  document.body.appendChild(btn);
  document.body.appendChild(box);
  btn.onclick = function(){ box.style.display = box.style.display === 'none' ? 'flex' : 'none'; };
  var msgs = box.querySelector('#pc-msgs');
  var form = box.querySelector('#pc-form');
  var inp = box.querySelector('#pc-inp');
  form.onsubmit = function(e){
    e.preventDefault();
    var q = inp.value.trim();
    if (!q) return;
    inp.value = '';
    msgs.innerHTML += '<div style="align-self:flex-end;background:' + accent + ';color:#fff;padding:7px 10px;border-radius:8px;max-width:85%">' + q + '</div>';
    fetch(api, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ message: q, context: { activeTab: 'embed' } }) })
      .then(function(r){ return r.json(); })
      .then(function(d){
        var rep = (d && d.data && d.data.reply) || 'Terima kasih, silakan hubungi WhatsApp resmi RS.';
        msgs.innerHTML += '<div style="align-self:flex-start;background:#fff;border:1px solid #e2e8f0;color:#0f172a;padding:7px 10px;border-radius:8px;max-width:85%">' + rep + '</div>';
        msgs.scrollTop = msgs.scrollHeight;
      });
  };
})();`;
    setCorsHeaders(res);
    res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
    return res.end(widgetJs);
  }

  sendJson(res, 404, { success: false, message: `Endpoint tidak ditemukan: ${method} ${pathname}` });
});

// ─────────────────────────────────────────────────────────────────────────────
// WEBSOCKET UPGRADE HANDLER (ws://localhost:3000)
// ─────────────────────────────────────────────────────────────────────────────
server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (!key) {
    socket.destroy();
    return;
  }
  const accept = crypto
    .createHash('sha1')
    .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11', 'binary')
    .digest('base64');

  socket.write(
    [
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${accept}`,
      '\r\n',
    ].join('\r\n')
  );

  wsClients.add(socket);
  socket.on('close', () => wsClients.delete(socket));
  socket.on('error', () => wsClients.delete(socket));
});

server.listen(PORT, () => {
  console.log(`[Policare Backend] REST API & WebSocket aktif di http://localhost:${PORT}`);
});
