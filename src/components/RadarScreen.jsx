import { useState, useEffect, useRef } from 'react';
import { PiiMasker, SecuritySession } from '../utils/security';
import ImportModal from './ImportModal';
import { CorrelationBulkBar, CorrelationReportModal, StrengthBadge, openCorrelationReport, toReportTheme } from './CorrelationReport';
import { SourceTasks, TaskFormModal, TaskPanel } from './TaskPanel';
import WhatsappInbox from './WhatsappInbox';
import { radarApi, newIdempotencyKey, isUncertainFailure } from '../services/radarApi';
import {
  SENTIMENT_API, SENTIMENT_STYLE, URGENCY_API, DELIVERY_UI, CRISIS_DEPT_NAME, QUALITY_COMMITTEE_DEPT_NAME,
  PATIENT_CATEGORY_NAMES, STAFF_CATEGORY_NAMES, channelCodeFromForm, findIdByName, formatTime,
  toPatientCard, toStaffCard, CHANNEL_TABS, REPLY_CHANNELS, NO_REPLY_REASON, NO_REPLY_DEFAULT,
} from '../services/radarMapper';

/* ─────────────────────────────────────────────────────────────────────────────
 *  RadarScreen.jsx — Voice & Feedback Intelligence Hub (Pilar 1)
 *
 *  Arsitektur Pemisahan Suara:
 *  1. Suara Pasien (Voice of Customer / VOC):
 *     - Kanal: WhatsApp CS, Telepon, Tatap Muka, Kotak Saran. (Aplikasi dan Google menyusul.)
 *     - Mengukur sentimen pasien, skor SKM Permenpan-RB & NPS resmi rumah sakit.
 *  2. Suara Tim Medis & Staf Internal (Voice of Employee / VOE):
 *     - Kanal: Masukan Dokter DPJP, Bidan VK, Perawat, Farmasi, Admisi, Analis Lab.
 *     - Fitur: Upvoting sejawat, urgensi klinis, kendala SIMRS/alkes, tindak lanjut manajemen.
 *  3. Matriks Korelasi Layanan 360° (Cross-Voice 360° Correlation Matrix):
 *     - Mempertemukan sinyal keluhan pasien dengan kendala internal staf secara berdampingan
 *       tanpa mencampuradukkan data dasar dan skor kepuasan pasien.
 * ─────────────────────────────────────────────────────────────────────────────*/

