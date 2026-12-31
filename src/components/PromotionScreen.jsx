import { useCallback, useEffect, useRef, useState } from 'react';
import { promotionApi } from '../services/promotionApi';
import { ContentActionModal, DismissModal, IdeaModal, KIND, KindBadge, STATUS_BADGE, Studio } from './PromotionStudio';
import { Empty, ErrorBox, num, tanggal } from './SurveyShared';

/* ─────────────────────────────────────────────────────────────────────
 *  PromotionScreen.jsx — Studio Edukasi Medis & Promosi Layanan
 *
 *  Semua data dari server (/promotions). AI dan kanal media sosial belum tersambung:
 *  naskah ditulis petugas, diterbitkan manual, lalu hasilnya diisi dari statistik kanal.
 *  Yang menentukan tombol boleh tampil adalah `actions` dari server.
 * ─────────────────────────────────────────────────────────────────────*/

const PAGE_SIZE = 20;
const TABS = [
  ['ideas', 'Riset Ide Konten', 'lightbulb'], ['studio', 'Studio Naskah', 'edit_note'],
  ['calendar', 'Kalender & Distribusi', 'calendar_month'], ['analytics', 'Performa', 'insights'],
];
const STATUSES = [['', 'Semua Status'], ['DRAFT', 'Draf'], ['REVIEW', 'Menunggu Validasi'], ['SCHEDULED', 'Terjadwal'], ['PUBLISHED', 'Tayang'], ['CANCELLED', 'Dibatalkan']];
const URGENCY_BADGE = { URGENT: 'r', HIGH: 'a', NORMAL: 'b' };

