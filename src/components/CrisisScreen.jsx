import { useCallback, useEffect, useRef, useState } from 'react';
import { crisisApi } from '../services/crisisApi';
import { PiiMasker } from '../utils/security';
import { ActionModal, CreateCrisisModal, Modal, useSubmit } from './CrisisModals';
import { Empty, ErrorBox, Field, PrintPortal, tanggal } from './SurveyShared';

/* ─────────────────────────────────────────────────────────────────────────────
 *  CrisisScreen.jsx — Crisis Management Center (Pilar 1: Issue & Crisis Resolution)
 *
 *  Semua data dari server (/crises). Yang menentukan tombol boleh tampil adalah `actions` dari server.
 *  Belum ada pesan yang dikirim: Bagian Mutu dan pimpinan melihat permintaannya saat membuka layar ini.
 *  AI belum tersambung, jadi rencana penanganan ditulis petugas (T10/T11).
 * ─────────────────────────────────────────────────────────────────────────────*/

const PAGE_SIZE = 20;
const SEVERITY = { CRITICAL: ['r', 'var(--red)'], HIGH: ['a', 'var(--amber)'], MEDIUM: ['b', 'var(--blue)'], LOW: ['n', 'var(--line2)'] };
const STATUS_BADGE = { OPEN: 'b', IN_PROGRESS: 'a', ESCALATED: 'r', RESOLVED: 'g' };
const VERIFY_BADGE = { NOT_REQUESTED: 'n', REQUESTED: 'loy', REGISTERED: 'g', NOT_REGISTERED: 'r' };
const SOURCE = { RADAR_LAYANAN: ['b', '📡 Suara Pasien'], SURVEY: ['loy', '📊 Hasil Riset'], MANUAL: ['n', '📝 Dicatat langsung'] };
const STATUS_FILTERS = [
  ['', 'Semua Status'], ['status:OPEN', 'Baru'], ['status:IN_PROGRESS', 'Sedang Ditangani'], ['verification:REQUESTED', 'Menunggu Cek Mutu'],
  ['status:ESCALATED', 'Eskalasi Pimpinan'], ['status:RESOLVED', 'Selesai'],
];
const VERIFY_TEXT = {
  NOT_REQUESTED: 'Belum ada permintaan. Klik "Lapor Mutu" agar tim Mutu memeriksa apakah pelapor terdaftar sebagai pasien di SIMRS.',
  REQUESTED: 'Menunggu hasil. Setelah Bagian Mutu memeriksa di SIMRS, isi hasilnya di bawah.',
  REGISTERED: '✓ Pelapor terdaftar sebagai pasien. Tangani secara klinis dan kepuasan pasien.',
  NOT_REGISTERED: '⚠️ Pelapor tidak terdaftar di SIMRS. Tangani lewat klarifikasi Humas.',
};
// Kerangka kosong untuk memulai. Bukan saran AI dan tidak memuat fakta kasus.
const PLAN_TEMPLATE = '1. Minta Bagian Mutu mengecek data pelapor di SIMRS.\n2. Hubungi pelapor dan catat kronologinya.\n3. Klarifikasi dengan kepala unit terkait.\n4. Tentukan perbaikan, penanggung jawab, dan tenggatnya.';
const STATEMENT_TEMPLATE = 'Yth. Bapak/Ibu, RSUD Daya Kota Makassar menyampaikan permohonan maaf atas ketidaknyamanan yang dialami. Laporan ini sedang kami periksa bersama unit terkait, dan hasilnya akan kami sampaikan kepada Bapak/Ibu.';

const waktu = (iso) => `${new Date(iso).toLocaleString('id-ID', { timeZone: 'Asia/Makassar', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })} WITA`;

