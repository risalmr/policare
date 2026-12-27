import { useState } from 'react';

/* ─────────────────────────────────────────────────────────────────────────────
 *  CorrelationReport.jsx: laporan korelasi 360° (pilih beberapa tema, cetak/PDF, WhatsApp)
 *
 *  Asal tampilan dan alur: repo risalmr/policare, commit b5560fa (1 Des 2026), karya author repo tersebut.
 *  Penyesuaian: isi laporan dari data korelasi di database (bukan contoh), dan layar tidak mengaku mengirim
 *  sesuatu yang belum bisa dikirim sistem.
 * ─────────────────────────────────────────────────────────────────────────────*/

// Keluhan ditulis bebas oleh orang luar, jadi SEMUA isi wajib di-escape sebelum masuk HTML laporan.
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uniq = (list) => [...new Set(list.filter(Boolean))];

/** Ubah satu korelasi dari server menjadi bentuk "tema" yang dipakai laporan. */
export function toReportTheme(item) {
  const b = item.breakdown;
  const same = item.vocCategory === item.voeCategory;
  const [voc] = item.voc.evidence;
  const [voe] = item.voe.evidence;
  return {
    id: item.key,
    title: same ? item.vocCategory : `${item.vocCategory} ↔ ${item.voeCategory}`,
    unit: item.department,
    strength: `${item.strengthLabel} (${item.score}%)`,
    strengthReason: `Skor ${item.score}% dihitung dari kesamaan kategori, kesamaan unit, kedekatan waktu, dan frekuensi antara keluhan pasien dan masukan staf.`,
    strengthFactors: [
      `Kesamaan kategori: ${b.category} dari 40 (keterkaitan ${Math.round(b.categoryAffinity * 100)}%)`,
      `Kesamaan unit: ${b.department} dari 30 (${item.department})`,
      `Kedekatan waktu: ${b.time} dari 15 (selisih ${b.gapDays} hari)`,
      `Frekuensi pola: ${b.frequency} dari 15 (${item.voc.count} keluhan, ${item.voe.count} masukan staf)`,
    ],
    vocTitle: `${item.voc.count} keluhan, ${item.voc.open} masih terbuka`,
    vocBody: voc?.excerpt || '-',
    vocSource: uniq(item.voc.evidence.map((e) => e.channel)).join(', ') || '-',
    voeTitle: `${item.voe.count} masukan, ${item.voe.upvotes} dukungan sejawat`,
    voeBody: voe?.excerpt || '-',
    voeStatus: voe?.status || '-',
    // Belum ada AI/rekomendasi otomatis: yang tampil adalah catatan peninjau, atau keterangan bahwa belum diisi.
    recommendation: item.review.note || 'Belum diisi oleh peninjau.',
  };
}

const waText = (items, recipient, note) =>
  `*LAPORAN TINDAK LANJUT AKAR MASALAH (POLICARE 360°)*\n` +
  `Kepada Yth: *${recipient}*\n` +
  `Cakupan: *${items.length > 1 ? `Laporan Lengkap (${items.length} Tema)` : items[0].title}*\n\n` +
  // Tanpa kutipan keluhan: teksnya bisa memuat identitas pasien dan WhatsApp berada di luar sistem rumah sakit.
  items.map((t, i) => `${i + 1}. *${t.title}* (${t.unit} · ${t.strength})\n   • Pasien & Publik: ${t.vocTitle}\n   • Internal Staf & Tim Medis: ${t.voeTitle}`).join('\n\n') +
  (note ? `\n\n📝 *Catatan:* ${note}` : '') +
  `\n\n_(Lampirkan dokumen PDF laporan)_`;

