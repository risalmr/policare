/**
 * =============================================================================
 * RADAR MAPPER — penerjemah data backend <-> tampilan RadarScreen
 *
 * Backend menyimpan KODE (CRITICAL, OPEN, HIGH ...) dan ID (UUID).
 * Layar memakai LABEL Bahasa Indonesia (Kritis, Open, Tinggi ...) dan nama.
 * Semua penerjemahan ada di file ini supaya RadarScreen tetap sederhana.
 * =============================================================================
 */

/** Zona waktu tampilan: WITA (Makassar). */
const TZ = 'Asia/Makassar';

// ── Kamus kode <-> label ─────────────────────────────────────────────────────
// Sama dengan label di backend (src/feedback/enums.ts), agar kartu, analisis, dan impor memakai istilah yang sama.
export const SENTIMENT_UI = { CRITICAL: 'Kritis', NEGATIVE: 'Negatif', NEUTRAL: 'Netral', POSITIVE: 'Positif' };
export const SENTIMENT_API = { Kritis: 'CRITICAL', Negatif: 'NEGATIVE', Netral: 'NEUTRAL', Positif: 'POSITIVE' };
/** Data impor boleh tanpa sentimen; jangan ditampilkan seolah sudah dinilai. */
export const SENTIMENT_UNRATED = 'Belum dinilai';
/** Warna tiap sentimen: kelas badge dan garis kiri kartu. */
export const SENTIMENT_STYLE = {
  Kritis: { badge: 'r', line: 'var(--red)' },
  Negatif: { badge: 'a', line: 'var(--amber)' },
  Netral: { badge: 'b', line: 'var(--blue)' },
  Positif: { badge: 'g', line: 'var(--green)' },
  [SENTIMENT_UNRATED]: { badge: 'n', line: 'var(--line2)' },
};

// Layar punya 3 urgensi: Tinggi / Sedang / Inovasi. "Inovasi" disimpan sebagai LOW.
export const URGENCY_UI = { CRITICAL: 'Tinggi', HIGH: 'Tinggi', MEDIUM: 'Sedang', LOW: 'Inovasi' };
export const URGENCY_API = { Tinggi: 'HIGH', Sedang: 'MEDIUM', Inovasi: 'LOW' };

export const STATUS_UI = {
  OPEN: 'Open', IN_PROGRESS: 'Dalam Proses', RESOLVED: 'Selesai', ESCALATED: 'Eskalasi', CLOSED: 'Ditutup',
};

export const DELIVERY_UI = {
  QUEUED: 'Menunggu pengiriman', SENDING: 'Sedang dikirim', SENT: 'Diserahkan ke WhatsApp', DELIVERED: 'Sampai di pasien', FAILED: 'Gagal terkirim',
};

/**
 * Tab kanal di Suara Pasien. `soon` = belum tersambung: tab tampil tetapi tidak bisa dibuka.
 * Hapus `soon` setelah sinkronisasinya jadi (Google: T04).
 */
export const CHANNEL_TABS = [
  { id: 'Semua', label: 'Semua' },
  { id: 'PHONE', label: 'Telepon CS', icon: 'call' },
  { id: 'FACE_TO_FACE', label: 'Tatap Muka', icon: 'person' },
  { id: 'SUGGESTION_BOX', label: 'Kotak Saran', icon: 'mail' },
  { id: 'WHATSAPP', label: 'WhatsApp', icon: 'chat' },
  { id: 'MOBILE_APP', label: 'Aplikasi', soon: 'Aplikasi pasien belum tersambung ke Policare' },
  { id: 'GOOGLE_REVIEWS', label: 'Google', soon: 'Google Business Profile belum tersambung ke Policare' },
];

/** Kanal yang bisa dibalas dari Policare (sama dengan REPLY_CHANNELS di backend). Google menyusul. */
export const REPLY_CHANNELS = ['WHATSAPP'];

/** Penjelasan untuk kanal yang tidak bisa dibalas dari sini. */
export const NO_REPLY_REASON = {
  PHONE: 'Keluhan ini masuk lewat telepon. Hubungi pelapor lewat telepon, lalu catat hasilnya di bawah.',
  FACE_TO_FACE: 'Keluhan ini disampaikan langsung. Tanggapi secara langsung atau lewat telepon, lalu catat hasilnya di bawah.',
  SUGGESTION_BOX: 'Keluhan ini dari kotak saran, jadi tidak ada percakapan yang bisa dibalas. Catat tindak lanjutnya di bawah.',
  GOOGLE_REVIEWS: 'Google belum tersambung. Balas ulasan lewat Google Business Profile, lalu catat hasilnya di bawah.',
};
export const NO_REPLY_DEFAULT = 'Kanal ini tidak bisa dibalas dari Policare. Catat tindak lanjutnya di bawah.';