export default function CrisisScreen({ userName = 'Pengguna', active, accessLevel = 'ADMIN', isPiiMasked = true, focusId, onOpenRadar, showToast }) {
  const isReadOnly = accessLevel === 'VIEWER';
  const [source, setSource] = useState('');
  const [filter, setFilter] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null); // { items, meta }
  const [error, setError] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailError, setDetailError] = useState('');
  const [modal, setModal] = useState(null); // 'create' | 'report' | nama tindakan
  const [units, setUnits] = useState([]);
  const listSeq = useRef(0);
  const detailSeq = useRef(0);
  const panel = useRef(null);

  const load = useCallback(async () => {
    const seq = ++listSeq.current; // jawaban filter lama yang terlambat datang diabaikan
    try {
      const [key, value] = filter.split(':');
      const res = await crisisApi.list({ source, page, ...(key ? { [key]: value } : {}) });
      if (seq === listSeq.current) { setData({ items: res.data, meta: res.meta }); setError(''); }
    } catch (err) {
      if (seq === listSeq.current) setError(err.message);
    }
  }, [source, filter, page]);

  const open = useCallback(async (id) => {
    const seq = ++detailSeq.current;
    setSelectedId(id); setDetailError('');
    setDetail((d) => (d?.id === id ? d : null));
    try {
      const res = await crisisApi.detail(id);
      if (seq === detailSeq.current) setDetail(res.data);
    } catch (err) {
      if (seq === detailSeq.current) setDetailError(err.message);
    }
  }, []);

  useEffect(() => { if (active) load(); }, [active, load]);
  useEffect(() => { if (active && focusId) open(focusId.id); }, [active, focusId, open]);
  useEffect(() => { if (active && !isReadOnly) crisisApi.units().then((r) => setUnits(r.data)).catch(() => {}); }, [active, isReadOnly]);

  const pick = (id) => {
    open(id);
    // Di HP rincian berada di bawah daftar, jadi layar digulir ke sana.
    if (window.innerWidth < 1024) setTimeout(() => panel.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };
  const done = (crisis, message) => {
    detailSeq.current += 1; // jawaban server lebih baru daripada pemuatan rincian yang mungkin masih berjalan
    setModal(null); setSelectedId(crisis.id); setDetail(crisis);
    load();
    showToast?.('Tersimpan', message, 'success');
  };
  const change = (setter) => (value) => { setter(value); setPage(1); };
  const showName = (n) => (!n ? 'Tidak disebutkan' : !isPiiMasked || n.includes('*') || n === 'Staf (anonim)' ? n : PiiMasker.maskName(n));
  const showMrn = (m) => (!isPiiMasked || m.includes('*') ? m : PiiMasker.maskRmNumber(m));
  const reporterOf = (c) => <>Pelapor: <strong>{showName(c.reporter)}</strong>{c.mrn ? ` (${showMrn(c.mrn)})` : ''}</>;

  if (!active) return null;
  const s = data?.meta.summary;
  const n = (v) => (s ? v : '–');
  const pages = data ? Math.max(1, Math.ceil(data.meta.total / PAGE_SIZE)) : 1;

  return (
    <div className="screen on" id="s-crisis">
      <div className="ph" style={{ flexWrap: 'wrap' }}>
        <div className="ph-text" style={{ flex: '1 1 300px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px', flexWrap: 'wrap' }}>
            <h2>Crisis Management Center</h2>
            <span className="bdg loy" style={{ fontSize: '11px', padding: '3px 10px' }}>
              <span className="ic s" style={{ color: 'var(--loy)' }}>badge</span> {isReadOnly ? 'Mode Pantau' : 'Tim Penanganan Krisis'}
            </span>
          </div>
          <p>Tangani isu kritis dari <strong>📡 Suara Pasien</strong> &amp; <strong>📊 Hasil Riset SKM</strong>: susun rencana, minta cek data ke Bagian Mutu, dan eskalasi ke pimpinan.</p>
        </div>
        <div className="ph-act" style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button className="btn ghost" disabled={!s} onClick={() => setModal('report')}><span className="ic s">description</span> Buat Laporan Pimpinan</button>
          {!isReadOnly && <button className="btn danger" onClick={() => setModal('create')}><span className="ic s">add_alert</span> Catat Krisis</button>}
        </div>
      </div>

      {isReadOnly && (
        <div style={{ background: '#ecfdf5', border: '1.5px solid #a7f3d0', color: '#065f46', padding: '10px 16px', borderRadius: 'var(--r12)', fontSize: '12.5px', marginBottom: '14px' }}>
          <strong>Mode Pantau:</strong> Anda bisa melihat krisis dan rekam jejaknya, tetapi tidak bisa mengubahnya.
        </div>
      )}
      {error && <ErrorBox message={error} onRetry={load} />}

      <div className="kstrip k4">
        <div className="kcard kr">
          <div className="kcard-ic"><span className="ic">emergency</span></div>
          <div className="kcard-lbl">Isu Kritis Baru</div>
          <div className="kcard-v">{n(s?.open)}</div>
          <div className="kcard-d dn">{n(s?.escalated)} menunggu arahan pimpinan</div>
        </div>
        <div className="kcard ka">
          <div className="kcard-ic"><span className="ic">forward_to_inbox</span></div>
          <div className="kcard-lbl">Menunggu Cek Mutu</div>
          <div className="kcard-v">{n(s?.waitingVerification)}</div>
          <div className="kcard-d fl">Permohonan cek SIMRS</div>
        </div>
        <div className="kcard kg">
          <div className="kcard-ic"><span className="ic">task_alt</span></div>
          <div className="kcard-lbl">Terselesaikan</div>
          <div className="kcard-v">{n(s?.resolved)}</div>
          <div className="kcard-d up">{n(s?.inProgress)} sedang ditangani</div>
        </div>
        <div className="kcard kl">
          <div className="kcard-ic"><span className="ic">hub</span></div>
          <div className="kcard-lbl">Sumber Sinyal Krisis</div>
          <div className="kcard-v" style={{ fontSize: '16px' }}>📡 Radar ({n(s?.radar)}) | 📊 Riset ({n(s?.survey)})</div>
          <div className="kcard-d up">{n(s?.manual)} dicatat langsung</div>
        </div>
      </div>

      <div style={{ background: 'var(--srf)', borderRadius: 'var(--r12)', padding: '12px 16px', border: '1px solid var(--line)', marginBottom: '16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--t3)', marginRight: '4px' }}>SUMBER:</span>
          {[['', 'Semua', s?.total], ['RADAR_LAYANAN', '📡 Suara Pasien', s?.radar], ['SURVEY', '📊 Hasil Riset', s?.survey], ['MANUAL', '📝 Dicatat langsung', s?.manual]].map(([id, label, count]) => (
            <button key={id} type="button" aria-pressed={source === id} className={`tab ${source === id ? 'on' : ''}`} onClick={() => change(setSource)(id)}>{label} ({n(count)})</button>
          ))}
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 700, color: 'var(--t3)' }}>
          STATUS:
          <select value={filter} onChange={(e) => change(setFilter)(e.target.value)} style={{ padding: '5px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12px', background: 'var(--srf2)' }}>
            {STATUS_FILTERS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
      </div>

      <div className="g21">
        <div className="card" style={{ alignSelf: 'start' }}>
          <div className="card-hd">
            <div className="card-hd-l">
              <div className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span className="ic s" style={{ color: 'var(--red)' }}>warning</span> Daftar Isu &amp; Krisis ({data?.meta.total ?? '–'})
              </div>
              <div className="card-sub">Klik isu untuk melihat rincian dan menanganinya.</div>
            </div>
          </div>

          {!data && !error && <Empty>Memuat daftar krisis…</Empty>}
          {data?.items.length === 0 && <Empty>{s.total === 0 ? 'Belum ada krisis. Krisis muncul saat keluhan kritis dieskalasi di Voice & Feedback, atau dicatat langsung di sini.' : 'Tidak ada krisis yang sesuai dengan filter ini.'}</Empty>}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {data?.items.map((c) => (
              <div
                key={c.id} role="button" tabIndex={0} aria-pressed={selectedId === c.id}
                onClick={() => pick(c.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(c.id); } }}
                className={`feed ${selectedId === c.id ? 'sel' : ''}`}
                style={{ cursor: 'pointer', border: '1px solid var(--line)', borderLeft: `4px solid ${SEVERITY[c.severity][1]}`, background: selectedId === c.id ? 'var(--blue-s)' : 'var(--srf)', padding: '14px', borderRadius: 'var(--r8)' }}>
                <div className="f-hd" style={{ flexWrap: 'wrap', gap: '6px', marginBottom: '6px' }}>
                  <span className={`bdg ${SEVERITY[c.severity][0]}`}><span className="pdot"></span>{c.severityLabel}</span>
                  <span className={`bdg ${SOURCE[c.source][0]}`} style={{ fontWeight: 700 }}>{SOURCE[c.source][1]}</span>
                  {c.verification !== 'NOT_REQUESTED' && <span className={`bdg ${VERIFY_BADGE[c.verification]}`}>{c.verificationLabel}</span>}
                  <span style={{ fontSize: '11px', color: 'var(--t3)', marginLeft: 'auto' }}>🕒 {waktu(c.createdAt)}</span>
                </div>
                <h4 style={{ fontSize: '14px', fontWeight: 700, color: 'var(--t1)', marginBottom: '4px' }}>{c.title}</h4>
                <div style={{ fontSize: '11.5px', color: 'var(--t3)', marginBottom: '6px' }}>{reporterOf(c)} · Unit: <strong>{c.department}</strong></div>
                <p style={{ fontSize: '12.5px', color: 'var(--t2)', margin: '0 0 10px', lineHeight: 1.4, display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>"{c.description}"</p>
                <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: '8px', borderTop: '1px solid var(--line)' }}>
                  <span className={`bdg ${STATUS_BADGE[c.status]}`}>{c.statusLabel}{c.status === 'ESCALATED' ? `: ${c.escalatedTo}` : ''}</span>
                </div>
              </div>
            ))}
          </div>
          {pages > 1 && (
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '10px', marginTop: '14px', fontSize: '12px', color: 'var(--t2)' }}>
              <button className="btn ghost sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Sebelumnya</button>
              Halaman {page} dari {pages}
              <button className="btn ghost sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>Berikutnya</button>
            </div>
          )}
        </div>

        <div className="col" ref={panel}>
          {detailError && <ErrorBox message={detailError} onRetry={() => open(selectedId)} />}
          {detail && <CrisisDetail key={detail.id} crisis={detail} reporter={reporterOf(detail)} onAction={setModal} onDone={done} onReload={() => open(detail.id)} onOpenRadar={onOpenRadar} />}
          {!detail && !detailError && (
            <div className="card" style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--t3)' }}>
              <span className="ic l" style={{ fontSize: '42px', marginBottom: '8px', color: 'var(--blue)' }}>touch_app</span>
              <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--t1)' }}>{selectedId ? 'Memuat rincian…' : 'Pilih isu dari daftar'}</div>
              <div style={{ fontSize: '12px', marginTop: '4px' }}>untuk melihat rincian, rencana penanganan, dan rekam jejak.</div>
            </div>
          )}
        </div>
      </div>

      {modal === 'create' && <CreateCrisisModal units={units} onClose={() => setModal(null)} onDone={done} />}
      {modal === 'report' && <ReportModal summary={s} userName={userName} onClose={() => setModal(null)} />}
      {modal && modal !== 'create' && modal !== 'report' && detail && <ActionModal key={modal} crisis={detail} action={modal} onClose={() => setModal(null)} onDone={done} />}
    </div>
  );
}