export default function PromotionScreen({ active, accessLevel = 'ADMIN', showToast }) {
  const isReadOnly = accessLevel === 'VIEWER';
  const [tab, setTab] = useState('ideas');
  const [kind, setKind] = useState(''); // '' | EDUCATION | PROMOTION
  const [version, setVersion] = useState(0); // naik setelah penyimpanan, supaya semua daftar dimuat ulang
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState('');
  const [content, setContent] = useState(null); // konten yang dibuka di studio
  const [idea, setIdea] = useState(null); // ide asal untuk naskah baru
  const [draft, setDraft] = useState(0); // penanda naskah baru yang ke berapa
  const [modal, setModal] = useState(null);
  const dirty = useRef(false);
  const openSeq = useRef(0);

  useEffect(() => {
    if (!active) return undefined;
    let alive = true;
    promotionApi.list({ pageSize: 1 }).then(({ meta }) => { if (alive) { setSummary(meta.summary); setError(''); } }).catch((err) => alive && setError(err.message));
    return () => { alive = false; };
  }, [active, version]);

  const setDirty = useCallback((v) => { dirty.current = v; }, []);
  const mayLeave = () => !dirty.current || window.confirm('Naskah yang belum disimpan akan hilang. Lanjutkan?');
  const startNew = (from = null) => {
    if (!mayLeave()) return;
    openSeq.current += 1; dirty.current = false;
    setContent(null); setIdea(from); setDraft((n) => n + 1); setTab('studio');
  };
  const open = async (id) => {
    if (!mayLeave()) return;
    const seq = ++openSeq.current;
    try {
      const { data } = await promotionApi.detail(id);
      if (seq !== openSeq.current) return;
      dirty.current = false;
      setContent(data); setIdea(null); setTab('studio');
    } catch (err) {
      showToast?.('Gagal membuka', err.message, 'error');
    }
  };
  const saved = (data, message) => {
    setModal(null); setVersion((v) => v + 1);
    if (data) { openSeq.current += 1; dirty.current = false; setContent(data); setIdea(null); } // simpan ide: naskah yang sedang ditulis tidak disentuh
    showToast?.('Tersimpan', message, 'success');
  };

  // Hasil yang diisi dari tab Performa tidak boleh mengganti naskah lain yang sedang ditulis di studio.
  const actionDone = (data, message) => {
    if (content?.id === data.id) { saved(data, message); return; }
    setModal(null); setVersion((v) => v + 1);
    showToast?.('Tersimpan', message, 'success');
  };

  if (!active) return null;
  const n = (v) => (summary ? num(v) : '–');

  return (
    <div className="screen on" id="s-promotion">
      <div className="ph" style={{ flexWrap: 'wrap' }}>
        <div className="ph-text" style={{ flex: '1 1 300px' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: 'rgba(235,94,40,0.1)', color: '#c2410c', padding: '3px 10px', borderRadius: '20px', fontSize: '11px', fontWeight: 700, marginBottom: '6px' }}>
            <span className="ic s" style={{ fontSize: '14px' }}>campaign</span> KOMUNIKASI, EDUKASI &amp; PROMOSI RS
          </div>
          <h2>Studio Edukasi Medis &amp; Promosi Layanan</h2>
          <p>Kelola konten informasi &amp; edukasi kesehatan terpisah dari materi promosi layanan untuk menjaga kredibilitas medis.</p>
        </div>
        {!isReadOnly && (
          <div className="ph-act" style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button className="btn ghost" onClick={() => setModal({ type: 'idea' })}><span className="ic s">lightbulb</span>Catat Ide</button>
            <button className="btn pri" onClick={() => startNew()} style={{ background: '#c2410c' }}><span className="ic s">edit_note</span>Tulis Konten</button>
          </div>
        )}
      </div>

      {isReadOnly && (
        <div style={{ background: '#ecfdf5', border: '1.5px solid #a7f3d0', color: '#065f46', padding: '10px 16px', borderRadius: 'var(--r12)', fontSize: '12.5px', marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span className="ic s" style={{ color: '#059669', fontSize: '18px' }}>visibility</span>
          <div><strong>Mode Pantau:</strong> Anda dapat melihat ide, naskah, kalender, dan hasil konten. Penulisan dan penayangan dikelola oleh Bagian Promkes.</div>
        </div>
      )}
      {error && <ErrorBox message={error} onRetry={() => setVersion((v) => v + 1)} />}

      {/* PEMISAH EDUKASI DAN PROMOSI */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap', background: 'var(--srf)', padding: '12px 16px', borderRadius: '12px', border: '1px solid var(--line2)', marginBottom: '16px' }}>
        <div role="group" aria-label="Pilih jenis konten" style={{ display: 'inline-flex', flexWrap: 'wrap', background: 'var(--bg2)', padding: '3px', borderRadius: '8px' }}>
          {[['', '🌐 Semua Konten', summary?.total, 'var(--t1)'], ['EDUCATION', '📚 Informasi & Edukasi', summary?.education, KIND.EDUCATION.color], ['PROMOTION', '📢 Promosi Layanan', summary?.promotion, KIND.PROMOTION.color]].map(([id, label, count, color]) => (
            <button key={id} aria-pressed={kind === id} onClick={() => setKind(id)} style={{
              padding: '6px 14px', borderRadius: '6px', border: 'none', cursor: 'pointer', fontSize: '12px', fontWeight: 700,
              background: kind === id ? (id ? color : 'var(--srf)') : 'transparent', color: kind === id && id ? '#fff' : color, boxShadow: kind === id ? '0 1px 4px rgba(0,0,0,.15)' : 'none',
            }}>{label} ({n(count)})</button>
          ))}
        </div>
        <span style={{ fontSize: '12px', color: 'var(--t3)' }}>
          {kind === 'EDUCATION' ? 'Materi literasi medis dan panduan pasien tanpa muatan jualan.' : kind === 'PROMOTION' ? 'Pengenalan layanan, paket, dan penawaran rumah sakit.' : 'Seluruh konten edukasi dan promosi.'}
        </span>
      </div>

      <div className="kstrip k4" style={{ marginBottom: '16px' }}>
        {[
          ['Jangkauan Edukasi Medis', n(summary?.educationReach), 'Dari hasil yang sudah diisi', 'menu_book', '#10b981', 'kg'],
          ['Jangkauan Promosi Layanan', n(summary?.promotionReach), 'Dari hasil yang sudah diisi', 'local_offer', '#ea580c', ''],
          ['Booking dari Promosi', n(summary?.bookings), 'Dicatat petugas', 'event_available', '#2563eb', ''],
          ['Menunggu Validasi', n(summary?.waiting), 'Naskah belum dijadwalkan', 'verified_user', '#8b5cf6', ''],
        ].map(([label, value, note, icon, color, tone]) => (
          <div key={label} className={`kcard ${tone}`}>
            <div className="kcard-ic"><span className="ic" style={{ color }}>{icon}</span></div>
            <div className="kcard-lbl">{label}</div><div className="kcard-v">{value}</div><div className="kcard-d fl">{note}</div>
          </div>
        ))}
      </div>

      <div className="tabs subtabs" style={{ display: 'flex', maxWidth: '100%', gap: '8px', marginBottom: '16px', borderBottom: '1.5px solid var(--line2)', paddingBottom: '8px', overflowX: 'auto' }}>
        {TABS.map(([id, label, icon]) => (
          <button key={id} onClick={() => setTab(id)} style={{
            padding: '8px 16px', borderRadius: '8px', border: 'none', cursor: 'pointer', fontSize: '13px', fontWeight: 600, flexShrink: 0, display: 'flex', alignItems: 'center', gap: '6px',
            background: tab === id ? '#c2410c' : 'var(--srf)', color: tab === id ? '#fff' : 'var(--t2)',
          }}><span className="ic s" style={{ fontSize: '16px' }}>{icon}</span>{label}</button>
        ))}
      </div>

      {tab === 'ideas' && <Ideas kind={kind} version={version} isReadOnly={isReadOnly} onWrite={startNew} onModal={setModal} />}
      {/* Studio tetap terpasang di tab lain supaya naskah yang belum disimpan tidak hilang. */}
      <div style={{ display: tab === 'studio' ? 'block' : 'none' }}>
        {!content && isReadOnly
          ? <div className="card"><Empty>Pilih konten di tab Kalender &amp; Distribusi untuk membaca naskahnya.</Empty></div>
          : <Studio key={content ? `${content.id}-${content.version}` : `baru-${draft}`} content={content} idea={idea} isReadOnly={isReadOnly} onSaved={saved} onModal={setModal} onNew={() => startNew()} onDirty={setDirty} />}
      </div>
      {tab === 'calendar' && <Calendar key={kind} kind={kind} version={version} onOpen={open} />}
      {tab === 'analytics' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))', gap: '16px' }}>
          {Object.keys(KIND).filter((k) => !kind || k === kind).map((k) => <Performance key={k} kind={k} version={version} isReadOnly={isReadOnly} onOpen={open} onModal={setModal} />)}
        </div>
      )}

      {modal?.type === 'idea' && <IdeaModal initial={modal.initial} onClose={() => setModal(null)} onDone={(message) => saved(null, message)} />}
      {modal?.type === 'dismiss' && <DismissModal idea={modal.idea} onClose={() => setModal(null)} onDone={(message) => saved(null, message)} />}
      {modal?.content && <ContentActionModal type={modal.type} content={modal.content} onClose={() => setModal(null)} onDone={actionDone} />}
    </div>
  );
}

