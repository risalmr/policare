import { useCallback, useEffect, useRef, useState } from 'react';
import { surveyApi } from '../services/surveyApi';
import SkmLaunchModal from './SkmLaunchModal';
import SkmQuestionnaire from './SkmQuestionnaire';
import SkmReport from './SkmReport';
import SkmResults, { Comments, Kpi } from './SkmResults';
import SurveyModal from './SurveyModal';
import { Distribution, Empty, ErrorBox, num, PrintPortal, QrModal, StatusBadge, tanggal } from './SurveyShared';

/* ─────────────────────────────────────────────────────────────────────────────
 *  SurveyScreen — Studio Riset (SKM). Semua data dari server (surveyApi).
 *  SKM resmi (9 unsur, menghasilkan IKM) dan survei kustom sengaja dipisah di tab berbeda.
 * ─────────────────────────────────────────────────────────────────────────────*/

const TABS = [
  ['skm', 'verified_user', 'Hasil SKM'],
  ['laporan', 'description', 'Laporan SKM'],
  ['kuesioner', 'edit_note', 'Kuesioner SKM'],
  ['custom', 'dashboard', 'Survei Kustom'],
];

export default function SurveyScreen({ active, accessLevel = 'VIEWER', showToast }) {
  const canEdit = accessLevel === 'EDITOR' || accessLevel === 'ADMIN';
  const [tab, setTab] = useState('skm');
  const [units, setUnits] = useState([]);
  const [lists, setLists] = useState(null); // { SKM: [...], CUSTOM: [...] }
  const [chosen, setChosen] = useState({}); // id terpilih per jenis
  const [data, setData] = useState(null); // { id, results, comments, commentTotal }
  const [error, setError] = useState('');
  const [modal, setModal] = useState(null); // 'skm' | 'custom'
  const [qr, setQr] = useState(null);
  const [busy, setBusy] = useState(false);
  const [printing, setPrinting] = useState(false);
  const latest = useRef(null);

  const type = tab === 'custom' ? 'CUSTOM' : 'SKM';
  const list = lists?.[type] ?? [];
  // SKM: buka periode terbaru otomatis. Kustom: tampilkan daftarnya dulu.
  const id = chosen[type] ?? (type === 'SKM' ? list[0]?.id : null);

  const loadLists = useCallback(async () => {
    setError('');
    try {
      const [u, s, c] = await Promise.all([surveyApi.units(), surveyApi.list('SKM'), surveyApi.list('CUSTOM')]);
      setUnits(u.data);
      setLists({ SKM: s.data, CUSTOM: c.data });
    } catch (e) { setError(e.message); }
  }, []);

  const loadResults = useCallback(async (surveyId) => {
    latest.current = surveyId;
    setError('');
    try {
      const [r, c] = await Promise.all([surveyApi.results(surveyId), surveyApi.comments(surveyId)]);
      // Abaikan jawaban yang telat datang setelah petugas pindah ke survei lain.
      if (latest.current === surveyId) setData({ id: surveyId, results: r.data, comments: c.data, commentTotal: c.meta.total });
    } catch (e) { if (latest.current === surveyId) setError(e.message); }
  }, []);

  useEffect(() => { if (active) loadLists(); }, [active, loadLists]);
  useEffect(() => { if (active && id) loadResults(id); }, [active, id, loadResults]);

  if (!active) return null;

  const survey = list.find((s) => s.id === id);
  const shown = data?.id === id ? data : null;
  const activeSkm = lists?.SKM.find((s) => s.status === 'ACTIVE');

  const openQr = async (surveyId) => {
    try { setQr((await surveyApi.detail(surveyId)).data); } catch (e) { showToast?.('QR gagal dibuka', e.message, 'error'); }
  };
  const refresh = async () => {
    setBusy(true);
    await Promise.all([loadLists(), id && loadResults(id)]);
    setBusy(false);
  };
  const launched = (s) => {
    setModal(null);
    setChosen((prev) => ({ ...prev, [s.type]: s.id }));
    if (s.type === 'SKM') setTab('skm');
    loadLists();
    setQr(s);
    showToast?.('Survei diluncurkan', `${s.pointCount} QR siap dicetak.`);
  };
  const setStatus = async (status) => {
    const question = status === 'CLOSED'
      ? 'Tutup survei ini? QR yang sudah terpasang berhenti menerima jawaban.'
      : 'Buka kembali survei ini? Jawaban baru akan mengubah hasilnya.';
    if (!window.confirm(question)) return;
    setBusy(true);
    try {
      await surveyApi.update(id, { status });
      showToast?.(status === 'CLOSED' ? 'Survei ditutup' : 'Survei dibuka kembali');
    } catch (e) { showToast?.('Status gagal diubah', e.message, 'error'); }
    setBusy(false);
    refresh();
  };

  const actions = survey && (
    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
      <button type="button" className="btn ghost sm" disabled={busy} onClick={refresh}><span className="ic s">refresh</span>Perbarui</button>
      <button type="button" className="btn ghost sm" onClick={() => openQr(id)}><span className="ic s">qr_code_2</span>QR</button>
      {tab === 'laporan' && shown && <button type="button" className="btn pri sm" onClick={() => setPrinting(true)}><span className="ic s">print</span>Cetak / Simpan PDF</button>}
      {canEdit && tab !== 'laporan' && (survey.status === 'ACTIVE'
        ? <button type="button" className="btn ghost sm" disabled={busy} onClick={() => setStatus('CLOSED')}><span className="ic s">lock</span>Tutup Survei</button>
        : <button type="button" className="btn ghost sm" disabled={busy} onClick={() => setStatus('ACTIVE')}><span className="ic s">lock_open</span>Buka Kembali</button>)}
    </div>
  );
  const info = survey && (
    <span style={{ fontSize: '12px', color: 'var(--t3)' }}>
      Sejak {tanggal(survey.createdAt)}{survey.endsOn ? `, terakhir ${tanggal(survey.endsOn)}` : ''} · {survey.pointCount} titik QR
    </span>
  );

  return (
    <div className="screen on" id="s-survey">
      <div className="ph" style={{ flexWrap: 'wrap' }}>
        <div className="ph-text" style={{ flex: '1 1 260px' }}>
          <h2>Studio Riset (SKM)</h2>
          <p>Survei Kepuasan Masyarakat sesuai PermenPAN-RB No. 14/2017 dan survei buatan sendiri, diisi pasien lewat QR.</p>
        </div>
        {canEdit && (
          <div className="ph-act" style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button type="button" className="btn ghost" disabled={!units.length} onClick={() => setModal('custom')}><span className="ic s">add_circle</span>Survei Kustom</button>
            <button type="button" className="btn pri" disabled={!units.length || !!activeSkm} title={activeSkm ? 'Tutup dulu SKM yang sedang aktif' : undefined} onClick={() => setModal('skm')}>
              <span className="ic s">rocket_launch</span>Luncurkan SKM
            </button>
          </div>
        )}
      </div>

      <div style={{ display: 'flex', gap: '8px', marginBottom: '16px', borderBottom: '1.5px solid var(--line2)', paddingBottom: '8px', flexWrap: 'wrap' }}>
        {TABS.map(([key, icon, label]) => (
          <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)}
            style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', cursor: 'pointer', fontSize: '13px', fontWeight: 600, fontFamily: 'inherit', display: 'flex', alignItems: 'center', gap: '6px',
              background: tab === key ? 'var(--blue)' : 'var(--srf)', color: tab === key ? '#fff' : 'var(--t2)' }}>
            <span className="ic s">{icon}</span>{label}
          </button>
        ))}
      </div>

      {error && <ErrorBox message={error} onRetry={refresh} />}

      {tab === 'kuesioner' ? <SkmQuestionnaire canEdit={canEdit} hospital={shown?.results.hospital ?? ''} showToast={showToast} />
        : !lists ? !error && <Empty>Memuat survei...</Empty>
        : type === 'SKM' ? (
          list.length === 0 ? (
            <div className="card"><Empty>
              <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--t1)', marginBottom: '6px' }}>Belum ada SKM</div>
              {canEdit ? 'Periksa Kuesioner SKM, lalu tekan Luncurkan SKM untuk membuat QR tiap titik layanan.' : 'Hasil akan tampil di sini setelah petugas meluncurkan SKM.'}
            </Empty></div>
          ) : (
            <>
              <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '14px' }}>
                <select className="inp" aria-label="Pilih periode SKM" style={{ width: 'auto', maxWidth: '100%' }} value={id} onChange={(e) => setChosen({ ...chosen, SKM: e.target.value })}>
                  {list.map((s) => <option key={s.id} value={s.id}>{s.period} · {s.title}</option>)}
                </select>
                {survey && <StatusBadge survey={survey} />}
                <span style={{ flex: 1 }}>{info}</span>
                {actions}
              </div>
              {!shown ? !error && <Empty>Memuat hasil...</Empty>
                : tab === 'laporan' ? <div className="card" style={{ padding: '32px', background: '#fff' }}><SkmReport {...shown} /></div>
                : <SkmResults {...shown} />}
            </>
          )
        ) : survey ? (
          <>
            <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '14px' }}>
              <button type="button" className="btn ghost sm" onClick={() => setChosen({ ...chosen, CUSTOM: null })}><span className="ic s">arrow_back</span>Semua Survei</button>
              <strong style={{ fontSize: '14px', color: 'var(--t1)' }}>{survey.title}</strong>
              <StatusBadge survey={survey} />
              <span style={{ flex: 1 }}>{info}</span>
              {actions}
            </div>
            {!shown ? !error && <Empty>Memuat hasil...</Empty> : <CustomResults {...shown} />}
          </>
        ) : <CustomList list={list} canEdit={canEdit} onOpen={(x) => setChosen({ ...chosen, CUSTOM: x })} />}

      {modal === 'skm' && <SkmLaunchModal units={units} onClose={() => setModal(null)} onLaunched={launched} />}
      {modal === 'custom' && <SurveyModal units={units} onClose={() => setModal(null)} onLaunched={(s) => { setTab('custom'); launched(s); }} />}
      {qr && <QrModal survey={qr} hospital={qr.hospital} onClose={() => setQr(null)} />}
      {printing && shown && <PrintPortal onDone={() => setPrinting(false)}><SkmReport {...shown} /></PrintPortal>}
    </div>
  );
}