/** Buka halaman laporan siap cetak. Mengembalikan false bila pop-up diblokir browser. */
export function openCorrelationReport({ items, recipient, note, mode, days, sentiment }) {
  const win = window.open('', '_blank', 'width=860,height=920');
  if (!win) return false;
  const today = new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Makassar' });
  const isBulk = items.length > 1;
  const title = isBulk ? `Laporan Terpadu Analisis Korelasi & Sentimen (${items.length} Tema)` : `Laporan Korelasi 360 - ${items[0].title}`;
  const blocks = items.map((t, i) => `
      <div class="topic-block">
        <div class="topic-head">
          <div>
            <h2>${isBulk ? `${i + 1}. ` : ''}${esc(t.title)}</h2>
            <div class="meta"><strong>Unit Terkait:</strong> ${esc(t.unit)}</div>
          </div>
          <div class="badge">${esc(t.strength)}</div>
        </div>
        <div class="grid">
          <div class="voc">
            <h4 style="color:#991b1b;">Sisi Pasien &amp; Publik: ${esc(t.vocTitle)}</h4>
            <p style="font-size:12px; margin:0 0 6px;">"${esc(t.vocBody)}"</p>
            <div style="font-size:11px; color:#b91c1c;"><strong>Sumber:</strong> ${esc(t.vocSource)}</div>
          </div>
          <div class="voe">
            <h4 style="color:#166534;">Sisi Internal Staf &amp; Tim Medis: ${esc(t.voeTitle)}</h4>
            <p style="font-size:12px; margin:0 0 6px;">"${esc(t.voeBody)}"</p>
            <div style="font-size:11px; color:#15803d;"><strong>Status:</strong> ${esc(t.voeStatus)}</div>
          </div>
        </div>
        <div class="rec">
          <h4 style="color:#1D4ED8;">Rekomendasi Solusi Terpadu</h4>
          <p style="font-size:12px; margin:0;">${esc(t.recommendation)}</p>
        </div>
      </div>`).join('');
  const bar = mode === 'pdf'
    ? `<div class="bar"><span>1. Simpan sebagai PDF. 2. Buka WhatsApp, pilih penerima, lalu lampirkan PDF-nya.</span>
        <span><button onclick="window.print()">Simpan PDF</button> <a target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(waText(items, recipient, note))}">Buka WhatsApp</a></span></div>`
    : '';

  win.document.write(`<!DOCTYPE html>
      <html lang="id">
      <head>
        <meta charset="utf-8" />
        <title>${esc(title)}</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0f172a; padding: 30px; line-height: 1.5; }
          .header { border-bottom: 2px solid #1D4ED8; padding-bottom: 12px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: flex-end; }
          .brand { font-size: 18px; font-weight: 800; color: #1D4ED8; }
          .sub { font-size: 12px; color: #475569; }
          .doc-meta { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 14px; font-size: 12px; margin-bottom: 16px; display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
          .sentiment-box { background: #eef2ff; border: 1px solid #c7d2fe; border-radius: 8px; padding: 12px 14px; margin-bottom: 18px; font-size: 12px; }
          .topic-block { border: 1px solid #cbd5e1; border-radius: 10px; padding: 16px; margin-bottom: 16px; page-break-inside: avoid; }
          .topic-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; margin-bottom: 10px; border-bottom: 1px solid #e2e8f0; padding-bottom: 8px; }
          .badge { display: inline-block; padding: 4px 10px; border-radius: 6px; font-size: 11px; font-weight: 700; background: #DBEAFE; color: #1D4ED8; white-space: nowrap; }
          .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 10px; }
          .voc { background: #fef2f2; border: 1px solid #fecaca; border-radius: 8px; padding: 10px 12px; }
          .voe { background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; padding: 10px 12px; }
          .rec { background: #f8fafc; border-left: 4px solid #1D4ED8; padding: 10px 12px; border-radius: 6px; }
          .card-box { border: 1px solid #cbd5e1; border-radius: 10px; padding: 12px 14px; margin-bottom: 14px; }
          h2 { font-size: 14.5px; margin: 0 0 2px; color: #1e1b4b; }
          h4 { font-size: 11.5px; margin: 0 0 5px; text-transform: uppercase; letter-spacing: .04em; }
          .meta { font-size: 11.5px; color: #475569; }
          .footer { margin-top: 24px; display: flex; justify-content: space-between; font-size: 11px; color: #64748b; border-top: 1px dashed #cbd5e1; padding-top: 10px; }
          @media print { body { padding: 14px; } }
          .bar { background: #0f172a; color: #fff; border-radius: 8px; padding: 10px 14px; margin-bottom: 18px; font-size: 12px; display: flex; gap: 12px; align-items: center; justify-content: space-between; flex-wrap: wrap; }
          .bar a, .bar button { background: #059669; color: #fff; border: 0; border-radius: 6px; padding: 7px 12px; font: 700 12px sans-serif; text-decoration: none; cursor: pointer; }
          .bar button { background: #1D4ED8; }
          @media print { .bar { display: none; } }
        </style>
      </head>
      <body>
        ${bar}
        <div class="header">
          <div>
            <div class="brand">POLICARE · ANALISIS KORELASI &amp; SENTIMEN 360°</div>
            <div class="sub">RSUD Daya Kota Makassar: Laporan Tindak Lanjut Akar Masalah</div>
          </div>
          <div class="badge">${isBulk ? `LAPORAN LENGKAP (${items.length} TEMA)` : esc(items[0].strength)}</div>
        </div>
        <div class="doc-meta">
          <div><strong>Ditujukan Kepada:</strong> ${esc(recipient)}</div>
          <div><strong>Tanggal:</strong> ${today}</div>
          <div><strong>Cakupan:</strong> ${items.length} Topik Korelasi, ${days} hari terakhir</div>
        </div>
        ${isBulk && sentiment ? `<div class="sentiment-box"><strong>Ringkasan Sentimen Layanan:</strong> ${esc(sentiment)}</div>` : ''}
        ${blocks}
        ${note ? `<div class="card-box"><h4>Catatan Disposisi Tambahan</h4><p style="font-size:12px; margin:0; white-space:pre-wrap;">${esc(note)}</p></div>` : ''}
        <div class="footer">
          <div>Disusun dari data Policare. Korelasi adalah indikasi untuk ditinjau, bukan bukti sebab-akibat.</div>
          <div>${mode === 'pdf' ? 'Simpan sebagai PDF untuk dikirim via WhatsApp' : 'Arsip Cetak'}</div>
        </div>
        <script>window.onload = function () { setTimeout(function () { window.print(); }, 250); };</script>
      </body>
      </html>`);
  win.document.close();
  return true;
}