/** Muat data, abaikan jawaban lama yang terlambat datang. */
function useLoad(load, deps) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    load().then((res) => { if (alive) { setData(res); setError(''); } }).catch((err) => alive && setError(err.message));
    return () => { alive = false; };
  }, [...deps, attempt]); // eslint-disable-line react-hooks/exhaustive-deps
  return { data, error, retry: () => setAttempt((n) => n + 1) };
}

/* ═══ TAB 1: IDE ═══ */
function Ideas({ kind, version, isReadOnly, onWrite, onModal }) {
  const { data, error, retry } = useLoad(() => promotionApi.ideas(), [version]);
  const ideas = data?.data.filter((i) => !kind || i.kind === kind) ?? [];
  const signals = kind === 'PROMOTION' ? [] : data?.meta.signals ?? [];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {error && <ErrorBox message={error} onRetry={retry} />}
      {signals.length > 0 && (
        <div className="card" style={{ background: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)', color: '#fff', padding: '20px 24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
            <span className="ic" style={{ color: '#38bdf8', fontSize: '24px' }}>record_voice_over</span>
            <div>
              <h3 style={{ fontSize: '16px', fontWeight: 700, color: '#fff' }}>Yang Banyak Dikeluhkan Pasien</h3>
              <div style={{ fontSize: '12px', color: '#cbd5e1' }}>Dari Voice &amp; Feedback, {data.meta.signalDays} hari terakhir. Bisa menjadi bahan edukasi atau panduan alur layanan.</div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            {signals.map((s) => (
              <div key={s.category} style={{ flex: '1 1 220px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', background: 'rgba(255,255,255,.08)', borderRadius: '10px', padding: '10px 14px', fontSize: '12.5px' }}>
                <span><strong>{s.category}</strong><br /><span style={{ color: '#cbd5e1', fontSize: '11.5px' }}>{s.count} keluhan</span></span>
                {!isReadOnly && <button className="btn sm" style={{ background: 'rgba(255,255,255,.15)', color: '#fff', borderColor: 'rgba(255,255,255,.3)' }} onClick={() => onModal({ type: 'idea', initial: { source: 'RADAR', topic: `Panduan pasien: ${s.category}`, description: `Ada ${s.count} keluhan pada kategori ini dalam ${data.meta.signalDays} hari terakhir.` } })}>Jadikan ide</button>}
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="card">
        <div className="card-hd"><div className="card-hd-l"><div className="card-title">Daftar Ide ({data ? ideas.length : '…'})</div><div className="card-sub">Ide hilang dari daftar setelah naskahnya ditulis</div></div></div>
        {!data && !error && <Empty>Memuat ide...</Empty>}
        {data && ideas.length === 0 && <Empty>Belum ada ide di sini.{!isReadOnly && <div style={{ marginTop: '10px' }}><button className="btn ghost sm" onClick={() => onModal({ type: 'idea' })}>Catat ide</button></div>}</Empty>}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {ideas.map((i) => {
            const k = KIND[i.kind];
            return (
              <div key={i.id} style={{ border: `1.5px solid ${k.line}`, borderRadius: '12px', padding: '16px', background: k.soft, display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: '16px' }}>
                <div style={{ flex: '1 1 280px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px', flexWrap: 'wrap' }}>
                    <KindBadge kind={i.kind} /><span className="bdg n">Sumber: {i.sourceLabel}</span><span className={`bdg ${URGENCY_BADGE[i.urgency]}`}>Urgensi: {i.urgencyLabel}</span>
                  </div>
                  <h4 style={{ marginBottom: '6px', fontSize: '14.5px', fontWeight: 700, color: 'var(--t1)' }}>{i.topic}</h4>
                  {i.description && <p style={{ marginBottom: '10px', fontSize: '12.5px', color: 'var(--t2)', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>{i.description}</p>}
                  <div style={{ display: 'flex', gap: '16px', fontSize: '11.5px', color: 'var(--t3)', flexWrap: 'wrap' }}>
                    {i.cta && <span>🎯 <strong>Ajakan:</strong> {i.cta}</span>}<span>Dicatat {i.createdBy}, {tanggal(i.createdAt)}</span>
                  </div>
                </div>
                {!isReadOnly && (
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button className="btn ghost sm" onClick={() => onModal({ type: 'dismiss', idea: i })}>Singkirkan</button>
                    <button className="btn pri sm" style={{ background: k.color, whiteSpace: 'nowrap' }} onClick={() => onWrite(i)}><span className="ic s">edit_note</span>Tulis Naskah {k.label}</button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ═══ TAB 3: KALENDER ═══ */
function Calendar({ kind, version, onOpen }) {
  const [filter, setFilter] = useState({ status: '', page: 1 });
  const { data, error, retry } = useLoad(() => promotionApi.list({ kind, ...filter, pageSize: PAGE_SIZE }), [kind, filter, version]);
  const pages = data ? Math.max(1, Math.ceil(data.meta.total / PAGE_SIZE)) : 1;
  return (
    <div className="card">
      <div className="card-hd" style={{ flexWrap: 'wrap', gap: '10px' }}>
        <div className="card-hd-l"><div className="card-title">Jadwal &amp; Status Konten ({data?.meta.total ?? '…'})</div><div className="card-sub">Dari draf sampai tayang. Penerbitan ke kanal dilakukan manual oleh petugas.</div></div>
        <select aria-label="Filter status" value={filter.status} onChange={(e) => setFilter({ status: e.target.value, page: 1 })} style={{ padding: '6px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12px', background: 'var(--srf)', color: 'var(--t1)' }}>
          {STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </div>
      {error && <ErrorBox message={error} onRetry={retry} />}
      {!data && !error && <Empty>Memuat konten...</Empty>}
      {data?.data.length === 0 && <Empty>Tidak ada konten di sini.</Empty>}
      {data?.data.length > 0 && (
        <table className="tbl" style={{ fontSize: '12.5px' }}>
          <thead><tr><th>Tipe</th><th>Judul Konten</th><th>Kanal</th><th>Tanggal Tayang</th><th>Validasi Dokter</th><th>Status</th><th>Aksi</th></tr></thead>
          <tbody>
            {data.data.map((c) => (
              <tr key={c.id}>
                <td><KindBadge kind={c.kind} /></td>
                <td><div className="td1" style={{ fontWeight: 700 }}>{c.title}</div><div className="td2" style={{ fontSize: '11px', color: 'var(--t3)' }}>{c.sourceLabel} · {c.createdBy}</div></td>
                <td>{c.channelLabel}</td>
                <td>{c.publishedOn || c.scheduledOn ? tanggal(c.publishedOn ?? c.scheduledOn) : '—'}{c.late && <div style={{ color: 'var(--red)', fontSize: '11px', fontWeight: 600 }}>Terlewat</div>}</td>
                <td style={{ fontSize: '11.5px', fontWeight: 600, color: c.medical ? '#15803d' : 'var(--t3)' }}>{c.medical ? `✓ ${c.medical.by}` : 'Belum ada'}</td>
                <td><span className={`bdg ${STATUS_BADGE[c.status]}`} style={{ whiteSpace: 'nowrap' }}>{c.statusLabel}</span></td>
                <td><button className="btn ghost xs" onClick={() => onOpen(c.id)}>Buka →</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {pages > 1 && (
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '12px', marginTop: '12px', fontSize: '12px', color: 'var(--t2)' }}>
          <button className="btn ghost sm" disabled={filter.page <= 1} onClick={() => setFilter({ ...filter, page: filter.page - 1 })}>← Sebelumnya</button>
          Halaman {filter.page} dari {pages}
          <button className="btn ghost sm" disabled={filter.page >= pages} onClick={() => setFilter({ ...filter, page: filter.page + 1 })}>Berikutnya →</button>
        </div>
      )}
    </div>
  );
}

/* ═══ TAB 4: PERFORMA ═══ */
function Performance({ kind, version, isReadOnly, onOpen, onModal }) {
  const { data, error, retry } = useLoad(() => promotionApi.list({ kind, status: 'PUBLISHED', pageSize: 50 }), [kind, version]);
  const k = KIND[kind];
  const promo = kind === 'PROMOTION';
  const right = { textAlign: 'right' };
  return (
    <div className="card" style={{ borderTop: `4px solid ${k.color}` }}>
      <div className="card-hd">
        <div className="card-hd-l">
          <div className="card-title" style={{ color: k.color, display: 'flex', alignItems: 'center', gap: '6px' }}><span className="ic">{k.icon}</span> {promo ? 'Performa Promosi & Booking' : 'Performa Edukasi & Literasi Medis'}</div>
          <div className="card-sub">Diisi petugas dari statistik kanal. Menampilkan 50 tayangan terbaru.</div>
        </div>
      </div>
      {error && <ErrorBox message={error} onRetry={retry} />}
      {!data && !error && <Empty>Memuat hasil...</Empty>}
      {data?.data.length === 0 && <Empty>Belum ada konten yang tayang.</Empty>}
      {data?.data.length > 0 && (
        <table className="tbl" style={{ fontSize: '12px' }}>
          <thead><tr><th>Konten</th><th style={right}>{promo ? 'Tayangan' : 'Pembaca'}</th><th style={right}>{promo ? 'Klik (CTR)' : 'Interaksi'}</th>{promo && <th style={right}>Booking</th>}{!isReadOnly && <th>Aksi</th>}</tr></thead>
          <tbody>
            {data.data.map((c) => (
              <tr key={c.id}>
                <td><button className="td1" style={{ background: 'none', border: 0, textAlign: 'left', cursor: 'pointer', fontWeight: 700, color: 'var(--t1)' }} onClick={() => onOpen(c.id)}>{c.title}</button><div className="td2" style={{ fontSize: '11px', color: 'var(--t3)' }}>{c.channelLabel} · {tanggal(c.publishedOn)}</div></td>
                <td style={right}>{num(c.reach)}</td>
                <td style={right}>{num(c.interactions)}{c.reach > 0 && <span style={{ color: 'var(--t3)' }}> ({num((c.interactions / c.reach) * 100, 1)}%)</span>}</td>
                {promo && <td style={{ ...right, fontWeight: 700, color: k.color }}>{num(c.bookings)}</td>}
                {!isReadOnly && <td><button className="btn ghost xs" onClick={() => onModal({ type: 'results', content: c })}>{c.resultsAt ? 'Perbarui' : 'Isi hasil'}</button></td>}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