function CustomList({ list, canEdit, onOpen }) {
  if (list.length === 0) {
    return <div className="card"><Empty>
      <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--t1)', marginBottom: '6px' }}>Belum ada survei kustom</div>
      {canEdit ? 'Tekan Survei Kustom di atas untuk membuat pertanyaan sendiri.' : 'Survei akan tampil di sini setelah dibuat petugas.'}
    </Empty></div>;
  }
  return (
    <div className="card">
      <table className="tbl">
        <thead><tr><th>Nama Survei</th><th>Sasaran</th><th>Dibuat</th><th style={{ textAlign: 'right' }}>Responden</th><th>Status</th><th /></tr></thead>
        <tbody>
          {list.map((s) => (
            <tr key={s.id}>
              <td><div className="td1">{s.title}</div></td>
              <td>{s.segment ?? '—'}</td>
              <td>{tanggal(s.createdAt)}</td>
              <td style={{ textAlign: 'right' }}>{num(s.responseCount)} / {num(s.targetSample)}</td>
              <td><StatusBadge survey={s} /></td>
              <td style={{ textAlign: 'right' }}><button type="button" className="btn ghost sm" onClick={() => onOpen(s.id)}>Lihat Hasil</button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CustomResults({ results, comments, commentTotal }) {
  const { responses, questions, groups, survey } = results;
  return (
    <>
      <div className="kstrip k4" style={{ marginBottom: '14px' }}>
        <Kpi icon="groups" label="Responden" value={num(responses.total)} note={`${num(responses.pct, 1)}% dari target ${num(responses.target)}`} />
        <Kpi icon="quiz" label="Pertanyaan" value={questions.length} note={survey.segment ?? 'Semua pasien'} />
      </div>
      {survey.goal && <p style={{ fontSize: '12.5px', color: 'var(--t2)', margin: '0 0 14px' }}>{survey.goal}</p>}
      <div className="g21">
        <div className="col">
          {questions.map((q) => (
            <div key={q.code} className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', marginBottom: '10px' }}>
                <strong style={{ fontSize: '13px', color: 'var(--t1)' }}>{q.text}</strong>
                {q.type === 'RATING5' && <strong style={{ fontSize: '15px', color: 'var(--blue)', whiteSpace: 'nowrap' }}>{num(q.index, 2)} / 5</strong>}
              </div>
              {q.type === 'TEXT' ? <span style={{ fontSize: '12px', color: 'var(--t3)' }}>{num(q.answered)} jawaban teks, lihat daftar di bawah.</span> : <Distribution rows={q.distribution} />}
            </div>
          ))}
        </div>
        <div className="card" style={{ alignSelf: 'start' }}>
          <div className="card-hd"><div className="card-hd-l"><div className="card-title">Asal Jawaban</div></div></div>
          <Distribution rows={groups.map((g) => ({ label: g.name, count: g.responses, pct: g.pct }))} />
        </div>
      </div>
      <Comments items={comments} total={commentTotal} />
    </>
  );
}