/** Bilah "Pilih Semua" + "Teruskan Terpilih / Semua Laporan (Bulk)". */
export function CorrelationBulkBar({ pendingIds, selectedIds, onToggleAll, onOpen, canManage }) {
  const none = pendingIds.length === 0;
  const count = selectedIds.length;
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', background: 'var(--srf)', border: '1px solid var(--line)', borderRadius: 'var(--r12)', padding: '12px 16px' }}>
      <div>
        <h4 style={{ margin: 0, fontSize: '14.5px', fontWeight: 700, color: 'var(--t1)' }}>
          Peta Korelasi Akar Masalah (Pasien &amp; Publik ↔ Internal Staf &amp; Tim Medis)
        </h4>
        <div style={{ fontSize: '11.5px', color: 'var(--t3)' }}>
          Tindak lanjuti <strong>per card/tema</strong> atau centang beberapa tema untuk diteruskan sekaligus (<strong>Bulk / Laporan Lengkap</strong>)
        </div>
      </div>
      {canManage && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 600, color: none ? 'var(--t3)' : 'var(--t2)', cursor: none ? 'not-allowed' : 'pointer', padding: '6px 10px', borderRadius: 'var(--r8)', background: 'var(--srf2)', border: '1px solid var(--line)', opacity: none ? 0.6 : 1 }}>
            <input type="checkbox" disabled={none} checked={!none && count === pendingIds.length} onChange={onToggleAll} />
            Pilih Semua ({pendingIds.length})
          </label>
          <button type="button" className="btn pri sm" disabled={none} onClick={onOpen}
            style={{ background: none ? '#94a3b8' : '#059669', cursor: none ? 'not-allowed' : 'pointer' }}>
            <span className="ic s">{none ? 'check_circle' : 'library_books'}</span>
            {none ? 'Tidak Ada Laporan Tersisa' : count > 0 ? `Teruskan Terpilih (${count} Tema)` : `Teruskan Semua Laporan (Bulk · ${pendingIds.length})`}
          </button>
        </div>
      )}
    </div>
  );
}