function CrisisDetail({ crisis: c, reporter, onAction, onDone, onReload, onOpenRadar }) {
  const { manage, viewIdentity, resume, close, reopen } = c.actions;
  const [identity, setIdentity] = useState(null); // hanya di memori, hilang saat berpindah krisis
  const { busy, error, run } = useSubmit();
  const setResult = (result) => run((key) => crisisApi.act(c.id, 'verification/result', { result }, key), (d) => onDone(d, 'Hasil cek Mutu dicatat.'));
  return (
    <div className="card" style={{ border: '2px solid var(--blue-m)' }}>
      <div className="card-hd" style={{ flexWrap: 'wrap', gap: '8px' }}>
        <div className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span className="ic s" style={{ color: 'var(--blue)' }}>shield</span> Detail Penanganan Krisis
        </div>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          {manage && <button className="btn ghost xs" style={{ color: '#4338ca', fontWeight: 600 }} onClick={() => onAction('verification/request')}><span className="ic s">forward_to_inbox</span> Lapor Mutu</button>}
          {manage && <button className="btn danger xs" onClick={() => onAction('escalate')}><span className="ic s">gavel</span> Eskalasi</button>}
          {resume && <button className="btn pri xs" onClick={() => onAction('resume')}><span className="ic s">play_arrow</span> Lanjutkan</button>}
          {close && <button className="btn pri xs" style={{ background: 'var(--green)' }} onClick={() => onAction('resolve')}><span className="ic s">task_alt</span> Selesai</button>}
          {reopen && <button className="btn ghost xs" onClick={() => onAction('reopen')}><span className="ic s">restart_alt</span> Buka kembali</button>}
        </div>
      </div>
      {error && <ErrorBox message={error} />}

      <div style={{ marginBottom: '14px' }}>
        <span className={`bdg ${STATUS_BADGE[c.status]}`} style={{ marginBottom: '6px' }}>{c.statusLabel}{c.status === 'ESCALATED' ? `: ${c.escalatedTo}` : ''}</span>
        <h4 style={{ fontSize: '14.5px', fontWeight: 700, color: 'var(--t1)', marginBottom: '4px' }}>{c.title}</h4>
        <div style={{ fontSize: '11.5px', color: 'var(--t3)', marginBottom: '8px' }}>{reporter} · Unit: <strong>{c.department}</strong></div>

        <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '10px', marginBottom: '10px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px', gap: '6px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '11.5px', fontWeight: 700, color: '#334155' }}>Cek data oleh Bagian Mutu (KMKP)</span>
            <span className={`bdg ${VERIFY_BADGE[c.verification]}`}>{c.verificationLabel}</span>
          </div>
          <div style={{ fontSize: '11.5px', color: '#475569', lineHeight: 1.45 }}>{VERIFY_TEXT[c.verification]}</div>
          {viewIdentity && (
            <div style={{ marginTop: '8px', fontSize: '11.5px', color: '#334155' }}>
              {identity ? (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', background: '#fff', border: '1px solid #cbd5e1', borderRadius: '6px', padding: '8px' }}>
                  <span>Nama: <strong>{identity.reporter ?? 'Tidak dicatat'}</strong><br />No. RM: <strong>{identity.mrn ?? 'Tidak dicatat'}</strong></span>
                  <button className="btn ghost xs" onClick={() => setIdentity(null)}>Sembunyikan</button>
                </div>
              ) : (
                <>
                  <button className="btn ghost xs" disabled={busy} onClick={() => run(() => crisisApi.identity(c.id), (d) => { setIdentity(d); onReload(); })}><span className="ic s">visibility</span> Lihat identitas pasien</button>
                  <div style={{ marginTop: '4px', color: '#64748b' }}>Nama Anda dan waktunya akan tercatat di rekam jejak.</div>
                </>
              )}
            </div>
          )}
          {manage && c.verification === 'REQUESTED' && (
            <div style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px dashed #cbd5e1', display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              <button className="btn ghost xs" disabled={busy} style={{ color: '#15803d' }} onClick={() => setResult('REGISTERED')}>✓ Pasien terdaftar</button>
              <button className="btn ghost xs" disabled={busy} style={{ color: '#b91c1c' }} onClick={() => setResult('NOT_REGISTERED')}>✕ Bukan pasien RS</button>
            </div>
          )}
        </div>

        <div style={{ fontSize: '12.5px', color: 'var(--t2)', background: 'var(--srf2)', padding: '10px 12px', borderRadius: 'var(--r8)', border: '1px solid var(--line)', whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>"{c.description}"</div>
        {c.feedback && (
          <div style={{ fontSize: '11.5px', color: 'var(--t3)', marginTop: '6px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span>Keluhan asal: <strong>{c.feedback.statusLabel}</strong>{c.feedback.channelLabel ? ` · ${c.feedback.channelLabel}` : ''}</span>
            {onOpenRadar && <button className="btn ghost xs" onClick={onOpenRadar}>Buka Voice &amp; Feedback</button>}
          </div>
        )}
      </div>

      <PlanPanel crisis={c} editable={manage} onDone={onDone} />

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
        <div style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--t1)', display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span className="ic s" style={{ color: 'var(--blue)' }}>history</span> Rekam Jejak Penanganan
        </div>
        {manage && <button className="btn ghost xs" onClick={() => onAction('notes')}>+ Catatan</button>}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', paddingLeft: '8px', borderLeft: '2px dashed var(--line2)' }}>
        {c.events.map((e, i) => (
          <div key={e.id} style={{ position: 'relative', paddingLeft: '12px' }}>
            <div style={{ position: 'absolute', left: '-13px', top: '4px', width: '8px', height: '8px', borderRadius: '50%', background: i === c.events.length - 1 ? 'var(--green)' : 'var(--blue)' }}></div>
            <div style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--t3)' }}>{waktu(e.createdAt)} · <span style={{ color: 'var(--blue)' }}>{e.actor}</span></div>
            <div style={{ fontSize: '11.5px', color: 'var(--t1)', marginTop: '2px', lineHeight: 1.4 }}>{e.label}{e.detail ? `: ${e.detail}` : ''}</div>
            {e.note && <div style={{ fontSize: '11.5px', color: 'var(--t2)', lineHeight: 1.4, whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>"{e.note}"</div>}
          </div>
        ))}
      </div>
    </div>
  );
}

function PlanPanel({ crisis, editable, onDone }) {
  const [draft, setDraft] = useState(null); // null = sedang tidak menyunting
  const { busy, error, run } = useSubmit();
  const empty = !crisis.actionPlan && !crisis.statement;
  const start = (template) => setDraft({
    actionPlan: crisis.actionPlan ?? (template ? PLAN_TEMPLATE : ''), statement: crisis.statement ?? (template ? STATEMENT_TEMPLATE : ''),
  });
  const save = (e) => {
    e.preventDefault();
    run((key) => crisisApi.act(crisis.id, 'plan', draft, key), (d) => { setDraft(null); onDone(d, 'Rencana penanganan disimpan.'); });
  };
  const box = { background: 'var(--srf2)', padding: '8px', borderRadius: 'var(--r6)', whiteSpace: 'pre-line', overflowWrap: 'anywhere', marginBottom: '8px' };
  return (
    <div style={{ background: 'var(--blue-s)', border: '1px solid var(--blue-m)', borderRadius: 'var(--r10)', padding: '12px', marginBottom: '14px' }}>
      <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--blue)', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
        <span className="ic s">assignment</span> Rencana Penanganan &amp; Pernyataan Resmi
        {editable && !draft && !empty && <button className="btn ghost xs" style={{ marginLeft: 'auto' }} onClick={() => start(false)}>✎ Ubah</button>}
      </div>
      {error && <ErrorBox message={error} />}
      {draft ? (
        <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <Field label="Langkah penanganan"><textarea className="inp" rows="6" maxLength={5000} style={{ fontSize: '12px', fontWeight: 400, lineHeight: 1.45, resize: 'vertical' }} value={draft.actionPlan} onChange={(e) => setDraft({ ...draft, actionPlan: e.target.value })} /></Field>
          <Field label="Draf pernyataan resmi"><textarea className="inp" rows="6" maxLength={5000} style={{ fontSize: '12px', fontWeight: 400, lineHeight: 1.45, resize: 'vertical' }} value={draft.statement} onChange={(e) => setDraft({ ...draft, statement: e.target.value })} /></Field>
          <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
            <button type="button" className="btn ghost sm" disabled={busy} onClick={() => setDraft(null)}>Batal</button>
            <button type="submit" className="btn pri sm" disabled={busy || !(draft.actionPlan.trim() || draft.statement.trim())}>{busy ? 'Menyimpan...' : 'Simpan rencana'}</button>
          </div>
        </form>
      ) : empty ? (
        <div style={{ fontSize: '12px', color: 'var(--t2)' }}>
          Belum ada rencana.
          {editable && <div style={{ display: 'flex', gap: '6px', marginTop: '8px', flexWrap: 'wrap' }}>
            <button className="btn pri xs" onClick={() => start(true)}>Mulai dari kerangka standar</button>
            <button className="btn ghost xs" onClick={() => start(false)}>Tulis sendiri</button>
          </div>}
        </div>
      ) : (
        <div style={{ fontSize: '12px', color: 'var(--t2)', lineHeight: 1.45 }}>
          <div style={{ fontWeight: 700, color: 'var(--t1)', marginBottom: '4px' }}>Langkah penanganan:</div>
          <div style={box}>{crisis.actionPlan ?? 'Belum diisi.'}</div>
          <div style={{ fontWeight: 700, color: 'var(--t1)', marginBottom: '4px' }}>Draf pernyataan resmi:</div>
          <div style={{ ...box, marginBottom: 0 }}>{crisis.statement ?? 'Belum diisi.'}</div>
        </div>
      )}
    </div>
  );
}

// Laporan sengaja tanpa nama pelapor dan uraian kasus, supaya aman dicetak dan dibagikan ke rapat.
function ReportModal({ summary: s, userName, onClose }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const [printing, setPrinting] = useState(false);
  const load = useCallback(() => {
    setError('');
    Promise.all(['OPEN', 'ESCALATED', 'IN_PROGRESS'].map((status) => crisisApi.list({ status, pageSize: 100 })))
      .then((res) => setRows(res.flatMap((r) => r.data))).catch((err) => setError(err.message));
  }, []);
  useEffect(load, [load]);
  const activeTotal = s.open + s.escalated + s.inProgress;
  const body = rows && (
    <div className="rep">
      <div className="rep-cover">
        <div style={{ fontWeight: 700 }}>RSUD Daya Kota Makassar</div>
        <h1>LAPORAN PENANGANAN KRISIS</h1>
        <div>Per {tanggal(new Date())} · Disusun oleh {userName}</div>
      </div>
      <h2>1. Ringkasan</h2>
      <table>
        <thead><tr><th>Keterangan</th><th className="n">Jumlah</th></tr></thead>
        <tbody>
          {[['Baru, belum ditangani', s.open], ['Menunggu arahan pimpinan', s.escalated], ['Sedang ditangani', s.inProgress], ['Selesai', s.resolved], ['Total', s.total]].map(([k, v]) => <tr key={k}><td>{k}</td><td className="n">{v}</td></tr>)}
        </tbody>
      </table>
      <p>Sumber: {s.radar} dari suara pasien dan staf, {s.survey} dari hasil riset, {s.manual} dicatat langsung. Menunggu cek data oleh Bagian Mutu: {s.waitingVerification}.</p>
      <h2>2. Krisis yang Belum Selesai</h2>
      {rows.length === 0 ? <p>Tidak ada krisis yang belum selesai.</p> : (
        <table className="rep-long">
          <thead><tr><th>Tanggal</th><th>Krisis</th><th>Unit</th><th>Tingkat</th><th>Status</th></tr></thead>
          <tbody>{rows.map((c) => <tr key={c.id}><td>{tanggal(c.createdAt)}</td><td>{c.title}</td><td>{c.department}</td><td>{c.severityLabel}</td><td>{c.statusLabel}{c.status === 'ESCALATED' ? ` (${c.escalatedTo})` : ''}</td></tr>)}</tbody>
        </table>
      )}
      {rows.length < activeTotal && <p>Menampilkan {rows.length} dari {activeTotal} krisis.</p>}
    </div>
  );
  return (
    <Modal icon="description" title="Laporan Krisis untuk Pimpinan" sub="Tanpa nama pelapor, jadi aman dibagikan ke rapat" width={760} onClose={onClose}>
      {error && <ErrorBox message={error} onRetry={load} />}
      {!rows && !error && <Empty>Menyusun laporan…</Empty>}
      {body && <div style={{ border: '1.5px solid var(--line)', borderRadius: 'var(--r12)', padding: '16px', background: '#fff', overflowX: 'auto' }}>{body}</div>}
      <div className="modal-ft">
        <button className="btn ghost" onClick={onClose}>Tutup</button>
        <button className="btn pri" disabled={!rows} onClick={() => setPrinting(true)}><span className="ic s">print</span> Cetak / Simpan PDF</button>
      </div>
      {printing && <PrintPortal onDone={() => setPrinting(false)}>{body}</PrintPortal>}
    </Modal>
  );
}