// ── PANEL KORELASI 360°: semua isi datang dari GET /feedbacks/360-matrix (dihitung dari keluhan & masukan nyata) ──
// Waktu lengkap dari server (UTC) ditampilkan menurut WITA.
const fmtStamp = (iso) => new Date(iso).toLocaleString('id-ID', { timeZone: 'Asia/Makassar', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
const STRENGTH_STYLE = {
  STRONG: { border: '#ef4444', badge: 'r' },
  MEDIUM: { border: '#f59e0b', badge: 'o' },
  WEAK: { border: '#94a3b8', badge: 'n' },
};
const REVIEW_LABEL = { PENDING: 'Belum ditinjau', CONFIRMED: 'Terkonfirmasi', DISMISSED: 'Diabaikan' };
const MATRIX_RANGES = [30, 90, 180];

function EvidenceList({ title, color, bg, border, rows, kind, onOpen }) {
  return (
    <div style={{ background: bg, border: `1px solid ${border}`, borderRadius: '10px', padding: '12px' }}>
      <div style={{ fontSize: '12px', fontWeight: 700, color, marginBottom: '6px' }}>{title}</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        {rows.map((e) => (
          <div key={e.id} style={{ fontSize: '12px', color: 'var(--t1)', background: 'rgba(255,255,255,.7)', borderRadius: '8px', padding: '7px 9px' }}>
            <div style={{ lineHeight: 1.45 }}>"{e.excerpt}"</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', fontSize: '10.5px', color: 'var(--t3)', marginTop: '3px' }}>
              <span>{fmtStamp(e.createdAt)}</span>
              {e.sentiment && <span>{e.sentiment}</span>}
              {e.channel && <span>{e.channel}</span>}
              {e.urgency && <span>Urgensi {e.urgency}</span>}
              {kind === 'staff' && <span>👍 {e.upvotes}</span>}
              <span>Status: {e.status}</span>
              <button className="btn ghost xs" style={{ marginLeft: 'auto' }} onClick={() => onOpen(kind, e.id)}>Buka catatan</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function CorrelationCard({ item, canReview, busy, onReview, onOpen, renderTasks, selected, onToggle, dispatched, onReport, onOpenHistory }) {
  const [showWhy, setShowWhy] = useState(false);
  const [note, setNote] = useState(item.review.note || '');
  const st = STRENGTH_STYLE[item.strength];
  const b = item.breakdown;
  const rv = item.review.status;
  const theme = toReportTheme(item);
  const canReport = canReview && rv !== 'DISMISSED'; // yang ditandai "bukan terkait" tidak dilaporkan
  return (
    <div className="card" style={{ borderLeft: `5px solid ${st.border}`, opacity: rv === 'DISMISSED' ? 0.65 : 1, overflow: 'visible', boxShadow: selected ? '0 0 0 1.5px var(--blue)' : undefined }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '12px', borderBottom: '1px solid var(--line)', paddingBottom: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          {canReport && (
            <input type="checkbox" checked={!!dispatched || selected} disabled={!!dispatched} onChange={() => onToggle(item.key)}
              aria-label={`Pilih tema ${theme.title}, ${item.department}`}
              title={dispatched ? 'Laporan tema ini sudah disiapkan' : 'Pilih tema ini untuk dilaporkan sekaligus (Bulk)'}
              style={{ width: '15px', height: '15px', cursor: dispatched ? 'not-allowed' : 'pointer', opacity: dispatched ? 0.55 : 1 }} />
          )}
          <span className={`bdg ${st.badge}`} style={{ fontWeight: 700 }}>{item.vocCategory === item.voeCategory ? item.vocCategory.toUpperCase() : `${item.vocCategory.toUpperCase()} ↔ ${item.voeCategory.toUpperCase()}`}</span>
          <span style={{ fontSize: '12px', color: 'var(--t3)' }}>Unit: {item.department}</span>
        </div>
        <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
          <span className={`bdg ${rv === 'CONFIRMED' ? 'g' : 'n'}`}>{REVIEW_LABEL[rv]}</span>
          <StrengthBadge theme={theme} badgeClass={st.badge} />
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px' }}>
        <EvidenceList kind="patient" onOpen={onOpen} rows={item.voc.evidence} bg="#fef2f2" border="#fecaca" color="#991b1b"
          title={`Sisi Pasien (VOC): ${item.voc.count} keluhan, ${item.voc.open} masih terbuka`} />
        <EvidenceList kind="staff" onOpen={onOpen} rows={item.voe.evidence} bg="#f0fdf4" border="#bbf7d0" color="#166534"
          title={`Sisi Staf (VOE): ${item.voe.count} masukan, ${item.voe.upvotes} dukungan sejawat`} />
      </div>
      <div style={{ fontSize: '11px', color: 'var(--t3)', marginTop: '6px' }}>
        Menampilkan sampai 5 catatan terparah per sisi dari {item.voc.count} keluhan dan {item.voe.count} masukan.
      </div>

      <div style={{ marginTop: '10px', background: 'var(--srf2)', padding: '10px 12px', borderRadius: '8px', fontSize: '12px', color: 'var(--t2)', lineHeight: 1.5 }}>
        <strong>Ringkasan bukti:</strong> {item.evidenceSummary}
        <div style={{ marginTop: '6px' }}>
          <button className="btn ghost xs" onClick={() => setShowWhy((v) => !v)}>{showWhy ? 'Sembunyikan' : 'Lihat'} rincian skor</button>
        </div>
        {showWhy && (
          <table style={{ marginTop: '6px', fontSize: '11.5px', borderCollapse: 'collapse' }}>
            <tbody>
              <tr><td style={{ paddingRight: '16px' }}>Kesamaan kategori (maks. 40)</td><td><strong>{b.category}</strong> (keterkaitan {Math.round(b.categoryAffinity * 100)}%)</td></tr>
              <tr><td>Kesamaan unit (maks. 30)</td><td><strong>{b.department}</strong> (unit yang sama)</td></tr>
              <tr><td>Kedekatan waktu (maks. 15)</td><td><strong>{b.time}</strong> (selisih {b.gapDays} hari)</td></tr>
              <tr><td>Frekuensi pola (maks. 15)</td><td><strong>{b.frequency}</strong></td></tr>
              <tr><td><strong>Total</strong></td><td><strong>{item.score}</strong></td></tr>
            </tbody>
          </table>
        )}
      </div>

      <div style={{ marginTop: '10px', display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
        {canReview ? (
          <>
            <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} placeholder="Catatan peninjau (opsional)"
              style={{ flex: 1, minWidth: '200px', padding: '7px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12.5px' }} />
            <button className="btn pri sm" disabled={busy} style={{ background: '#4f30db' }} onClick={() => onReview(item, 'CONFIRMED', note)}>
              {rv === 'CONFIRMED' ? 'Perbarui catatan' : 'Konfirmasi keterkaitan'}
            </button>
            {rv !== 'DISMISSED' && <button className="btn ghost sm" disabled={busy} onClick={() => onReview(item, 'DISMISSED', note)}>Bukan terkait</button>}
            {rv !== 'PENDING' && <button className="btn ghost sm" disabled={busy} onClick={() => onReview(item, 'PENDING', '')}>Batalkan keputusan</button>}
          </>
        ) : (
          <span className="bdg n" style={{ fontSize: '11px' }}>👁️ Mode Pantau{item.review.note ? ` · Catatan: ${item.review.note}` : ''}</span>
        )}
      </div>

      {/* Laporan ke Komite Mutu / Pimpinan: cetak, PDF, atau WhatsApp */}
      {rv !== 'DISMISSED' && (
        <div style={{ marginTop: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--srf2)', padding: '8px 12px', borderRadius: '8px', gap: '10px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: '1 1 280px' }}>
            <span style={{ fontSize: '11.5px', color: 'var(--t2)' }}>💡 <strong>Rekomendasi Solusi Terpadu:</strong> {theme.recommendation}{!item.review.note && canReport ? ' Isi lewat "Catatan peninjau" di kartu ini.' : ''}</span>
            {dispatched && (
              <span style={{ fontSize: '11px', color: '#059669', fontWeight: 700 }}>✓ Laporan untuk {dispatched.recipient} disiapkan lewat {dispatched.channel} ({dispatched.time})</span>
            )}
          </div>
          {canReport && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              {dispatched && onOpenHistory && (
                <button type="button" className="btn ghost sm" onClick={() => onOpenHistory('correlation')} style={{ color: '#1D4ED8', borderColor: '#c7d2fe', fontWeight: 600 }}>
                  <span className="ic s">history</span> Lihat di Riwayat →
                </button>
              )}
              <button type="button" className={`btn sm ${dispatched ? 'ghost' : 'pri'}`} onClick={() => onReport([item])} style={dispatched ? undefined : { background: '#1D4ED8' }}>
                <span className="ic s">forward_to_inbox</span> {dispatched ? 'Siapkan lagi' : 'Tindak Lanjuti Akar Masalah'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Tugas hanya untuk korelasi yang sudah dikonfirmasi peninjau */}
      {rv === 'CONFIRMED' && renderTasks(item)}
    </div>
  );
}

function MatrixPanel({ data, state, error, days, onDays, canReview, busyKey, onReview, onOpen, showDismissed, onShowDismissed, renderTasks, dispatched, onReport, onOpenHistory }) {
  const [picked, setPicked] = useState([]);
  if (!data) {
    return (
      <div className="card" style={{ padding: '18px', fontSize: '13px', color: state === 'error' ? '#b91c1c' : 'var(--t2)' }}>
        {state === 'error' ? `Korelasi 360° tidak dapat dimuat: ${error}` : 'Menghitung korelasi dari database…'}
      </div>
    );
  }
  const { summary, items, method } = data;
  // Tema yang bisa dilaporkan: bukan yang diabaikan dan belum disiapkan laporannya. Pilihan lama yang sudah
  // tidak ada di daftar (mis. rentang hari diganti) otomatis tidak ikut.
  const pendingIds = items.filter((i) => i.review.status !== 'DISMISSED' && !dispatched[i.key]).map((i) => i.key);
  const selectedIds = picked.filter((id) => pendingIds.includes(id));
  const toggle = (id) => setPicked(selectedIds.includes(id) ? selectedIds.filter((x) => x !== id) : [...selectedIds, id]);
  const toggleAll = () => setPicked(selectedIds.length === pendingIds.length ? [] : pendingIds);
  const openBulk = () => {
    const ids = selectedIds.length ? selectedIds : pendingIds;
    onReport(items.filter((i) => ids.includes(i.key)));
  };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div className="card" style={{ background: 'linear-gradient(135deg, #1e1b4b 0%, #0f172a 100%)', color: '#fff', padding: '18px 22px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span className="ic" style={{ color: '#a855f7', fontSize: '28px' }}>hub</span>
          <div>
            <h3 style={{ margin: 0, fontSize: '15.5px', fontWeight: 700, color: '#fff' }}>
              Radar Layanan 360°: Korelasi Suara Pasien (VOC) &amp; Suara Staf (VOE)
            </h3>
            <div style={{ fontSize: '12px', color: '#cbd5e1', marginTop: '3px' }}>
              Dihitung dari keluhan pasien dan masukan staf di unit yang sama: kategori {method.weights.category}%, unit {method.weights.department}%,
              kedekatan waktu {method.weights.time}%, frekuensi {method.weights.frequency}%. Ini indikasi keterkaitan untuk ditinjau,
              bukan bukti sebab-akibat, dan tidak memakai data survei kepuasan (SKM).
            </div>
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
        <div style={noteStyle}>
          {summary.total} korelasi (skor ≥ {data.minScore}) dalam {data.range.days} hari terakhir · {summary.strong} kuat · {summary.medium} sedang · {summary.weak} lemah ·
          {' '}{summary.confirmed} terkonfirmasi · {summary.pending} belum ditinjau
          {summary.truncated && <span style={{ color: '#b45309' }}> · data sangat banyak, sebagian tidak terhitung</span>}
          {state === 'error' && <span style={{ color: '#b91c1c' }}> · Pembaruan terakhir gagal: {error}</span>}
        </div>
        <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
          <label style={{ fontSize: '11.5px', color: 'var(--t2)', display: 'flex', gap: '4px', alignItems: 'center' }}>
            <input type="checkbox" checked={showDismissed} onChange={(e) => onShowDismissed(e.target.checked)} /> Tampilkan yang diabaikan
          </label>
          {MATRIX_RANGES.map((d) => (
            <button key={d} className={`btn xs ${days === d ? '' : 'ghost'}`} onClick={() => onDays(d)}>{d} hari</button>
          ))}
        </div>
      </div>

      {items.length > 0 && (
        <CorrelationBulkBar pendingIds={pendingIds} selectedIds={selectedIds} onToggleAll={toggleAll} onOpen={openBulk} canManage={canReview} />
      )}

      {items.length === 0 ? (
        <div className="card" style={{ padding: '18px', fontSize: '13px', color: 'var(--t2)', lineHeight: 1.55 }}>
          Belum ada korelasi pada rentang ini. Korelasi muncul bila di <strong>unit yang sama</strong> ada keluhan pasien (bersentimen negatif/kritis)
          dan masukan staf dengan kategori yang berkaitan. Dihitung dari {summary.vocConsidered} keluhan dan {summary.voeConsidered} masukan staf.
          Coba rentang yang lebih panjang.
        </div>
      ) : items.map((it) => (
        <CorrelationCard key={it.key} item={it} canReview={canReview} busy={busyKey === it.key} onReview={onReview} onOpen={onOpen} renderTasks={renderTasks}
          selected={selectedIds.includes(it.key)} onToggle={toggle} dispatched={dispatched[it.key]} onReport={onReport} onOpenHistory={onOpenHistory} />
      ))}
    </div>
  );
}

// ── PANEL ANALISIS: semua angka datang dari GET /feedbacks/analytics (dihitung database, bukan statis) ──
const RANGE_OPTIONS = [7, 30, 90];
const pctOf = (n, total) => (total ? (n / total) * 100 : 0);
const fmtDay = (iso) => { const [, m, d] = iso.split('-'); return `${d}/${m}`; };
const fmtHours = (h) => (h == null ? '–' : h >= 48 ? `${(h / 24).toFixed(1)} hari` : `${h.toFixed(1)} jam`);
const countOf = (list, code) => list.find((x) => x.code === code)?.count ?? 0;
const panelBox = { background: 'var(--srf2)', border: '1px solid var(--line)', borderRadius: 'var(--r12)', padding: '14px' };
const noteStyle = { fontSize: '11.5px', color: 'var(--t2)', lineHeight: '1.7' };

function SplitBar({ parts }) {
  const total = parts.reduce((s, p) => s + p.count, 0);
  if (!total) return <div style={{ ...noteStyle, marginBottom: '8px' }}>Belum ada data pada periode ini.</div>;
  return (
    <div className="sbar" style={{ marginBottom: '8px' }}>
      {parts.map((p) => (
        <div key={p.cls} className={p.cls} title={`${p.label}: ${p.count}`} style={{ width: `${pctOf(p.count, total)}%`, ...p.style }} />
      ))}
    </div>
  );
}

const hashtag = (name) =>
  '#' + name.replace(/&/g, ' Dan ').split(/[^A-Za-z0-9]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join('');
const TOPIC_STYLE = {
  hot: { background: '#FFF7ED', border: '1px solid #FED7AA', color: '#C2410C', fontWeight: 700 },
  good: { background: 'var(--green-s)', border: '1px solid var(--green-m)', color: 'var(--green)', fontWeight: 600 },
  neutral: { background: 'var(--srf2)', border: '1px solid var(--line)', color: 'var(--t2)', fontWeight: 400 },
};
const bulletStyle = { fontSize: '11.5px', color: 'var(--t2)', lineHeight: '1.6' };

function AnalyticsPanel({ data, state, error, days, onDays }) {
  if (!data) {
    return (
      <div className="card" style={{ padding: '18px', fontSize: '13px', color: state === 'error' ? '#b91c1c' : 'var(--t2)' }}>
        {state === 'error' ? `Analisis tidak dapat dimuat: ${error}` : 'Memuat analisis dari database…'}
      </div>
    );
  }
  const { kpi, voc, voe, trend } = data;
  const vocSent = voc.sentiment;
  const voeUrg = voe.urgency;
  const ratedTotal = vocSent.reduce((n, x) => n + x.count, 0);
  const positivePct = ratedTotal ? Math.round(pctOf(countOf(vocSent, 'POSITIVE'), ratedTotal)) : null;
  const maxDay = Math.max(1, ...trend.map((t) => t.voc + t.voe));
  const praise = voc.topPraise[0];
  const complaint = voc.topComplaints[0];

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px', gap: '10px', flexWrap: 'wrap' }}>
        <div style={noteStyle}>
          Periode {fmtDay(data.range.from)} – {fmtDay(data.range.to)} ({data.range.days} hari, WITA). Dihitung langsung dari database.
          {state === 'error' && <span style={{ color: '#b91c1c' }}> Pembaruan terakhir gagal: {error}</span>}
        </div>
        <div style={{ display: 'flex', gap: '6px' }}>
          {RANGE_OPTIONS.map((d) => (
            <button key={d} className={`btn xs ${days === d ? '' : 'ghost'}`} onClick={() => onDays(d)}>{d} hari</button>
          ))}
        </div>
      </div>

      <div className="g21">
        <div className="col">
          <div className="card">
            <div className="card-hd">
              <div className="card-hd-l">
                <div className="card-title">Matriks Sentimen Layanan</div>
                <div className="card-sub">Perbandingan proporsi kepuasan pasien &amp; kepuasan staf secara independen</div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
              {/* PASIEN */}
              <div style={panelBox}>
                <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--blue)', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span className="ic s">people</span> Suara Pasien ({positivePct == null ? 'belum ada data' : `${positivePct}% positif`})
                </div>
                <SplitBar parts={[
                  { cls: 'sg', label: 'Positif', count: countOf(vocSent, 'POSITIVE') },
                  { cls: 'sn', label: 'Netral', count: countOf(vocSent, 'NEUTRAL') },
                  { cls: 'sr', label: 'Negatif + Kritis', count: countOf(vocSent, 'NEGATIVE') + countOf(vocSent, 'CRITICAL') },
                ]} />
                <div style={bulletStyle}>
                  • <strong>Apresiasi Tertinggi:</strong>{' '}
                  {praise ? `${praise.category} · ${praise.department} (${praise.count} apresiasi, ${praise.sharePercent}%)` : '–'}<br />
                  • <strong>Keluhan Utama:</strong>{' '}
                  {complaint ? `${complaint.category} · ${complaint.department} (${complaint.count} keluhan, ${complaint.sharePercent}%)` : '–'}<br />
                  • <strong>Rating Rata-rata:</strong> {kpi.avgRating == null ? 'belum ada penilaian bintang' : `${kpi.avgRating} dari 5 (${kpi.ratedCount} penilaian)`}<br />
                  • <strong>Rata-rata Penyelesaian:</strong> {fmtHours(kpi.vocResolution.avgHours)} ({kpi.vocResolution.resolvedCount} selesai)
                </div>
                <div style={{ ...noteStyle, marginTop: '6px', color: 'var(--t3)' }}>
                  {kpi.vocTotal} masukan: {vocSent.map((x) => `${x.label} ${x.count}`).join(' · ')}
                  {voc.sentimentUnrated > 0 && ` · Belum dinilai ${voc.sentimentUnrated}`}
                </div>
              </div>

              {/* STAF */}
              <div style={panelBox}>
                <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--green)', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span className="ic s">medical_services</span> Suara Staf ({kpi.voeTotal} masukan)
                </div>
                <SplitBar parts={[
                  { cls: 'sg', label: 'Rendah', count: countOf(voeUrg, 'LOW'), style: { background: 'var(--green)' } },
                  { cls: 'sn', label: 'Sedang', count: countOf(voeUrg, 'MEDIUM') },
                  { cls: 'sr', label: 'Tinggi + Kritis', count: countOf(voeUrg, 'HIGH') + countOf(voeUrg, 'CRITICAL') },
                ]} />
                <div style={bulletStyle}>
                  • <strong>Aspirasi Terbanyak:</strong>{' '}
                  {voe.topUpvoted[0] ? `${voe.topUpvoted[0].title} (${voe.topUpvoted[0].upvotesCount} dukungan)` : 'belum ada dukungan sejawat'}<br />
                  • <strong>Dukungan Terbanyak Kedua:</strong>{' '}
                  {voe.topUpvoted[1] ? `${voe.topUpvoted[1].title} (${voe.topUpvoted[1].upvotesCount} dukungan)` : '–'}<br />
                  • <strong>Rata-rata Penyelesaian:</strong> {fmtHours(kpi.voeResolution.avgHours)} ({kpi.voeResolution.resolvedCount} selesai)
                </div>
                <div style={{ ...noteStyle, marginTop: '6px', color: 'var(--t3)' }}>
                  Urgensi: {voeUrg.map((x) => `${x.label} ${x.count}`).join(' · ')}
                </div>
              </div>
            </div>

            {/* SINTESIS AI: belum dikerjakan. Sengaja TIDAK memakai kalimat contoh agar tidak tampak seperti hasil analisis. */}
            <div style={{ background: 'var(--loy-s)', border: '1px solid var(--loy-m)', borderRadius: 'var(--r8)', padding: '12px' }}>
              <div style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--loy)', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                <span className="ic s">smart_toy</span> Sintesis AI Cross-Insight
                <span style={{ marginLeft: 'auto', fontSize: '10.5px', fontWeight: 700, padding: '2px 8px', borderRadius: 'var(--rf)', background: 'var(--srf2)', color: 'var(--t2)', border: '1px solid var(--line)' }}>Segera Hadir</span>
              </div>
              <p style={{ fontSize: '12px', color: 'var(--t2)', lineHeight: '1.5' }}>
                Ringkasan lintas-wawasan otomatis akan tersedia pada tahap berikutnya. Saat ini belum ada kesimpulan yang dibuat dari data di atas.
              </p>
            </div>
          </div>

          <div className="card">
            <div className="card-hd">
              <div className="card-hd-l">
                <div className="card-title">Tren Harian</div>
                <div className="card-sub">{kpi.vocTotal + kpi.voeTotal} masukan dalam {data.range.days} hari</div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: '2px', height: '72px' }}>
              {trend.map((t) => (
                <div key={t.date} title={`${fmtDay(t.date)}: pasien ${t.voc}, staf ${t.voe}, kritis ${t.critical}`}
                  style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', height: '100%' }}>
                  <div style={{ height: `${(t.voe / maxDay) * 72}px`, background: 'var(--green)', borderRadius: '2px 2px 0 0' }} />
                  <div style={{ height: `${(t.voc / maxDay) * 72}px`, background: 'var(--blue)' }} />
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', ...noteStyle }}>
              <span>{fmtDay(trend[0].date)}</span>
              <span><span style={{ color: 'var(--blue)' }}>■</span> Pasien &nbsp;<span style={{ color: 'var(--green)' }}>■</span> Staf</span>
              <span>{fmtDay(trend[trend.length - 1].date)}</span>
            </div>
          </div>
        </div>

        <div className="col">
          <div className="card">
            <div className="card-hd"><div className="card-hd-l"><div className="card-title">Topik Tren Minggu Ini</div></div></div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {data.topCategoriesLast7Days.length === 0 && <span style={noteStyle}>Belum ada masukan dalam 7 hari terakhir.</span>}
              {data.topCategoriesLast7Days.map((t) => (
                <span key={t.categoryId} title={`${t.count} masukan`}
                  style={{ ...TOPIC_STYLE[t.tone], padding: '4px 10px', borderRadius: 'var(--rf)', fontSize: '12px' }}>
                  {t.tone === 'hot' ? '🔥 ' : ''}{hashtag(t.category)} · {t.count}
                </span>
              ))}
            </div>
            <div style={{ ...noteStyle, marginTop: '8px', color: 'var(--t3)' }}>
              Kategori terbanyak 7 hari terakhir. 🔥 = separuh atau lebih masukan pasiennya berupa keluhan; hijau = didominasi apresiasi.
            </div>
          </div>

          <div className="card">
            <div className="card-hd"><div className="card-hd-l"><div className="card-title">Kategori per Unit</div><div className="card-sub">Kombinasi unit dan kategori terbanyak pada periode ini</div></div></div>
            {data.categoryByDepartment.length === 0 && <div style={noteStyle}>Belum ada data pada periode ini.</div>}
            {data.categoryByDepartment.slice(0, 8).map((r) => (
              <div key={`${r.domain}-${r.departmentId}-${r.categoryId}`} style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', fontSize: '12px', padding: '5px 0', borderBottom: '1px solid var(--line)' }}>
                <span>
                  <strong>{r.department}</strong> · {r.category}{' '}
                  <span style={{ color: 'var(--t3)' }}>({r.domain === 'STAFF_VOICE_VOE' ? 'staf' : 'pasien'})</span>
                </span>
                <strong>{r.count}</strong>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function RadarScreen({
  onTriggerCrisis,
  active,
  accessLevel = 'ADMIN',
  isPiiMasked = true,
  userName = '',
  onLogActivity,
  onOpenHistory
}) {
  const isReadOnly = accessLevel === 'VIEWER';
  const [activeSubTab, setActiveSubTab] = useState('patient'); // 'patient' | 'whatsapp' | 'staff' | 'matrix' | 'tasks' | 'analytics'

  // Patient Voice Filters
  const [patientChannelFilter, setPatientChannelFilter] = useState('Semua');
  const [patientSentimentFilter, setPatientSentimentFilter] = useState('Semua');

  // Staff Voice Filters
  const [staffRoleFilter, setStaffRoleFilter] = useState('Semua');
  const [staffCategoryFilter, setStaffCategoryFilter] = useState('Semua');
  const [staffShiftFilter, setStaffShiftFilter] = useState('Semua');

  // Selected Item States
  const [selectedPatientFeedId, setSelectedPatientFeedId] = useState(null);
  const [selectedStaffFeedId, setSelectedStaffFeedId] = useState(null);

  // Modals
  const [isManualPatientModalOpen, setIsManualPatientModalOpen] = useState(false);
  const [importModal, setImportModal] = useState(null); // null | { source, domain }
  const [isStaffInputModalOpen, setIsStaffInputModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);

  // Manual Patient Input Form State
  const [manualName, setManualName] = useState('');
  const [manualRm, setManualRm] = useState('');
  const [manualPhone, setManualPhone] = useState('');
  const [manualChannel, setManualChannel] = useState('Telepon Langsung ke CS / Humas');
  const [manualDept, setManualDept] = useState(''); // id departemen
  const [manualCategory, setManualCategory] = useState(''); // id kategori
  const [manualSentiment, setManualSentiment] = useState('Kritis');
  const [manualBody, setManualBody] = useState('');
  const [manualRecorder, setManualRecorder] = useState(userName);

  // Staff Voice Input Form State
  const [staffName, setStaffName] = useState('');
  const [staffIsAnonymous, setStaffIsAnonymous] = useState(false);
  const [staffRole, setStaffRole] = useState('Bidan');
  const [staffUnit, setStaffUnit] = useState(''); // id departemen
  const [staffShift, setStaffShift] = useState('Shift Pagi (07:00-14:00)');
  const [staffCategory, setStaffCategory] = useState(''); // id kategori
  const [staffUrgency, setStaffUrgency] = useState('Tinggi');
  const [staffTitle, setStaffTitle] = useState('');
  const [staffBody, setStaffBody] = useState('');

  // ── DATA DARI BACKEND ─────────────────────────────────────────────────────
  // Tidak ada lagi data contoh di dalam komponen: semua berasal dari database lewat radarApi.
  const [patientFeedbacks, setPatientFeedbacks] = useState([]);
  const [staffFeedbacks, setStaffFeedbacks] = useState([]);
  const [master, setMaster] = useState({ departments: [], categories: [] });
  const [details, setDetails] = useState({});            // detail per id: balasan, eskalasi, krisis
  const [loadState, setLoadState] = useState('idle');    // 'idle' | 'loading' | 'ready' | 'error'
  const [loadError, setLoadError] = useState(null);      // { status, message }
  const [totals, setTotals] = useState({ voc: 0, voe: 0 });
  const [busy, setBusy] = useState(null);                // nama aksi yang sedang berjalan
  const [tokenInput, setTokenInput] = useState('');
  // Idempotency-Key satu kali submit formulir; dipakai ulang bila hasil submit tidak pasti (jaringan putus).
  const submitKey = useRef(null);

  // ── ANALYTICS (KPI + panel Analisis) dari GET /feedbacks/analytics ───────────
  const [analytics, setAnalytics] = useState(null);
  const [analyticsState, setAnalyticsState] = useState('idle'); // 'idle' | 'loading' | 'ready' | 'error'
  const [analyticsError, setAnalyticsError] = useState(null);
  const [analyticsDays, setAnalyticsDays] = useState(30);
  const analyticsReq = useRef(0); // penanda permintaan terbaru: respons lama yang datang terlambat diabaikan

  // ── KORELASI 360° dari GET /feedbacks/360-matrix ─────────────────────────────
  const [matrix, setMatrix] = useState(null);
  const [matrixState, setMatrixState] = useState('idle'); // 'idle' | 'loading' | 'ready' | 'error'
  const [matrixError, setMatrixError] = useState(null);
  const [matrixDays, setMatrixDays] = useState(90);
  const [showDismissed, setShowDismissed] = useState(false);
  const [matrixBusy, setMatrixBusy] = useState(null);
  const matrixReq = useRef(0);
  const [reportItems, setReportItems] = useState(null);  // null | daftar korelasi yang akan dilaporkan
  const [dispatched, setDispatched] = useState({});      // laporan yang sudah disiapkan, selama halaman ini terbuka

  // ── TUGAS TINDAK LANJUT ─────────────────────────────────────────────────────
  const [taskForm, setTaskForm] = useState(null);   // null | { source, defaults } (baru) | { task } (ubah)
  const [taskVersion, setTaskVersion] = useState(0); // naik setiap tugas dibuat/diubah: semua daftar tugas dimuat ulang

  // ── KOTAK MASUK WHATSAPP ────────────────────────────────────────────────────
  const [waUnhandled, setWaUnhandled] = useState(0); // jumlah chat yang perlu ditangani, untuk lencana tab
  useEffect(() => {
    if (!active || isReadOnly) return;
    // Hanya mengisi lencana; bila gagal, pesan galatnya tampil saat tab kotak masuk dibuka.
    radarApi.whatsappConversations({ pageSize: 1 }).then((r) => setWaUnhandled(r.meta.summary.unhandled)).catch(() => {});
  }, [active, isReadOnly]);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 5000);
  };
  const showError = (err, prefix) => showToast(`⚠️ ${prefix}: ${err?.message || 'kesalahan tidak dikenal'}`);

  // Muat master data + daftar VOC + daftar VOE dari backend.
  const reload = async () => {
    setLoadState('loading');
    setLoadError(null);
    try {
      const [dept, cat, voc, voe] = await Promise.all([
        radarApi.departments(),
        radarApi.categories(),
        radarApi.list('PATIENT_VOICE_VOC'),
        radarApi.list('STAFF_VOICE_VOE'),
      ]);
      const m = { departments: dept.data, categories: cat.data };
      setMaster(m);
      setPatientFeedbacks(voc.data.map((r) => toPatientCard(r, m)));
      setStaffFeedbacks(voe.data.map((r) => toStaffCard(r, m)));
      setTotals({ voc: voc.meta?.total ?? voc.data.length, voe: voe.meta?.total ?? voe.data.length });
      // Pilihan awal formulir (hanya bila belum dipilih pengguna)
      setManualDept((prev) => prev || findIdByName(m.departments, 'Poli Obgyn (Kebidanan)'));
      setManualCategory((prev) => prev || findIdByName(m.categories, 'Waktu Tunggu & Antrean'));
      setStaffUnit((prev) => prev || findIdByName(m.departments, 'Kamar Bersalin (VK)'));
      setStaffCategory((prev) => prev || findIdByName(m.categories, 'Sistem SIMRS & IT'));
      setLoadState('ready');
    } catch (err) {
      setLoadError({ status: err.status ?? 0, message: err.message });
      setLoadState('error');
    }
  };

  // Muat saat tab Radar dibuka (dan setiap dibuka ulang, agar data selalu segar).
  useEffect(() => {
    if (active) reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  // Hitung ulang analytics di server. Dipanggil saat tab dibuka, rentang diganti, dan setiap daftar berubah
  // (catat/balas/eskalasi/upvote), sehingga kartu KPI selalu sama dengan isi database.
  const loadAnalytics = async () => {
    const req = ++analyticsReq.current;
    setAnalyticsState((s) => (s === 'ready' ? s : 'loading'));
    try {
      const res = await radarApi.analytics({ days: analyticsDays });
      if (req !== analyticsReq.current) return;
      setAnalytics(res.data);
      setAnalyticsError(null);
      setAnalyticsState('ready');
    } catch (err) {
      if (req !== analyticsReq.current) return;
      setAnalyticsError(err.message);
      setAnalyticsState('error');
    }
  };
  // Ditunda 300 ms: beberapa perubahan daftar yang berdekatan (mis. muat ulang dua kanal sekaligus) cukup satu permintaan.
  useEffect(() => {
    if (!active || loadState !== 'ready') return undefined;
    const t = setTimeout(loadAnalytics, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, loadState, patientFeedbacks, staffFeedbacks, analyticsDays]);

  const loadMatrix = async () => {
    const req = ++matrixReq.current;
    setMatrixState((s) => (s === 'ready' ? s : 'loading'));
    try {
      const res = await radarApi.matrix({ days: matrixDays, includeDismissed: showDismissed });
      if (req !== matrixReq.current) return;
      setMatrix(res.data);
      setMatrixError(null);
      setMatrixState('ready');
    } catch (err) {
      if (req !== matrixReq.current) return;
      setMatrixError(err.message);
      setMatrixState('error');
    }
  };
  useEffect(() => {
    if (!active || loadState !== 'ready') return undefined;
    const t = setTimeout(loadMatrix, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, loadState, patientFeedbacks, staffFeedbacks, matrixDays, showDismissed]);

  // Simpan keputusan peninjau, lalu hitung ulang agar tampilan = isi database.
  const handleReviewCorrelation = async (item, status, note) => {
    if (isReadOnly || matrixBusy) return;
    setMatrixBusy(item.key);
    try {
      await radarApi.reviewCorrelation({
        departmentId: item.departmentId, vocCategoryId: item.vocCategoryId, voeCategoryId: item.voeCategoryId,
        status, ...(status !== 'PENDING' && note?.trim() ? { note: note.trim() } : {}),
      });
      await loadMatrix();
      showToast(status === 'CONFIRMED' ? '✅ Keterkaitan dikonfirmasi.' : status === 'DISMISSED' ? 'Korelasi ditandai bukan terkait.' : 'Keputusan dibatalkan.');
    } catch (err) {
      showError(err, 'Gagal menyimpan peninjauan');
    } finally {
      setMatrixBusy(null);
    }
  };

  // Buka catatan sumber di tab aslinya. Daftar hanya memuat 100 data terbaru, jadi catatan lama bisa tidak ada.
  const handleOpenEvidence = (kind, id) => {
    const list = kind === 'patient' ? patientFeedbacks : staffFeedbacks;
    if (!list.some((x) => x.id === id)) {
      showToast('Catatan ini tidak ada di 100 data terbaru pada daftar. Gunakan Muat Ulang atau cari lewat filter.');
      return;
    }
    if (kind === 'patient') { setPatientChannelFilter('Semua'); setPatientSentimentFilter('Semua'); setSelectedPatientFeedId(id); setActiveSubTab('patient'); }
    else { setStaffRoleFilter('Semua'); setStaffCategoryFilter('Semua'); setStaffShiftFilter('Semua'); setSelectedStaffFeedId(id); setActiveSubTab('staff'); }
  };

  // Siapkan laporan korelasi (satu atau beberapa tema): cetak, PDF + WhatsApp, atau ditandai saja.
  const handleSubmitReport = ({ items, recipient, channel, note }) => {
    const channelLabel = channel === 'system' ? 'Sistem Internal Policare' : channel === 'whatsapp_pdf' ? 'PDF via WhatsApp' : 'Cetak / Print';
    if (channel !== 'system') {
      const rated = analytics?.voc.sentiment.filter((x) => x.count > 0).map((x) => `${x.label} ${x.count}`).join(', ');
      const opened = openCorrelationReport({
        items, recipient, note, mode: channel === 'whatsapp_pdf' ? 'pdf' : 'print', days: matrix?.range.days ?? matrixDays,
        sentiment: rated ? `keluhan pasien ${analytics.range.days} hari terakhir: ${rated}.` : '',
      });
      if (!opened) {
        showToast('⚠️ Pop-up diblokir oleh browser. Izinkan pop-up untuk mencetak atau menyimpan PDF.');
        return; // formulir tetap terbuka, tidak ditandai selesai
      }
    }
    const time = formatTime(new Date().toISOString());
    setDispatched((prev) => ({ ...prev, ...Object.fromEntries(items.map((i) => [i.id, { recipient, channel: channelLabel, time }])) }));
    setReportItems(null);
    const what = items.length > 1 ? `${items.length} tema korelasi` : `"${items[0].title}"`;
    showToast(channel === 'system'
      ? `Laporan ${what} ditandai untuk ${recipient}. Belum ada yang dikirim.`
      : `📄 Laporan ${what} dibuka di jendela baru. Penyerahan ke ${recipient} dilakukan oleh Anda.`);
    onLogActivity?.({
      type: 'correlation', module: 'Analisis Korelasi & Sentimen', sourceTab: 'radar', isSample: false,
      title: items.length > 1 ? `Laporan Bulk ${items.length} Tema Korelasi untuk ${recipient}` : `Laporan Akar Masalah: ${items[0].title}`,
      description: `${channel === 'system' ? 'Ditandai, belum dikirim' : 'Laporan disiapkan'}: ${items.map((i) => `${i.title} (${i.unit})`).join('; ')}.${note ? ` Catatan: "${note}"` : ''}`,
      target: recipient, channel: channelLabel,
    });
  };

  const handleTaskSaved = (task, isNew) => {
    setTaskForm(null);
    setTaskVersion((v) => v + 1);
    showToast(isNew ? `✅ Tugas dibuat untuk ${task.department}.` : '✅ Perubahan tugas disimpan.');
  };
  const handleTaskStatusChanged = (task) => {
    setTaskVersion((v) => v + 1);
    showToast(`Tugas kini berstatus ${task.statusLabel}.`);
  };
  // Dari daftar tugas ke catatan asalnya.
  const handleOpenTaskSource = (source) => {
    if (source.type === 'CORRELATION') setActiveSubTab('matrix');
    else handleOpenEvidence(source.domain === 'STAFF_VOICE_VOE' ? 'staff' : 'patient', source.feedbackId);
  };
  // Tombol + daftar kecil tugas untuk satu sumber (keluhan, masukan staf, atau korelasi).
  const renderSourceTasks = (source, defaults, blockedReason) => (
    <SourceTasks
      key={source.feedbackId || source.correlationKey} source={source} canManage={!isReadOnly} blockedReason={blockedReason} version={taskVersion}
      onCreate={() => setTaskForm({ source, defaults })} onOpenTasks={() => setActiveSubTab('tasks')}
    />
  );
  const closedReason = (statusCode) => (['RESOLVED', 'CLOSED'].includes(statusCode) ? 'Catatan ini sudah selesai, tidak bisa dibuatkan tugas baru' : '');

  // Ambil ulang satu data dari server (setelah balasan/eskalasi/dll) agar tampilan = isi database.
  const refreshItem = async (id, kind) => {
    const res = await radarApi.detail(id);
    setDetails((prev) => ({ ...prev, [id]: res.data }));
    if (kind === 'patient') setPatientFeedbacks((prev) => prev.map((p) => (p.id === id ? toPatientCard(res.data, master) : p)));
    else setStaffFeedbacks((prev) => prev.map((p) => (p.id === id ? toStaffCard(res.data, master) : p)));
    return res.data;
  };

  // ── Penyamaran PII di layar (lapisan tambahan; penyamaran utama dilakukan backend) ──
  // Nilai yang sudah disamarkan backend (mengandung "*") tidak disamarkan dua kali.
  const showName = (n) => (!isPiiMasked || String(n).includes('*') ? n : PiiMasker.maskName(n));
  const showPhone = (ph) => (!ph ? '-' : !isPiiMasked || String(ph).includes('*') ? ph : PiiMasker.maskPhone(ph));
  const metaOf = (f) => {
    if (!f.mrn) return 'Pasien Umum (Non-RM)';
    const rm = !isPiiMasked || String(f.mrn).includes('*') ? f.mrn : PiiMasker.maskRmNumber(f.mrn);
    return `Pasien · ${rm}`;
  };

  // Simpan Suara Pasien (VOC) manual
  const handleSaveManualPatientFeedback = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (!manualName.trim() || !manualBody.trim()) {
      showToast('⚠️ Nama Pasien dan Isi Keluhan wajib diisi.');
      return;
    }
    if (!manualDept || !manualCategory) {
      showToast('⚠️ Pilih Unit Layanan dan Kategori Keluhan.');
      return;
    }
    submitKey.current = submitKey.current || newIdempotencyKey();
    setBusy('manual');
    try {
      const res = await radarApi.createManual({
        reporterName: manualName.trim(),
        reporterPhone: manualPhone.trim() || undefined,
        mrn: manualRm.trim() || undefined,
        channelType: channelCodeFromForm(manualChannel),
        departmentId: manualDept,
        categoryId: manualCategory,
        content: manualBody.trim(),
        sentiment: SENTIMENT_API[manualSentiment],
        recorderName: manualRecorder.trim() || undefined,
      }, submitKey.current);
      submitKey.current = null;
      const card = toPatientCard(res.data, master);
      setPatientFeedbacks((prev) => [card, ...prev]);
      setDetails((prev) => ({ ...prev, [card.id]: res.data }));
      setSelectedPatientFeedId(card.id);
      setIsManualPatientModalOpen(false);
      showToast(`✅ Suara Pasien "${manualName}" tersimpan di database.`);
      onLogActivity?.({ type: 'patient_voice', module: 'Voice & Feedback', sourceTab: 'radar', title: `Input Suara Pasien: ${PiiMasker.maskName(card.name)}`, description: `${card.department} · sentimen ${card.sentiment}.`, target: card.department, channel: card.channel });
      setManualName(''); setManualRm(''); setManualPhone(''); setManualBody('');
    } catch (err) {
      if (!isUncertainFailure(err)) submitKey.current = null; // isi ditolak: kunci baru untuk percobaan berikutnya
      showError(err, 'Gagal menyimpan');
    } finally {
      setBusy(null);
    }
  };

  // Simpan Suara Staf (VOE)
  const handleSaveStaffFeedback = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (!staffTitle.trim() || !staffBody.trim()) {
      showToast('⚠️ Judul dan Uraian Masukan Internal wajib diisi.');
      return;
    }
    if (!staffIsAnonymous && !staffName.trim()) {
      showToast('⚠️ Isi nama staf, atau pilih kirim secara anonim.');
      return;
    }
    if (!staffUnit || !staffCategory) {
      showToast('⚠️ Pilih Unit/Ruangan dan Kategori Masukan.');
      return;
    }
    submitKey.current = submitKey.current || newIdempotencyKey();
    setBusy('staff');
    try {
      const res = await radarApi.createStaffVoice({
        isAnonymous: staffIsAnonymous,
        staffName: staffIsAnonymous ? undefined : staffName.trim(),
        staffRole,
        shift: staffShift,
        departmentId: staffUnit,
        categoryId: staffCategory,
        urgency: URGENCY_API[staffUrgency],
        title: staffTitle.trim(),
        content: staffBody.trim(),
      }, submitKey.current);
      submitKey.current = null;
      const card = toStaffCard(res.data, master);
      setStaffFeedbacks((prev) => [card, ...prev]);
      setSelectedStaffFeedId(card.id);
      setIsStaffInputModalOpen(false);
      showToast('🩺 Masukan internal tersimpan di database.');
      onLogActivity?.({ type: 'staff_voice', module: 'Voice & Feedback', sourceTab: 'radar', title: `Aspirasi Internal: ${card.title}`, description: `${card.category} · ${card.unit || card.department || ''}`, target: card.unit || card.department, channel: 'Form Aspirasi Internal' });
      setStaffTitle(''); setStaffBody(''); setStaffName('');
    } catch (err) {
      if (!isUncertainFailure(err)) submitKey.current = null;
      showError(err, 'Gagal menyimpan');
    } finally {
      setBusy(null);
    }
  };

  // Dukungan sejawat (toggle). Angka diambil dari jawaban server, bukan dihitung di layar.
  const handleUpvoteStaffIssue = async (issueId) => {
    if (busy) return;
    setBusy(`upvote-${issueId}`);
    try {
      const res = await radarApi.toggleUpvote(issueId);
      setStaffFeedbacks((prev) => prev.map((i) => (
        i.id === issueId ? { ...i, upvotes: res.data.upvotesCount, hasUpvoted: res.data.upvoted } : i
      )));
    } catch (err) {
      showError(err, 'Dukungan gagal');
    } finally {
      setBusy(null);
    }
  };

  // Kirim balasan ke pasien. Status "terkirim" HANYA ditampilkan bila server memastikan SENT.
  const handleSendReply = async () => {
    if (isReadOnly || busy || !selectedPatient) return;
    const text = document.getElementById('patient-reply-input')?.value?.trim();
    if (!text) {
      showToast('⚠️ Isi balasan tidak boleh kosong.');
      return;
    }
    setBusy('reply');
    try {
      const res = await radarApi.reply(selectedPatient.id, {
        sentText: text,
        channel: selectedPatient.channelCode,
      });
      await refreshItem(selectedPatient.id, 'patient');
      const st = res.data.deliveryStatus;
      showToast(
        st === 'SENT' ? '📲 Balasan diterima WhatsApp untuk diteruskan ke pasien.'
        : st === 'FAILED' ? `⚠️ Gagal terkirim. ${res.data.failureReason || 'Balasan tersimpan.'}`
        : '📝 Balasan tersimpan dan menunggu pengiriman. Pasien BELUM menerima pesan (penyedia WhatsApp belum terpasang).'
      );
      onLogActivity?.({ type: 'patient_voice', module: 'Voice & Feedback', sourceTab: 'radar', title: `Balasan Keluhan (${st === 'SENT' ? 'diserahkan ke WhatsApp' : st === 'FAILED' ? 'gagal dikirim' : 'menunggu pengiriman'})`, description: `Balasan untuk keluhan ${selectedPatient.category} di ${selectedPatient.department}.`, target: PiiMasker.maskName(selectedPatient.name), channel: selectedPatient.channel });
    } catch (err) {
      showError(err, 'Balasan gagal');
    } finally {
      setBusy(null);
    }
  };

  // Catat penyelesaian: berlaku untuk semua kanal, termasuk yang ditanggapi di luar Policare (telepon, tatap muka).
  const handleResolve = async () => {
    if (isReadOnly || busy || !selectedPatient) return;
    const note = document.getElementById('patient-resolution-input')?.value?.trim();
    if (!note) {
      showToast('⚠️ Tulis dulu apa yang sudah dilakukan.');
      return;
    }
    setBusy('resolve');
    try {
      await radarApi.updateStatus(selectedPatient.id, { status: 'RESOLVED', resolutionNote: note });
      await refreshItem(selectedPatient.id, 'patient');
      showToast('✅ Keluhan ditandai selesai.');
      onLogActivity?.({ type: 'patient_voice', module: 'Voice & Feedback', sourceTab: 'radar', title: 'Keluhan Diselesaikan', description: `Keluhan ${selectedPatient.category} di ${selectedPatient.department} ditandai selesai.`, target: PiiMasker.maskName(selectedPatient.name), channel: selectedPatient.channel });
    } catch (err) {
      showError(err, 'Gagal menandai selesai');
    } finally {
      setBusy(null);
    }
  };

  const handleRetryReply = async (replyId) => {
    if (isReadOnly || busy || !selectedPatient) return;
    setBusy('retry');
    try {
      const res = await radarApi.retryReply(selectedPatient.id, replyId);
      await refreshItem(selectedPatient.id, 'patient');
      showToast(res.data.deliveryStatus === 'SENT' ? '📲 Balasan diterima WhatsApp untuk diteruskan ke pasien.' : `⚠️ Balasan belum terkirim. ${res.data.failureReason || ''}`);
    } catch (err) {
      showError(err, 'Kirim ulang gagal');
    } finally {
      setBusy(null);
    }
  };

  // Eskalasi keluhan ke departemen; ke Crisis Center / keluhan Kritis juga membuat insiden krisis.
  const handleEscalate = async () => {
    if (isReadOnly || busy || !selectedPatient) return;
    const toDeptId = document.getElementById('patient-escalate-select')?.value;
    const dept = master.departments.find((d) => d.id === toDeptId);
    if (!dept) {
      showToast('⚠️ Pilih departemen tujuan eskalasi.');
      return;
    }
    const feed = selectedPatient;
    const hadCrisis = !!details[feed.id]?.crisis;
    setBusy('escalate');
    try {
      await radarApi.escalate(feed.id, { toDeptId, reason: `Eskalasi dari Radar: ${feed.category}` });
    } catch (err) {
      showError(err, 'Eskalasi gagal');
      setBusy(null);
      return;
    }
    let crisisNote = '';
    if (dept.name === CRISIS_DEPT_NAME || feed.sentiment === 'Kritis') {
      try {
        const crisis = await radarApi.crisis(feed.id);
        crisisNote = ' Insiden krisis dicatat.';
        // Layar Crisis Management masih memakai data lokal; kirim hanya bila belum pernah dikirim.
        if (!hadCrisis && onTriggerCrisis) {
          onTriggerCrisis({
            id: `cr-radar-${feed.id}`,
            radarCrisisId: crisis.data.id,
            title: `Eskalasi Keluhan: ${showName(feed.name)} (${feed.category})`,
            sourceType: 'RADAR',
            sourceName: `📡 Radar Layanan Pasien (${feed.channel})`,
            reporter: `${showName(feed.name)} (${metaOf(feed)})`,
            department: feed.department || feed.category,
            severity: 'Kritis',
            timeReceived: 'Baru saja',
            status: 'Open',
            body: feed.body,
            riskImpact: 'Keluhan dieskalasikan ke Crisis Center',
            aiRecommendation: {
              riskAnalysis: 'Memerlukan koordinasi Humas dan DPJP.',
              actionPlan: `1. Hubungi pasien di nomor ${showPhone(feed.phone)}.\n2. Verifikasi tindak lanjut bagian ${feed.department}.\n3. Siapkan draf klarifikasi.`,
              pressRelease: feed.aiReplyDraft,
              compensation: 'Voucher Layanan RS'
            }
          });
        }
      } catch (err) {
        crisisNote = ` Insiden krisis TIDAK dibuat (${err.message}).`;
      }
    }
    try { await refreshItem(feed.id, 'patient'); } catch { /* tampilan akan diperbarui saat Muat Ulang */ }
    showToast(`🚨 Keluhan diteruskan ke ${dept.name}.${crisisNote}`);
    onLogActivity?.({ type: 'crisis', module: 'Voice & Feedback', sourceTab: 'radar', title: `Eskalasi Keluhan ke ${dept.name}`, description: `Keluhan ${feed.category} di ${feed.department} dieskalasi.${crisisNote}`, target: dept.name, channel: 'Sistem Internal Policare' });
    setBusy(null);
  };

  // Teruskan aspirasi staf ke Komite Mutu (tercatat sebagai eskalasi di database).
  const handleForwardStaff = async () => {
    if (isReadOnly || busy || !selectedStaff) return;
    const dept = master.departments.find((d) => d.name === QUALITY_COMMITTEE_DEPT_NAME);
    if (!dept) {
      showToast(`⚠️ Departemen "${QUALITY_COMMITTEE_DEPT_NAME}" belum ada di data master. Jalankan "npm run db:seed" di backend.`);
      return;
    }
    setBusy('forward');
    try {
      await radarApi.escalate(selectedStaff.id, { toDeptId: dept.id, reason: `Aspirasi nakes: ${selectedStaff.title}`.slice(0, 500) });
      await refreshItem(selectedStaff.id, 'staff');
      showToast('📨 Aspirasi diteruskan ke Komite Mutu dan tercatat di database.');
      onLogActivity?.({ type: 'staff_voice', module: 'Voice & Feedback', sourceTab: 'radar', title: 'Aspirasi Staf ke Komite Mutu', description: selectedStaff.title, target: dept.name, channel: 'Sistem Internal Policare' });
    } catch (err) {
      showError(err, 'Gagal meneruskan');
    } finally {
      setBusy(null);
    }
  };

  // Filtered Patient Feedbacks
  const filteredPatients = patientFeedbacks.filter(feed => {
    if (patientChannelFilter !== 'Semua' && feed.channelCode !== patientChannelFilter) return false;
    if (patientSentimentFilter !== 'Semua' && feed.sentiment !== patientSentimentFilter) return false;
    return true;
  });

  // Filtered Staff Feedbacks
  const filteredStaff = staffFeedbacks.filter(item => {
    if (staffRoleFilter !== 'Semua' && !item.role.includes(staffRoleFilter)) return false;
    if (staffCategoryFilter !== 'Semua' && item.category !== staffCategoryFilter) return false;
    if (staffShiftFilter !== 'Semua' && !item.shift?.includes(staffShiftFilter)) return false;
    return true;
  });

  const selectedPatient = patientFeedbacks.find(f => f.id === selectedPatientFeedId) || patientFeedbacks[0];
  const selectedStaff = staffFeedbacks.find(s => s.id === selectedStaffFeedId) || staffFeedbacks[0];

  // Opsi dropdown diambil dari data master di database
  const departmentOptions = master.departments.filter((d) => d.name !== CRISIS_DEPT_NAME);
  const patientCategoryOptions = master.categories.filter((c) => PATIENT_CATEGORY_NAMES.includes(c.name));
  const staffCategoryOptions = master.categories.filter((c) => STAFF_CATEGORY_NAMES.includes(c.name));
  // Crisis Center diletakkan terakhir agar tidak terpilih tanpa sengaja
  const escalationTargets = [...departmentOptions, ...master.departments.filter((d) => d.name === CRISIS_DEPT_NAME)];

  // Muat detail (riwayat balasan, eskalasi, krisis) saat sebuah keluhan dipilih
  const selectedPatientId = selectedPatient?.id;
  useEffect(() => {
    if (!active || loadState !== 'ready' || !selectedPatientId || details[selectedPatientId]) return;
    radarApi.detail(selectedPatientId)
      .then((r) => setDetails((prev) => ({ ...prev, [selectedPatientId]: r.data })))
      .catch(() => { /* daftar tetap tampil; detail dicoba lagi saat dipilih ulang */ });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, loadState, selectedPatientId]);

  // Angka KPI dihitung server (analytics). Bila belum ada/gagal dimuat, tampil "–" (bukan angka tebakan).
  const kpiVal = (v) => (analytics && analyticsState !== 'error' ? v : '–');

  if (!active) return null;

  return (
    <div className="screen on" id="s-radar">
      {/* Toast Notification */}
      {toastMessage && (
        <div style={{
          position: 'fixed',
          top: '20px',
          right: '24px',
          zIndex: 9999,
          background: 'var(--t1)',
          color: '#ffffff',
          padding: '12px 20px',
          borderRadius: 'var(--r12)',
          boxShadow: 'var(--sh2)',
          fontSize: '13px',
          fontWeight: 600,
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          animation: 'fadeup-demo .2s ease'
        }}>
          <span>{toastMessage}</span>
          <button style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', opacity: 0.8 }} onClick={() => setToastMessage(null)}>✕</button>
        </div>
      )}

      {/* STATUS KONEKSI KE BACKEND */}
      {loadState === 'error' && (
        <div style={{
          background: '#fef2f2', border: '1.5px solid #fecaca', color: '#991b1b', padding: '12px 16px',
          borderRadius: 'var(--r12)', fontSize: '12.5px', marginBottom: '14px'
        }}>
          <strong>Data Radar tidak dapat dimuat.</strong> {loadError?.message}
          {loadError?.status === 401 && (import.meta.env.DEV ? (
            <form
              onSubmit={(e) => { e.preventDefault(); SecuritySession.setToken(tokenInput.trim()); setTokenInput(''); reload(); }}
              style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
              <input
                type="password"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder="Tempel token development (npm run -s token -- <hospitalId> ADMIN)"
                style={{ flex: 1, padding: '7px 10px', borderRadius: 'var(--r6)', border: '1px solid #fecaca', fontSize: '12px' }}
              />
              <button type="submit" className="btn pri sm" disabled={!tokenInput.trim()}>Pakai Token</button>
            </form>
          ) : (
            <div style={{ marginTop: '6px' }}>Sesi login tidak valid atau sudah berakhir. Silakan login ulang.</div>
          ))}
          <div style={{ marginTop: '8px' }}>
            <button type="button" className="btn ghost sm" onClick={reload}>Coba Lagi</button>
          </div>
        </div>
      )}
      {loadState === 'ready' && (totals.voc > patientFeedbacks.length || totals.voe > staffFeedbacks.length) && (
        <div style={{
          background: '#fffbeb', border: '1.5px solid #fde68a', color: '#92400e', padding: '8px 14px',
          borderRadius: 'var(--r12)', fontSize: '12px', marginBottom: '14px'
        }}>
          Menampilkan 100 data terbaru per kanal (Pasien: {totals.voc}, Staf: {totals.voe} total di database). Penelusuran halaman belum tersedia.
        </div>
      )}

      {/* KPI STRIP SUMMARY (CLEAN DUAL METRIC METADATA) */}
      <div className="kstrip k4">
        <div className="kcard kr">
          <div className="kcard-ic"><span className="ic">emergency</span></div>
          <div className="kcard-lbl">Keluhan Kritis Pasien (VOC)</div>
          <div className="kcard-v">{kpiVal(analytics?.kpi.openCriticalVoc)}</div>
          <div className="kcard-d dn">Kritis &amp; belum selesai (Open, Diproses, Eskalasi)</div>
        </div>
        <div className="kcard ka">
          <div className="kcard-ic"><span className="ic">clinical_notes</span></div>
          <div className="kcard-lbl">Masukan Urgen Nakes (VOE)</div>
          <div className="kcard-v">{kpiVal(analytics?.kpi.openUrgentVoe)}</div>
          <div className="kcard-d fl">Urgensi Tinggi/Kritis &amp; belum selesai</div>
        </div>
        <div className="kcard kl">
          <div className="kcard-ic"><span className="ic">hub</span></div>
          <div className="kcard-lbl">Korelasi Layanan 360°</div>
          <div className="kcard-v">{matrix && matrixState !== 'error' ? matrix.summary.total : '–'} <small>Titik</small></div>
          <div className="kcard-d up">{matrix ? `${matrix.summary.strong} kuat · ${matrix.summary.pending} belum ditinjau` : 'Keluhan ↔ Akar Masalah Staf'}</div>
        </div>
        <div className="kcard kg">
          <div className="kcard-ic"><span className="ic">sentiment_satisfied</span></div>
          <div className="kcard-lbl">Indeks SKM Resmi Pasien</div>
          <div className="kcard-v">86.4<small>/100</small></div>
          <div className="kcard-d up"><span className="ic s">verified</span>Kemenpan-RB Murni Pasien · data contoh</div>
        </div>
      </div>

      {/* READ-ONLY BANNER IF VIEWER */}
      {isReadOnly && (
        <div style={{
          background: '#ecfdf5',
          border: '1.5px solid #a7f3d0',
          color: '#065f46',
          padding: '10px 16px',
          borderRadius: 'var(--r12)',
          fontSize: '12.5px',
          marginBottom: '14px',
          display: 'flex',
          alignItems: 'center',
          gap: '10px'
        }}>
          <span className="ic s" style={{ color: '#059669', fontSize: '18px' }}>visibility</span>
          <div>
            <strong>Mode Pantau (Read-Only) Aktif:</strong> Anda memiliki izin untuk meninjau data suara pasien dan aspirasi internal staf. Tombol input manual dan balasan keluhan dinonaktifkan untuk role ini.
          </div>
        </div>
      )}

      {/* MAIN TOP-LEVEL NAVIGATION SUB-TABS (CLEAR TAXONOMY) */}
      <div style={{
        background: 'var(--srf)',
        padding: '8px 12px',
        borderRadius: 'var(--r12)',
        border: '1px solid var(--line)',
        marginBottom: '16px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '10px'
      }}>
        {/* SUB-TABS SELECTOR */}
        <div className="tabs" style={{ margin: 0, maxWidth: '100%', flexWrap: 'wrap' }}>
          <button
            className={`tab ${activeSubTab === 'patient' ? 'on' : ''}`}
            onClick={() => setActiveSubTab('patient')}
            style={{ fontWeight: 700, fontSize: '13px', padding: '6px 14px' }}>
            <span className="ic s">people</span> 1. Suara Pasien (VOC)
            <span style={{
              background: 'var(--blue)',
              color: '#fff',
              padding: '1px 7px',
              borderRadius: 'var(--rf)',
              fontSize: '11px',
              fontWeight: 700,
              marginLeft: '4px'
            }}>
              {patientFeedbacks.length}
            </span>
          </button>

          {!isReadOnly && (
            <button
              className={`tab ${activeSubTab === 'whatsapp' ? 'on' : ''}`}
              onClick={() => setActiveSubTab('whatsapp')}
              style={{ fontWeight: 700, fontSize: '13px', padding: '6px 14px' }}>
              <span className="ic s">chat</span> Kotak Masuk WhatsApp
              {waUnhandled > 0 && (
                <span style={{ background: 'var(--red)', color: '#fff', padding: '1px 7px', borderRadius: 'var(--rf)', fontSize: '11px', fontWeight: 700, marginLeft: '4px' }}>
                  {waUnhandled}
                </span>
              )}
            </button>
          )}

          <button
            className={`tab ${activeSubTab === 'staff' ? 'on' : ''}`}
            onClick={() => setActiveSubTab('staff')}
            style={{ fontWeight: 700, fontSize: '13px', padding: '6px 14px' }}>
            <span className="ic s">badge</span> 2. Suara Tim Medis &amp; Staf (VOE)
            <span style={{
              background: 'var(--green)',
              color: '#fff',
              padding: '1px 7px',
              borderRadius: 'var(--rf)',
              fontSize: '11px',
              fontWeight: 700,
              marginLeft: '4px'
            }}>
              {staffFeedbacks.length}
            </span>
          </button>

          <button
            className={`tab ${activeSubTab === 'matrix' ? 'on' : ''}`}
            onClick={() => setActiveSubTab('matrix')}
            style={{ fontWeight: 700, fontSize: '13px', padding: '6px 14px', background: activeSubTab === 'matrix' ? '#4f30db' : undefined, color: activeSubTab === 'matrix' ? '#fff' : undefined }}>
            <span className="ic s">hub</span> 3. Radar Korelasi 360° (Dual-Lens)
          </button>

          <button
            className={`tab ${activeSubTab === 'tasks' ? 'on' : ''}`}
            onClick={() => setActiveSubTab('tasks')}
            style={{ fontWeight: 700, fontSize: '13px', padding: '6px 14px' }}>
            <span className="ic s">task_alt</span> 4. Tugas
          </button>

          <button
            className={`tab ${activeSubTab === 'analytics' ? 'on' : ''}`}
            onClick={() => setActiveSubTab('analytics')}
            style={{ fontWeight: 600, fontSize: '13px', padding: '6px 14px' }}>
            <span className="ic s">insights</span> Analisis Sentimen
          </button>
        </div>

        {/* HEADER ACTION BUTTONS (HIDDEN / DISABLED IF READ-ONLY) */}
        {!isReadOnly ? (
          <div style={{ display: 'flex', gap: '8px' }}>
            {activeSubTab === 'patient' && (
              <>
                <button
                  className="btn ghost sm"
                  onClick={() => setImportModal({ source: 'spreadsheet', domain: 'VOC' })}
                  title="Impor dari tautan Google Spreadsheet atau berkas CSV">
                  <span className="ic s" style={{ color: '#10b981' }}>table_view</span> Impor Spreadsheet/Excel
                </button>
                <button
                  className="btn pri sm"
                  onClick={() => setIsManualPatientModalOpen(true)}
                  title="Catat suara pasien dari telepon, tatap muka, kotak saran, atau WhatsApp">
                  <span className="ic s">add_call</span> + Catat Suara Pasien
                </button>
              </>
            )}

            {activeSubTab === 'staff' && (
              <>
              <button className="btn ghost sm" onClick={() => setImportModal({ source: 'spreadsheet', domain: 'VOE' })} title="Impor masukan staf dari Google Spreadsheet atau CSV">
                <span className="ic s" style={{ color: '#10b981' }}>table_view</span> Impor Spreadsheet
              </button>
              <button className="btn ghost sm" onClick={() => setImportModal({ source: 'excel', domain: 'VOE' })} title="Impor masukan staf dari Excel (.xlsx)">
                <span className="ic s" style={{ color: '#047857' }}>grid_on</span> Impor Excel
              </button>
              <button
                className="btn pri sm"
                onClick={() => setIsStaffInputModalOpen(true)}
                style={{ background: 'var(--green)' }}>
                <span className="ic s">post_add</span> + Tulis Masukan Internal Nakes
              </button>
              </>
            )}
          </div>
        ) : (
          <div style={{ fontSize: '11px', color: 'var(--t3)', fontWeight: 600, padding: '4px 8px', background: 'var(--srf2)', borderRadius: '6px' }}>
            🔒 Mode Pantau (Read-Only)
          </div>
        )}
      </div>

      {/* ══════════════════════════════════════════════════════════════════════════ */}
      {/* ── TAB 1: SUARA PASIEN (PATIENT FEEDBACK / VOC) ── */}
      {/* ══════════════════════════════════════════════════════════════════════════ */}
      {activeSubTab === 'patient' && (
        <div className="g21">
          {/* LEFT: PATIENT FEEDBACK LIST */}
          <div className="card">
            <div className="card-hd">
              <div className="card-hd-l">
                <div className="card-title">Kanal Suara Pasien (Voice of Customer)</div>
                <div className="card-sub">Suara pasien dari Telepon CS, Tatap Muka, Kotak Saran, dan WhatsApp. Aplikasi &amp; Google menyusul.</div>
              </div>
              <div className="card-hd-r">
                <span className={`bdg ${loadState === 'ready' ? 'g' : loadState === 'error' ? 'r' : 'a'}`}>
                  <span className="pdot"></span>
                  {loadState === 'ready' ? 'Tersambung ke Database' : loadState === 'error' ? 'Gagal Memuat' : 'Memuat...'}
                </span>
                <button type="button" className="btn ghost xs" onClick={reload} disabled={loadState === 'loading'} style={{ marginLeft: '6px' }}>
                  ↻ Muat Ulang
                </button>
              </div>
            </div>

            {/* CHANNEL FILTERS */}
            <div className="tabs" style={{ flexWrap: 'wrap', gap: '4px', marginBottom: '10px' }}>
              {CHANNEL_TABS.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  className={`tab ${patientChannelFilter === ch.id ? 'on' : ''}`}
                  disabled={!!ch.soon}
                  title={ch.soon}
                  onClick={() => setPatientChannelFilter(ch.id)}
                  style={{ fontSize: '11.5px', padding: '4px 10px', ...(ch.soon ? { opacity: 0.55, cursor: 'not-allowed' } : {}) }}>
                  {ch.icon && <span className="ic s" style={{ fontSize: '13px' }}>{ch.icon}</span>}
                  {ch.label}{ch.soon && ' · Segera'}
                </button>
              ))}
            </div>

            {/* FEED ITEMS LIST */}
            <div className="feedbox" id="feedbox-list" style={{ maxHeight: '580px', overflowY: 'auto' }}>
              {filteredPatients.length === 0 ? (
                <div style={{ padding: '30px', textAlign: 'center', color: 'var(--t3)' }}>
                  Tidak ada feedback pasien untuk filter ini.
                </div>
              ) : (
                filteredPatients.map(feed => {
                  const isSelected = feed.id === selectedPatient?.id;
                  const sentimentStyle = SENTIMENT_STYLE[feed.sentiment];

                  return (
                    <div
                      key={feed.id}
                      onClick={() => {
                        setSelectedPatientFeedId(feed.id);
                      }}
                      className={`feed ${isSelected ? 'selected-feed' : ''}`}
                      style={{
                        cursor: 'pointer',
                        // Atas, kanan, bawah: abu-abu (atau warna terpilih). Kiri: warna tingkat.
                        borderLeftWidth: '4px',
                        borderColor: `${isSelected ? 'var(--blue) var(--blue) var(--blue)' : 'var(--line) var(--line) var(--line)'} ${sentimentStyle.line}`,
                        background: isSelected ? 'var(--blue-s)' : undefined,
                        padding: '12px'
                      }}>
                      
                      <div className="f-hd" style={{ flexWrap: 'wrap', gap: '6px' }}>
                        <span className={`bdg ${sentimentStyle.badge}`}>
                          {feed.sentiment === 'Kritis' && <span className="pdot"></span>}
                          {feed.sentiment}
                        </span>

                        <span className="bdg b" style={{ fontSize: '11px', fontWeight: 600 }}>
                          {feed.channel}
                        </span>

                        <span className="f-name" style={{ fontWeight: 700 }}>
                          {showName(feed.name)}
                        </span>
                        {isPiiMasked && (
                          <span className="bdg g" style={{ fontSize: '9px', padding: '1px 5px' }}>Disamarkan</span>
                        )}
                        <span className="f-src" style={{ marginLeft: 'auto', fontSize: '11px' }}>{feed.time}</span>
                      </div>

                      <div style={{ marginTop: '4px', fontSize: '11.5px', color: 'var(--t3)' }}>
                        {metaOf(feed)} · {feed.department || feed.category}
                      </div>

                      <div className="f-body" style={{ marginTop: '6px', fontSize: '12.5px', color: 'var(--t1)' }}>
                        "{feed.body}"
                      </div>

                      {feed.recorder && (
                        <div style={{ marginTop: '6px', fontSize: '10.5px', color: 'var(--t3)', fontStyle: 'italic' }}>
                          ℹ️ {feed.recorder}
                        </div>
                      )}

                      <div className="f-act" style={{ marginTop: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span className="bdg n" style={{ fontSize: '10.5px' }}>Status: {feed.status || 'Open'}</span>
                        <span style={{ fontSize: '11.5px', color: 'var(--amber)', fontWeight: 700 }}>
                          {feed.stars ? '★'.repeat(feed.stars) + '☆'.repeat(5 - feed.stars) : 'Tanpa rating'}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* RIGHT: PATIENT FEEDBACK DETAIL & RESOLUTION */}
          <div className="col">
            {selectedPatient ? (
              <div className="card" style={{ border: '2px solid var(--blue-m)' }}>
                <div className="card-hd">
                  <div className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span className="ic s" style={{ color: 'var(--blue)' }}>contact_page</span> Detail Suara Pasien
                  </div>
                  <span className={`bdg ${SENTIMENT_STYLE[selectedPatient.sentiment].badge}`}>
                    {selectedPatient.sentiment}
                  </span>
                </div>

                <div style={{ marginBottom: '14px' }}>
                  <h4 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--t1)', marginBottom: '2px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span>{showName(selectedPatient.name)}</span>
                    {isPiiMasked && <span className="bdg g" style={{ fontSize: '10px' }}>Disamarkan</span>}
                  </h4>
                  <div style={{ fontSize: '12px', color: 'var(--t2)', marginBottom: '6px' }}>
                    {metaOf(selectedPatient)} · Kontak: <strong>{showPhone(selectedPatient.phone)}</strong>
                  </div>
                  <div style={{ fontSize: '11.5px', color: 'var(--t3)', marginBottom: '10px' }}>
                    Kanal: <strong>{selectedPatient.channel}</strong> · Departemen: <strong>{selectedPatient.department}</strong>
                  </div>

                  <div style={{ fontSize: '13px', color: 'var(--t1)', lineHeight: '1.5', background: 'var(--srf2)', padding: '12px', borderRadius: 'var(--r8)', border: '1px solid var(--line)' }}>
                    "{selectedPatient.body}"
                  </div>
                </div>

                {/* BALASAN: hanya untuk kanal yang memang bisa dibalas dari sini */}
                {REPLY_CHANNELS.includes(selectedPatient.channelCode) ? (
                  selectedPatient.statusCode !== 'CLOSED' && (
                    <div data-testid="reply-box" style={{ background: 'var(--blue-s)', border: '1px solid var(--blue-m)', borderRadius: 'var(--r8)', padding: '12px', marginBottom: '14px' }}>
                      <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--blue)', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span className="ic s">chat</span> Balasan WhatsApp (Templat)
                      </div>
                      <textarea
                        id="patient-reply-input"
                        key={selectedPatient.id}
                        aria-label="Isi balasan WhatsApp"
                        defaultValue={selectedPatient.aiReplyDraft}
                        rows="3"
                        disabled={isReadOnly}
                        style={{ width: '100%', padding: '8px', borderRadius: 'var(--r6)', border: '1px solid var(--blue-m)', fontSize: '12px', background: isReadOnly ? 'var(--srf2)' : '#fff', cursor: isReadOnly ? 'not-allowed' : 'text' }}
                      />
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', marginTop: '6px' }}>
                        <span style={{ fontSize: '11px', color: 'var(--t2)' }}>
                          {isReadOnly ? '👁️ Mode Pantau: balasan dinonaktifkan' : details[selectedPatient.id]?.replyDelivery ? 'Dikirim ke WhatsApp pasien. Hanya bisa dalam 24 jam sejak pesan terakhir pasien.' : 'WhatsApp belum tersambung: balasan hanya disimpan, belum terkirim ke pasien.'}
                        </span>
                        <button
                          className="btn pri sm"
                          disabled={isReadOnly || busy === 'reply'}
                          onClick={handleSendReply}
                          style={{ flexShrink: 0, opacity: isReadOnly ? 0.6 : 1, cursor: isReadOnly ? 'not-allowed' : 'pointer' }}>
                          <span className="ic s">{details[selectedPatient.id]?.replyDelivery ? 'send' : 'save'}</span> {details[selectedPatient.id]?.replyDelivery ? 'Kirim Balasan' : 'Simpan Balasan'}
                        </button>
                      </div>
                    </div>
                  )
                ) : !['RESOLVED', 'CLOSED'].includes(selectedPatient.statusCode) && (
                  <div data-testid="no-reply" style={{ background: 'var(--srf2)', border: '1px solid var(--line)', borderRadius: 'var(--r8)', padding: '10px 12px', marginBottom: '14px', fontSize: '12px', color: 'var(--t2)' }}>
                    {NO_REPLY_REASON[selectedPatient.channelCode] || NO_REPLY_DEFAULT}
                  </div>
                )}

                {/* PENYELESAIAN: semua kanal */}
                {['RESOLVED', 'CLOSED'].includes(selectedPatient.statusCode) ? (
                  <div data-testid="resolution-note" style={{ background: 'var(--srf2)', border: '1px solid var(--line)', borderRadius: 'var(--r8)', padding: '10px 12px', marginBottom: '14px', fontSize: '12px', color: 'var(--t1)' }}>
                    <strong>{selectedPatient.status}.</strong> {selectedPatient.resolutionNote || 'Tidak ada catatan penyelesaian.'}
                  </div>
                ) : (
                  <div data-testid="resolve-box" style={{ border: '1px solid var(--line)', borderRadius: 'var(--r8)', padding: '12px', marginBottom: '14px' }}>
                    <label htmlFor="patient-resolution-input" style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--t1)', marginBottom: '4px' }}>
                      Catat Penyelesaian
                    </label>
                    <textarea
                      id="patient-resolution-input"
                      key={selectedPatient.id}
                      rows="2"
                      maxLength={2000}
                      disabled={isReadOnly}
                      placeholder="Contoh: Sudah ditelepon, pasien menerima penjelasan. Jangan tulis data medis."
                      style={{ width: '100%', padding: '8px', borderRadius: 'var(--r6)', border: '1px solid var(--line2)', fontSize: '12px', background: isReadOnly ? 'var(--srf2)' : '#fff' }}
                    />
                    <div style={{ textAlign: 'right', marginTop: '6px' }}>
                      <button className="btn ghost sm" disabled={isReadOnly || busy === 'resolve'} onClick={handleResolve}>
                        <span className="ic s">check_circle</span> Tandai Selesai
                      </button>
                    </div>
                  </div>
                )}

                {/* RIWAYAT BALASAN (status pengiriman dari server) */}
                {details[selectedPatient.id]?.replies?.length > 0 && (
                  <div style={{ marginBottom: '14px' }}>
                    <div style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--t3)', marginBottom: '4px' }}>
                      RIWAYAT BALASAN
                    </div>
                    {details[selectedPatient.id].replies.map((r) => (
                      <div key={r.id} style={{ border: '1px solid var(--line)', borderRadius: 'var(--r8)', padding: '8px 10px', marginBottom: '6px', fontSize: '12px' }}>
                        <div style={{ color: 'var(--t1)' }}>"{r.sentText}"</div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px', flexWrap: 'wrap' }}>
                          <span className={`bdg ${r.deliveryStatus === 'DELIVERED' ? 'g' : r.deliveryStatus === 'SENT' ? 'b' : r.deliveryStatus === 'FAILED' ? 'r' : 'a'}`} style={{ fontSize: '10.5px' }}>
                            {DELIVERY_UI[r.deliveryStatus] || r.deliveryStatus}
                          </span>
                          <span style={{ fontSize: '11px', color: 'var(--t3)' }}>{r.actorName} · {formatTime(r.createdAt)}</span>
                          {(r.deliveryStatus === 'FAILED' || (r.deliveryStatus === 'QUEUED' && details[selectedPatient.id].replyDelivery)) && !isReadOnly && (
                            <button type="button" className="btn ghost xs" disabled={busy === 'retry'} onClick={() => handleRetryReply(r.id)}>
                              {r.deliveryStatus === 'FAILED' ? 'Coba Kirim Ulang' : 'Kirim Sekarang'}
                            </button>
                          )}
                        </div>
                        {r.failureReason && <div style={{ marginTop: '4px', fontSize: '11.5px', color: '#b91c1c' }}>{r.failureReason}</div>}
                      </div>
                    ))}
                  </div>
                )}

                {/* ESKALASI KE CRISIS / UNIT */}
                <div style={{ borderTop: '1px solid var(--line)', paddingTop: '10px' }}>
                  <div style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--t3)', marginBottom: '4px' }}>
                    ESKALASI TINDAK LANJUT
                  </div>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <select
                      id="patient-escalate-select"
                      disabled={isReadOnly}
                      style={{ flex: 1, padding: '6px', border: '1px solid var(--line2)', borderRadius: '6px', fontSize: '12px', background: 'var(--srf)', opacity: isReadOnly ? 0.7 : 1 }}>
                      <option value="">— Pilih tujuan eskalasi —</option>
                      {escalationTargets.map((d) => (
                        <option key={d.id} value={d.id}>{d.name === CRISIS_DEPT_NAME ? '🚨 Alihkan ke Crisis Center' : d.name}</option>
                      ))}
                    </select>
                    <button
                      className="btn danger sm"
                      disabled={isReadOnly || busy === 'escalate'}
                      onClick={handleEscalate}
                      style={{ opacity: isReadOnly ? 0.6 : 1, cursor: isReadOnly ? 'not-allowed' : 'pointer' }}>
                      Eskalasi
                    </button>
                  </div>
                </div>

                {renderSourceTasks(
                  { feedbackId: selectedPatient.id },
                  { title: `Tindak lanjut: ${selectedPatient.category}`, departmentId: findIdByName(departmentOptions, selectedPatient.department), sourceLabel: `Keluhan pasien · ${selectedPatient.category} · ${selectedPatient.department}` },
                  closedReason(selectedPatient.statusCode),
                )}
              </div>
            ) : (
              <div className="card" style={{ padding: '30px', textAlign: 'center', color: 'var(--t3)' }}>
                Pilih feedback untuk detail &amp; aksi.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════════ */}
      {/* ── TAB 2: SUARA TIM MEDIS & STAF INTERNAL (VOICE OF EMPLOYEE / VOE) ── */}
      {/* ══════════════════════════════════════════════════════════════════════════ */}
      {activeSubTab === 'staff' && (
        <div className="g21">
          {/* LEFT: STAFF VOICE FEED */}
          <div className="card">
            <div className="card-hd">
              <div className="card-hd-l">
                <div className="card-title">Kanal Suara Tim Medis &amp; Staf (VOE)</div>
                <div className="card-sub">Aspirasi klinis, kendala alkes/obat, bug SIMRS, beban shift &amp; usulan inovasi nakes.</div>
              </div>
              <div className="card-hd-r">
                <button className="btn pri sm" onClick={() => setIsStaffInputModalOpen(true)} style={{ background: 'var(--green)' }}>
                  <span className="ic s">post_add</span> Tulis Masukan Nakes
                </button>
              </div>
            </div>

            {/* STAFF FILTERS */}
            <div className="tabs" style={{ flexWrap: 'wrap', gap: '4px', marginBottom: '10px' }}>
              {['Semua', 'Dokter', 'Bidan', 'Perawat', 'Apoteker', 'Admisi'].map(r => (
                <button
                  key={r}
                  className={`tab ${staffRoleFilter === r ? 'on' : ''}`}
                  onClick={() => setStaffRoleFilter(r)}
                  style={{ fontSize: '11.5px', padding: '4px 10px' }}>
                  {r}
                </button>
              ))}
            </div>

            {/* STAFF ITEMS LIST */}
            <div className="feedbox" style={{ maxHeight: '580px', overflowY: 'auto' }}>
              {filteredStaff.length === 0 ? (
                <div style={{ padding: '30px', textAlign: 'center', color: 'var(--t3)' }}>
                  Tidak ada aspirasi staf pada kategori ini.
                </div>
              ) : (
                filteredStaff.map(staff => {
                  const isSelected = staff.id === selectedStaff?.id;
                  const urgencyClass = staff.urgency === 'Tinggi' ? 'r' : staff.urgency === 'Sedang' ? 'a' : 'g';

                  return (
                    <div
                      key={staff.id}
                      onClick={() => setSelectedStaffFeedId(staff.id)}
                      className={`feed ${isSelected ? 'selected-feed' : ''}`}
                      style={{
                        cursor: 'pointer',
                        // Atas, kanan, bawah: abu-abu (atau warna terpilih). Kiri: warna tingkat.
                        borderLeftWidth: '4px',
                        borderColor: `${isSelected ? 'var(--green) var(--green) var(--green)' : 'var(--line) var(--line) var(--line)'} ${staff.urgency === 'Tinggi' ? 'var(--red)' : staff.urgency === 'Sedang' ? 'var(--amber)' : 'var(--green)'}`,
                        background: isSelected ? 'var(--green-s)' : undefined,
                        padding: '12px'
                      }}>
                      
                      <div className="f-hd" style={{ flexWrap: 'wrap', gap: '6px' }}>
                        <span className={`bdg ${urgencyClass}`}>
                          {staff.urgency === 'Tinggi' && <span className="pdot"></span>}
                          {staff.urgency}
                        </span>

                        <span className="bdg g" style={{ fontWeight: 600 }}>
                          {staff.role} · {staff.unit}
                        </span>

                        <span className="f-name" style={{ fontWeight: 700 }}>{staff.name}</span>
                        <span className="f-src" style={{ marginLeft: 'auto', fontSize: '11px' }}>{staff.time}</span>
                      </div>

                      <div style={{ marginTop: '6px', fontSize: '13px', fontWeight: 700, color: 'var(--t1)' }}>
                        {staff.title}
                      </div>

                      <div className="f-body" style={{ marginTop: '4px', fontSize: '12px', color: 'var(--t2)' }}>
                        "{staff.body}"
                      </div>

                      {/* MANAGEMENT RESPONSE PREVIEW */}
                      {staff.managementResponse && (
                        <div style={{ marginTop: '8px', background: 'var(--srf2)', border: '1px solid var(--line)', padding: '6px 10px', borderRadius: 'var(--r6)', fontSize: '11px', color: 'var(--t2)' }}>
                          <span style={{ fontWeight: 700, color: 'var(--green)' }}>✓ Tindak Lanjut:</span> {staff.managementResponse}
                        </div>
                      )}

                      <div className="f-act" style={{ marginTop: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span className="bdg n" style={{ fontSize: '10.5px' }}>{staff.category} · {staff.shift || 'Shift Terjadwal'}</span>

                        <button
                          type="button"
                          className="btn ghost xs"
                          onClick={(e) => { e.stopPropagation(); handleUpvoteStaffIssue(staff.id); }}
                          style={{
                            background: staff.hasUpvoted ? 'var(--green-s)' : undefined,
                            color: staff.hasUpvoted ? 'var(--green)' : undefined,
                            borderColor: staff.hasUpvoted ? 'var(--green)' : undefined,
                            fontWeight: 700
                          }}>
                          <span className="ic s" style={{ fontSize: '14px' }}>thumb_up</span>
                          Dukungan Sejawat ({staff.upvotes})
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* RIGHT: STAFF VOICE DETAIL & RESOLUTION */}
          <div className="col">
            {selectedStaff ? (
              <div className="card" style={{ border: '2px solid var(--green-m)' }}>
                <div className="card-hd">
                  <div className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span className="ic s" style={{ color: 'var(--green)' }}>medical_services</span> Detail Masukan Nakes
                  </div>
                  <span className={`bdg ${selectedStaff.urgency === 'Tinggi' ? 'r' : 'g'}`}>
                    {selectedStaff.urgency}
                  </span>
                </div>

                <div style={{ marginBottom: '14px' }}>
                  <h4 style={{ fontSize: '14px', fontWeight: 700, color: 'var(--t1)', marginBottom: '4px' }}>
                    {selectedStaff.title}
                  </h4>
                  <div style={{ fontSize: '11.5px', color: 'var(--t3)', marginBottom: '8px' }}>
                    Oleh: <strong>{selectedStaff.name}</strong> ({selectedStaff.role}) · Unit: <strong>{selectedStaff.unit}</strong> ({selectedStaff.shift})
                  </div>

                  <div style={{ fontSize: '12.5px', color: 'var(--t2)', lineHeight: '1.5', background: 'var(--srf2)', padding: '10px 12px', borderRadius: 'var(--r8)', border: '1px solid var(--line)' }}>
                    "{selectedStaff.body}"
                  </div>
                </div>

                {/* DISPOSISI MANAJEMEN */}
                <div style={{ background: 'var(--green-s)', border: '1px solid var(--green-m)', borderRadius: 'var(--r8)', padding: '12px', marginBottom: '14px' }}>
                  <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--green)', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span className="ic s">task_alt</span> Status Tindak Lanjut Manajemen &amp; Komite
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--t1)', lineHeight: '1.4' }}>
                    {selectedStaff.managementResponse || 'Dalam proses koordinasi komite terkait.'}
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--t3)', marginTop: '6px' }}>
                    Status: <strong>{selectedStaff.status}</strong>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    className="btn pri sm"
                    style={{ flex: 1, justifyContent: 'center', background: 'var(--green)' }}
                    disabled={isReadOnly || busy === 'forward' || ['Eskalasi', 'Selesai', 'Ditutup'].includes(selectedStaff.status)}
                    onClick={handleForwardStaff}>
                    <span className="ic s">forward_to_inbox</span> Teruskan ke Komite Mutu
                  </button>
                  <button
                    className="btn ghost sm"
                    onClick={() => handleUpvoteStaffIssue(selectedStaff.id)}>
                    <span className="ic s">thumb_up</span> {selectedStaff.hasUpvoted ? 'Didukung' : 'Dukung'} ({selectedStaff.upvotes})
                  </button>
                </div>

                {renderSourceTasks(
                  { feedbackId: selectedStaff.id },
                  { title: `Tindak lanjut: ${selectedStaff.category}`, departmentId: findIdByName(departmentOptions, selectedStaff.unit), sourceLabel: `Masukan staf · ${selectedStaff.category} · ${selectedStaff.unit}` },
                  closedReason(selectedStaff.statusCode),
                )}
              </div>
            ) : (
              <div className="card" style={{ padding: '30px', textAlign: 'center', color: 'var(--t3)' }}>
                Pilih aspirasi untuk detail &amp; tindak lanjut.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════════ */}
      {/* ── TAB 3: MATRIKS KORELASI LAYANAN 360° (DUAL-LENS CORRELATION) ── */}
      {/* ══════════════════════════════════════════════════════════════════════════ */}
      {activeSubTab === 'matrix' && (
        <MatrixPanel
          data={matrix} state={matrixState} error={matrixError} days={matrixDays} onDays={setMatrixDays}
          canReview={!isReadOnly} busyKey={matrixBusy} onReview={handleReviewCorrelation} onOpen={handleOpenEvidence}
          showDismissed={showDismissed} onShowDismissed={setShowDismissed}
          dispatched={dispatched} onReport={(list) => setReportItems(list.map(toReportTheme))} onOpenHistory={onOpenHistory}
          renderTasks={(item) => renderSourceTasks(
            { correlationKey: item.key },
            { title: `Tindak lanjut: ${item.vocCategory}`, departmentId: item.departmentId, sourceLabel: `Korelasi 360° · ${item.vocCategory} ↔ ${item.voeCategory} · ${item.department}` },
          )}
        />
      )}

      {/* ── TAB: KOTAK MASUK WHATSAPP ── */}
      {activeSubTab === 'whatsapp' && !isReadOnly && active && (
        <WhatsappInbox
          departments={departmentOptions} categories={patientCategoryOptions} showName={showName} showPhone={showPhone}
          onToast={showToast} onUnhandled={setWaUnhandled} onConverted={reload}
          onOpenFeedback={(id) => handleOpenEvidence('patient', id)}
        />
      )}

      {/* ── TAB: TUGAS TINDAK LANJUT ── */}
      {activeSubTab === 'tasks' && (
        <TaskPanel
          departments={departmentOptions} canManage={!isReadOnly} version={taskVersion}
          onEdit={(task) => setTaskForm({ task })} onOpenSource={handleOpenTaskSource} onChanged={handleTaskStatusChanged}
        />
      )}
      {reportItems && <CorrelationReportModal items={reportItems} onClose={() => setReportItems(null)} onSubmit={handleSubmitReport} />}
      {taskForm && (
        <TaskFormModal {...taskForm} departments={departmentOptions} onClose={() => setTaskForm(null)} onSaved={handleTaskSaved} />
      )}

      {/* ══════════════════════════════════════════════════════════════════════════ */}
      {/* ── TAB 4: SENTIMEN & ANALYTICS ── */}
      {/* ══════════════════════════════════════════════════════════════════════════ */}
      {activeSubTab === 'analytics' && (
        <AnalyticsPanel data={analytics} state={analyticsState} error={analyticsError} days={analyticsDays} onDays={setAnalyticsDays} />
      )}

      {/* ══════════════════════════════════════════════════════════════════════════ */}
      {/* ── MODAL 1: INPUT SUARA PASIEN MANUAL OLEH HUMAS ── */}
      {/* ══════════════════════════════════════════════════════════════════════════ */}
      {isManualPatientModalOpen && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(15,23,42,0.6)',
          backdropFilter: 'blur(4px)',
          zIndex: 1000,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '20px'
        }}>
          <div style={{
            background: 'var(--srf)',
            borderRadius: 'var(--r16)',
            width: '100%',
            maxWidth: '580px',
            boxShadow: 'var(--sh2)',
            border: '1px solid var(--line)',
            overflow: 'hidden',
            animation: 'fadeup-demo .2s ease'
          }}>
            <div style={{ padding: '16px 20px', background: 'var(--blue-s)', borderBottom: '1px solid var(--blue-m)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span className="ic l" style={{ color: 'var(--blue)' }}>add_call</span>
                <div>
                  <h3 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--blue)' }}>Input Suara Pasien Manual</h3>
                  <div style={{ fontSize: '11.5px', color: 'var(--t2)' }}>Untuk data offline (telepon CS, tatap muka front desk, kotak saran, WhatsApp CS)</div>
                </div>
              </div>
              <button className="btn ghost xs ico" onClick={() => setIsManualPatientModalOpen(false)}>✕</button>
            </div>

            <form onSubmit={handleSaveManualPatientFeedback} style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px', maxHeight: '80vh', overflowY: 'auto' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>Nama Pasien</label>
                  <input
                    type="text"
                    required
                    placeholder="Nama lengkap"
                    value={manualName}
                    onChange={(e) => setManualName(e.target.value)}
                    style={{ width: '100%', padding: '7px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12.5px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>Nomor Rekam Medis (RM)</label>
                  <input
                    type="text"
                    placeholder="No. RM"
                    value={manualRm}
                    onChange={(e) => setManualRm(e.target.value)}
                    style={{ width: '100%', padding: '7px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12.5px' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>Nomor Kontak Pasien</label>
                  <input
                    type="text"
                    placeholder="WhatsApp/Telepon"
                    value={manualPhone}
                    onChange={(e) => setManualPhone(e.target.value)}
                    style={{ width: '100%', padding: '7px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12.5px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>Saluran Penerimaan</label>
                  <select
                    value={manualChannel}
                    onChange={(e) => setManualChannel(e.target.value)}
                    style={{ width: '100%', padding: '7px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12.5px', background: 'var(--srf)' }}>
                    <option value="Telepon Langsung ke CS / Humas">📞 Telepon Langsung ke CS</option>
                    <option value="Tatap Muka di Meja Informasi / CS">🏢 Tatap Muka Front Desk</option>
                    <option value="Kotak Saran Fisik Ruangan">📬 Kotak Saran Fisik</option>
                    <option value="WhatsApp Personal Humas">💬 WhatsApp CS</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>Unit Layanan Terkait</label>
                  <select
                    value={manualDept}
                    onChange={(e) => setManualDept(e.target.value)}
                    style={{ width: '100%', padding: '7px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12.5px', background: 'var(--srf)' }}>
                    <option value="">— Pilih unit —</option>
                    {departmentOptions.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>Tingkat Sentimen Pasien</label>
                  <select
                    value={manualSentiment}
                    onChange={(e) => setManualSentiment(e.target.value)}
                    style={{ width: '100%', padding: '7px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12.5px', background: 'var(--srf)' }}>
                    <option value="Kritis">🔴 Kritis (Potensi Krisis / Komplain Berat)</option>
                    <option value="Negatif">🟠 Negatif (Keluhan Biasa)</option>
                    <option value="Netral">🔵 Netral (Pertanyaan & Saran)</option>
                    <option value="Positif">🟢 Positif (Apresiasi / Pujian Layanan)</option>
                  </select>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>Kategori Keluhan</label>
                <select
                  value={manualCategory}
                  onChange={(e) => setManualCategory(e.target.value)}
                  style={{ width: '100%', padding: '7px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12.5px', background: 'var(--srf)' }}>
                  <option value="">— Pilih kategori —</option>
                  {patientCategoryOptions.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>Isi Keluhan Pasien *</label>
                <textarea
                  rows="3"
                  required
                  placeholder="Tuliskan isi keluhan atau saran pasien..."
                  value={manualBody}
                  onChange={(e) => setManualBody(e.target.value)}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12.5px' }}
                ></textarea>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>Dicatat oleh</label>
                <input
                  type="text"
                  value={manualRecorder}
                  onChange={(e) => setManualRecorder(e.target.value)}
                  style={{ width: '100%', padding: '7px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12px' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', paddingTop: '10px', borderTop: '1px solid var(--line)' }}>
                <button type="button" className="btn ghost" onClick={() => setIsManualPatientModalOpen(false)}>Batal</button>
                <button type="submit" className="btn pri">
                  <span className="ic s">save</span> Simpan ke Suara Pasien
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL 2: IMPOR GOOGLE SPREADSHEET & MICROSOFT EXCEL ── */}
      <ImportModal
        open={!!importModal}
        initialSource={importModal?.source}
        initialDomain={importModal?.domain}
        onClose={() => setImportModal(null)}
        onDone={(r) => { reload(); showToast(`✅ ${r.imported} data berhasil diimpor.`); onLogActivity?.({ type: 'import', module: 'Voice & Feedback', sourceTab: 'radar', title: `Impor ${r.imported} Data`, description: 'Data dari berkas atau Google Spreadsheet masuk ke database.', target: 'Database Policare', channel: 'Impor' }); }}
        showError={showError}
      />

      {/* ══════════════════════════════════════════════════════════════════════════ */}
      {/* ── MODAL 3: TULIS MASUKAN INTERNAL NAKES / STAF ── */}
      {/* ══════════════════════════════════════════════════════════════════════════ */}
      {isStaffInputModalOpen && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(15,23,42,0.6)',
          backdropFilter: 'blur(4px)',
          zIndex: 1000,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '20px'
        }}>
          <div style={{
            background: 'var(--srf)',
            borderRadius: 'var(--r16)',
            width: '100%',
            maxWidth: '580px',
            boxShadow: 'var(--sh2)',
            border: '1px solid var(--line)',
            overflow: 'hidden',
            animation: 'fadeup-demo .2s ease'
          }}>
            <div style={{ padding: '16px 20px', background: 'var(--green-s)', borderBottom: '1px solid var(--green-m)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span className="ic l" style={{ color: 'var(--green)' }}>post_add</span>
                <div>
                  <h3 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--green)' }}>Sampaikan Aspirasi &amp; Masukan Internal Nakes</h3>
                  <div style={{ fontSize: '11px', color: 'var(--t2)' }}>Wadah aspirasi Dokter, Bidan, Perawat &amp; Staf untuk perbaikan alur kerja &amp; sarana RS</div>
                </div>
              </div>
              <button className="btn ghost xs ico" onClick={() => setIsStaffInputModalOpen(false)}>✕</button>
            </div>

            <form onSubmit={handleSaveStaffFeedback} style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px', maxHeight: '80vh', overflowY: 'auto' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 12px', borderRadius: 'var(--r8)', background: 'var(--srf2)', border: '1px solid var(--line)' }}>
                <input
                  type="checkbox"
                  id="staff-anon-check"
                  checked={staffIsAnonymous}
                  onChange={(e) => setStaffIsAnonymous(e.target.checked)}
                />
                <label htmlFor="staff-anon-check" style={{ fontSize: '12px', fontWeight: 600, color: 'var(--t1)', cursor: 'pointer' }}>
                  🔒 Kirim Masukan Secara Anonim (Identitas nakes dirahasiakan)
                </label>
              </div>

              {!staffIsAnonymous && (
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>Nama &amp; Gelar Staf / Nakes</label>
                  <input
                    type="text"
                    placeholder="Contoh: dr. Supriyadi, Sp.B / Bidan Sri Wahyuni, S.ST"
                    value={staffName}
                    onChange={(e) => setStaffName(e.target.value)}
                    style={{ width: '100%', padding: '7px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12.5px' }}
                  />
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>Profesi / Role</label>
                  <select
                    value={staffRole}
                    onChange={(e) => setStaffRole(e.target.value)}
                    style={{ width: '100%', padding: '7px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12px', background: 'var(--srf)' }}>
                    <option value="Dokter Spesialis">Dokter Spesialis</option>
                    <option value="Dokter Umum">Dokter Umum</option>
                    <option value="Bidan">Bidan</option>
                    <option value="Perawat">Perawat</option>
                    <option value="Apoteker / Farmasi">Apoteker / Farmasi</option>
                    <option value="Staf Admisi & Billing">Staf Admisi &amp; Billing</option>
                    <option value="Laboratorium & Penunjang">Laboratorium &amp; Penunjang</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>Unit / Ruangan</label>
                  <select
                    value={staffUnit}
                    onChange={(e) => setStaffUnit(e.target.value)}
                    style={{ width: '100%', padding: '7px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12px', background: 'var(--srf)' }}>
                    <option value="">— Pilih unit —</option>
                    {departmentOptions.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>Shift Kerja</label>
                  <select
                    value={staffShift}
                    onChange={(e) => setStaffShift(e.target.value)}
                    style={{ width: '100%', padding: '7px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12px', background: 'var(--srf)' }}>
                    <option value="Shift Pagi (07:00-14:00)">Shift Pagi</option>
                    <option value="Shift Siang (14:00-21:00)">Shift Siang</option>
                    <option value="Shift Malam (21:00-07:00)">Shift Malam</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>Kategori Masukan</label>
                  <select
                    value={staffCategory}
                    onChange={(e) => setStaffCategory(e.target.value)}
                    style={{ width: '100%', padding: '7px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12.5px', background: 'var(--srf)' }}>
                    <option value="">— Pilih kategori —</option>
                    {staffCategoryOptions.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>Tingkat Urgensi</label>
                  <select
                    value={staffUrgency}
                    onChange={(e) => setStaffUrgency(e.target.value)}
                    style={{ width: '100%', padding: '7px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12.5px', background: 'var(--srf)' }}>
                    <option value="Tinggi">🔴 Tinggi (Menghambat Alur Pasien / Urgent)</option>
                    <option value="Sedang">🟡 Sedang (Perlu Perbaikan Bertahap)</option>
                    <option value="Inovasi">🟢 Inovasi / Usulan Peningkatan Mutu</option>
                  </select>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>Judul Pokok Masukan *</label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Stok benang bedah Vicryl 3-0 sering terlambat di OK"
                  value={staffTitle}
                  onChange={(e) => setStaffTitle(e.target.value)}
                  style={{ width: '100%', padding: '7px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12.5px' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>Uraian Detail &amp; Usulan Solusi *</label>
                <textarea
                  rows="3"
                  required
                  placeholder="Jelaskan kendala di lapangan dan saran solusi yang diharapkan dari manajemen..."
                  value={staffBody}
                  onChange={(e) => setStaffBody(e.target.value)}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12.5px' }}
                ></textarea>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', paddingTop: '10px', borderTop: '1px solid var(--line)' }}>
                <button type="button" className="btn ghost" onClick={() => setIsStaffInputModalOpen(false)}>Batal</button>
                <button type="submit" className="btn pri" style={{ background: 'var(--green)' }}>
                  <span className="ic s">send</span> Kirim Masukan Nakes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}