/** Lencana kekuatan korelasi; sorot atau klik untuk melihat alasan skornya. */
export function StrengthBadge({ theme, badgeClass }) {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ position: 'relative', display: 'inline-block' }} onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button type="button" className={`bdg ${badgeClass}`} onClick={() => setOpen(true)} onBlur={() => setOpen(false)}
        style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 700 }}
        title="Sorot atau klik untuk lihat alasan skor korelasi">
        {theme.strength}
        <span className="ic s" style={{ fontSize: '13px', opacity: 0.8 }}>info</span>
      </button>
      {open && (
        <div style={{ position: 'absolute', right: 0, top: '100%', width: '320px', maxWidth: '85vw', background: '#0f172a', color: '#f8fafc', borderRadius: '10px', padding: '12px 14px', boxShadow: '0 12px 28px rgba(15,23,42,0.28)', zIndex: 60, fontSize: '11.5px', lineHeight: 1.45, textAlign: 'left' }}>
          <div style={{ fontWeight: 700, color: '#6ee7b7', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '5px' }}>
            <span className="ic s" style={{ fontSize: '14px' }}>analytics</span>
            Mengapa {theme.strength}?
          </div>
          <div style={{ color: '#e2e8f0', marginBottom: '8px' }}>{theme.strengthReason}</div>
          <ul style={{ margin: 0, paddingLeft: '16px', display: 'flex', flexDirection: 'column', gap: '3px', color: '#cbd5e1' }}>
            {theme.strengthFactors.map((f) => <li key={f}>{f}</li>)}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Formulir "Tindak Lanjuti Akar Masalah" untuk satu atau beberapa tema. */
export function CorrelationReportModal({ items, onClose, onSubmit }) {
  const [recipient, setRecipient] = useState('Komite Mutu (KMKP)');
  // 'print' | 'whatsapp_pdf' | 'system'. Bawaan "print" karena jalur sistem internal belum tersedia.
  const [channel, setChannel] = useState('print');
  const [note, setNote] = useState('');
  const submit = (e) => {
    e.preventDefault();
    onSubmit({ items, recipient, channel, note: note.trim() });
  };
  return (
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
        maxWidth: '640px',
        boxShadow: 'var(--sh2)',
        border: '1px solid var(--line)',
        overflow: 'hidden',
        animation: 'fadeup-demo .2s ease'
      }}>
        <div style={{ padding: '16px 20px', background: '#EEF2FF', borderBottom: '1px solid #C7D2FE', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span className="ic l" style={{ color: '#1D4ED8' }}>assignment_turned_in</span>
            <div>
              <h3 style={{ fontSize: '15px', fontWeight: 700, color: '#3730A3' }}>
                {items.length > 1
                  ? `Disposisi Laporan Terpadu (Bulk · ${items.length} Tema)`
                  : 'Tindak Lanjuti Akar Masalah (Laporan / Card)'}
              </h3>
              <div style={{ fontSize: '11px', color: '#4338CA' }}>
                {items.length > 1
                  ? 'Seluruh tema terpilih digabungkan menjadi 1 dokumen laporan / PDF lengkap'
                  : 'Teruskan temuan korelasi 360° ke Pimpinan atau Komite Mutu'}
              </div>
            </div>
          </div>
          <button className="btn ghost xs ico" onClick={() => onClose()}>✕</button>
        </div>

        <form onSubmit={submit} style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px', maxHeight: '82vh', overflowY: 'auto' }}>
          {/* PREVIEW SINGLE OR BULK */}
          {items.length === 1 ? (
            <div style={{ background: 'var(--srf2)', border: '1px solid var(--line)', borderRadius: 'var(--r10)', padding: '12px 14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#1D4ED8' }}>{items[0].title}</span>
                <span className="bdg g" style={{ fontSize: '10.5px' }}>{items[0].strength}</span>
              </div>
              <div style={{ fontSize: '11.5px', color: 'var(--t3)', marginBottom: '8px' }}>
                Unit: <strong>{items[0].unit}</strong>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '11px' }}>
                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '6px', padding: '8px', color: '#7f1d1d' }}>
                  <strong>Pasien &amp; Publik:</strong> {items[0].vocBody}
                </div>
                <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '6px', padding: '8px', color: '#14532d' }}>
                  <strong>Internal Staf &amp; Tim Medis:</strong> {items[0].voeBody}
                </div>
              </div>
              <div style={{ marginTop: '8px', fontSize: '11.5px', color: 'var(--t1)' }}>
                💡 <strong>Solusi Terpadu:</strong> {items[0].recommendation}
              </div>
            </div>
          ) : (
            <div style={{ background: 'var(--srf2)', border: '1px solid var(--line)', borderRadius: 'var(--r10)', padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#1D4ED8' }}>
                  📦 Daftar Tema dalam Laporan Lengkap ({items.length} Item)
                </span>
                <span className="bdg b" style={{ fontSize: '10.5px' }}>Termasuk Ringkasan Sentimen</span>
              </div>
              {items.map((item, idx) => (
                <div key={item.id} style={{ background: '#fff', border: '1px solid var(--line)', borderRadius: '8px', padding: '8px 10px', fontSize: '11.5px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontWeight: 700, color: 'var(--t1)' }}>
                    <span>{idx + 1}. {item.title}</span>
                    <span style={{ fontSize: '10.5px', color: '#059669' }}>{item.strength}</span>
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--t3)', marginTop: '2px' }}>
                    Unit: {item.unit} · Solusi: {item.recommendation}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* PENERIMA DISPOSISI */}
          <div>
            <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '6px' }}>Tujuan Tindak Lanjut</label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              {[
                { value: 'Komite Mutu (KMKP)', icon: 'verified_user', desc: 'Audit mutu & keselamatan pasien' },
                { value: 'Direktur Utama / Pimpinan RS', icon: 'account_balance', desc: 'Keputusan strategis & anggaran' }
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setRecipient(opt.value)}
                  style={{
                    textAlign: 'left',
                    padding: '10px 12px',
                    borderRadius: 'var(--r8)',
                    border: `1.5px solid ${recipient === opt.value ? '#1D4ED8' : 'var(--line)'}`,
                    background: recipient === opt.value ? '#EEF2FF' : 'var(--srf)',
                    cursor: 'pointer'
                  }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 700, color: recipient === opt.value ? '#3730A3' : 'var(--t1)' }}>
                    <span className="ic s">{opt.icon}</span> {opt.value}
                  </div>
                  <div style={{ fontSize: '10.5px', color: 'var(--t3)', marginTop: '2px' }}>{opt.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* KANAL PENGIRIMAN */}
          <div>
            <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '6px' }}>Kanal Pengiriman Laporan</label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <label style={{
                display: 'flex', alignItems: 'flex-start', gap: '10px', padding: '10px 12px',
                borderRadius: 'var(--r8)', border: `1.5px solid ${channel === 'system' ? '#1D4ED8' : 'var(--line)'}`,
                background: channel === 'system' ? '#F5F3FF' : 'var(--srf)', cursor: 'pointer'
              }}>
                <input
                  type="radio"
                  name="corr-channel"
                  checked={channel === 'system'}
                  onChange={() => setChannel('system')}
                  style={{ marginTop: '3px' }}
                />
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--t1)' }}>
                    🖥️ Kirim via Sistem Internal Policare
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--t3)' }}>
                    Belum tersedia: laporan hanya ditandai di layar ini dan {recipient} tidak menerima apa pun. Untuk penugasan resmi, konfirmasi korelasi lalu gunakan “Buat tugas tindak lanjut”.
                  </div>
                </div>
              </label>

              <label style={{
                display: 'flex', alignItems: 'flex-start', gap: '10px', padding: '10px 12px',
                borderRadius: 'var(--r8)', border: `1.5px solid ${channel === 'whatsapp_pdf' ? '#059669' : 'var(--line)'}`,
                background: channel === 'whatsapp_pdf' ? '#ECFDF5' : 'var(--srf)', cursor: 'pointer'
              }}>
                <input
                  type="radio"
                  name="corr-channel"
                  checked={channel === 'whatsapp_pdf'}
                  onChange={() => setChannel('whatsapp_pdf')}
                  style={{ marginTop: '3px' }}
                />
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--t1)' }}>
                    📄 Kirim PDF via WhatsApp
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--t3)' }}>
                    Cocok jika {recipient} belum memiliki user sistem: cetak/simpan {items.length > 1 ? `1 PDF lengkap berisi ${items.length} tema` : 'laporan PDF'}, lalu buka WhatsApp lewat tombol di halaman laporan. Pesan berisi ringkasan angka tanpa kutipan keluhan; PDF dilampirkan sendiri.
                  </div>
                </div>
              </label>

              <label style={{
                display: 'flex', alignItems: 'flex-start', gap: '10px', padding: '10px 12px',
                borderRadius: 'var(--r8)', border: `1.5px solid ${channel === 'print' ? '#0284c7' : 'var(--line)'}`,
                background: channel === 'print' ? '#F0F9FF' : 'var(--srf)', cursor: 'pointer'
              }}>
                <input
                  type="radio"
                  name="corr-channel"
                  checked={channel === 'print'}
                  onChange={() => setChannel('print')}
                  style={{ marginTop: '3px' }}
                />
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--t1)' }}>
                    🖨️ Print / Cetak Card Laporan Fisik
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--t3)' }}>
                    Membuka format cetak resmi untuk diserahkan sebagai berkas fisik.
                  </div>
                </div>
              </label>
            </div>
          </div>

          {/* CATATAN TAMBAHAN */}
          <div>
            <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>Catatan Tambahan (Opsional)</label>
            <textarea
              rows="2"
              placeholder="Tambahkan arahan atau konteks khusus untuk pimpinan / komite mutu..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
              style={{ width: '100%', padding: '8px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12px' }}
            ></textarea>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', paddingTop: '10px', borderTop: '1px solid var(--line)' }}>
            <button type="button" className="btn ghost" onClick={() => onClose()}>Batal</button>
            <button type="submit" className="btn pri" style={{ background: channel === 'whatsapp_pdf' ? '#059669' : '#1D4ED8' }}>
              <span className="ic s">
                {channel === 'print' ? 'print' : channel === 'whatsapp_pdf' ? 'picture_as_pdf' : 'send'}
              </span>
              {channel === 'print'
                ? (items.length > 1 ? `Cetak Laporan Lengkap (${items.length} Tema)` : 'Cetak Laporan Sekarang')
                : channel === 'whatsapp_pdf'
                  ? (items.length > 1 ? `Simpan PDF Lengkap & Buka WA` : 'Simpan PDF & Buka WhatsApp')
                  : `Tandai untuk ${recipient}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