/** Pilihan "Saluran Penerimaan" di formulir -> kode ChannelType backend. */
export function channelCodeFromForm(label = '') {
  if (label.startsWith('Telepon')) return 'PHONE';
  if (label.startsWith('Tatap Muka')) return 'FACE_TO_FACE';
  if (label.startsWith('Kotak Saran')) return 'SUGGESTION_BOX';
  if (label.startsWith('WhatsApp')) return 'WHATSAPP';
  return 'PHONE';
}

// ── Nama master data yang dipakai layar ──────────────────────────────────────
export const CRISIS_DEPT_NAME = 'Crisis Management';
export const QUALITY_COMMITTEE_DEPT_NAME = 'Komite Mutu (KMKP)';

/** Kategori yang muncul di formulir (nama harus ada di tabel Category; lihat src/seed.ts di backend). */
export const PATIENT_CATEGORY_NAMES = [
  'Pelayanan Medis', 'Waktu Tunggu & Antrean', 'Pelayanan Rawat Inap', 'Fasilitas & Layanan',
  'Jadwal Dokter', 'Administrasi & Biaya',
];
export const STAFF_CATEGORY_NAMES = [
  'Ketersediaan Obat & Alkes', 'Sistem SIMRS & IT', 'Fasilitas & Alur Kerja', 'Komunikasi Antar-Unit',
  'Inovasi Pelayanan', 'Beban Kerja & Shift',
];

/** Cari id berdasarkan nama. Mengembalikan '' bila tidak ada. */
export const findIdByName = (list, name) => list.find((x) => x.name === name)?.id ?? '';

// ── Waktu ────────────────────────────────────────────────────────────────────
const dayKey = (d) => d.toLocaleDateString('en-CA', { timeZone: TZ });

/** "Hari ini, 08:30 WITA" / "Kemarin, ..." / "3 hari lalu" / "6 Des 2026" */
export function formatTime(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  const hhmm = d
    .toLocaleTimeString('id-ID', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false })
    .replace('.', ':');
  const days = Math.round((Date.parse(dayKey(new Date())) - Date.parse(dayKey(d))) / 86400000);
  if (days <= 0) return `Hari ini, ${hhmm} WITA`;
  if (days === 1) return `Kemarin, ${hhmm} WITA`;
  if (days < 7) return `${days} hari lalu`;
  return d.toLocaleDateString('id-ID', { timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric' });
}

// ── Backend -> kartu di layar ────────────────────────────────────────────────
const nameOf = (list, id) => list.find((x) => x.id === id)?.name ?? '-';

/**
 * Draf balasan bawaan (TEMPLATE, bukan AI; draf AI direncanakan di Fase 3).
 * Sengaja tanpa nama: untuk ADMIN nama utuh akan bocor di layar yang sedang tersamar,
 * dan untuk peran lain pasien akan menerima nama berbintang ("Yth. R****").
 */
const buildReplyDraft = (category, department) =>
  `Yth. Bapak/Ibu, terima kasih atas masukan yang disampaikan kepada tim Humas RSUD Daya mengenai ${category}. Kami sedang menindaklanjutinya ke bagian ${department}.`;

/** Satu baris Feedback domain VOC -> objek untuk daftar & detail Suara Pasien. */
export function toPatientCard(row, master) {
  const category = nameOf(master.categories, row.categoryId);
  const department = nameOf(master.departments, row.departmentId);
  const name = row.reporterName || 'Pasien';
  return {
    id: row.id,
    name,
    mrn: row.mrn || '',
    phone: row.reporterPhone || '',
    channel: row.channelLabel || '-',
    channelCode: row.channelType,
    recorder: row.recorder ? `Dicatat oleh ${row.recorder}` : '',
    sentiment: SENTIMENT_UI[row.sentiment] ?? SENTIMENT_UNRATED,
    stars: row.rating ?? null,
    time: formatTime(row.createdAt),
    category,
    department,
    status: STATUS_UI[row.status] ?? row.status,
    statusCode: row.status,
    body: row.content,
    aiReplyDraft: buildReplyDraft(category, department),
    resolutionNote: row.resolutionNote || '',
    replies: [],
  };
}

/** Satu baris Feedback domain VOE -> objek untuk daftar & detail Suara Staf. */
export function toStaffCard(row, master) {
  return {
    id: row.id,
    name: row.isAnonymous ? 'Anonim (Tenaga Medis / Karyawan)' : row.staffName || 'Staf Medis RSUD Daya',
    role: row.staffRole || '-',
    unit: nameOf(master.departments, row.departmentId),
    shift: row.shift || '',
    category: nameOf(master.categories, row.categoryId),
    urgency: URGENCY_UI[row.urgency] ?? 'Sedang',
    title: row.title || '',
    body: row.content,
    time: formatTime(row.createdAt),
    status: STATUS_UI[row.status] ?? row.status,
    statusCode: row.status,
    upvotes: row.upvotesCount ?? 0,
    hasUpvoted: !!row.upvotedByMe,
    // Catatan penyelesaian dari manajemen. Belum ada layar untuk mengisinya (lihat panduan).
    managementResponse: row.resolutionNote || '',
  };
}