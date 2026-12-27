/**
 * =============================================================================
 * TASK PANEL — Tugas tindak lanjut (disposisi) di Radar
 *
 *  - TaskFormModal : formulir membuat tugas (dari keluhan, masukan staf, atau korelasi) dan mengubah tugas.
 *  - TaskPanel     : tab "Tugas Tindak Lanjut" berisi daftar, filter, dan tombol status.
 *  - SourceTasks   : daftar kecil "tugas yang sudah dibuat" pada rincian keluhan / kartu korelasi.
 *
 * Semua data dari server. Status "terlambat" dan tombol status yang boleh tampil (allowedStatuses) juga
 * ditentukan server, jadi aturannya tidak ditulis dua kali.
 * =============================================================================
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { radarApi, newIdempotencyKey, isUncertainFailure } from '../services/radarApi';

const STATUS_BADGE = { OPEN: 'b', IN_PROGRESS: 'a', DONE: 'g', CANCELLED: 'n' };
const FILTERS = [
  { id: 'active', label: 'Masih berjalan', query: { active: true } },
  { id: 'overdue', label: 'Terlambat', query: { overdue: true } },
  { id: 'DONE', label: 'Selesai', query: { status: 'DONE' } },
  { id: 'CANCELLED', label: 'Dibatalkan', query: { status: 'CANCELLED' } },
  { id: 'all', label: 'Semua', query: {} },
];
const PAGE_SIZE = 20;

const witaDate = (addDays = 0) => new Date(Date.now() + 8 * 3600e3 + addDays * 864e5).toISOString().slice(0, 10);
// dueDate dari server sudah tanggal WITA ("2026-12-31"); dibaca sebagai UTC agar tidak bergeser hari.
const fmtDate = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('id-ID', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });

function sourceText(s) {
  if (s.type === 'CORRELATION') return `Korelasi 360° · ${s.vocCategory ?? '-'} ↔ ${s.voeCategory ?? '-'} · ${s.department ?? '-'}`;
  return `${s.domain === 'STAFF_VOICE_VOE' ? 'Masukan staf' : 'Keluhan pasien'} · ${s.category ?? '-'} · ${s.department ?? '-'}`;
}

function StatusBadges({ task }) {
  return (
    <>
      <span className={`bdg ${STATUS_BADGE[task.status]}`}>{task.statusLabel}</span>
      {task.overdue && <span className="bdg r"><span className="pdot"></span>Terlambat</span>}
    </>
  );
}

const field = { width: '100%', padding: '8px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12.5px', background: 'var(--srf)', color: 'var(--t1)' };
const lab = { display: 'block', fontSize: '11.5px', fontWeight: 600, color: 'var(--t2)', marginBottom: '4px' };

/**
 * source: { feedbackId } | { correlationKey } untuk tugas baru, atau `task` untuk mengubah.
 * Dipasang ulang (key) setiap kali dibuka, jadi isian selalu mulai dari nilai awal.
 */
export function TaskFormModal({ source, task, defaults = {}, departments, onClose, onSaved }) {
  const [title, setTitle] = useState(task?.title ?? defaults.title ?? '');
  const [departmentId, setDepartmentId] = useState(task?.departmentId ?? defaults.departmentId ?? '');
  const [dueDate, setDueDate] = useState(task?.dueDate ?? witaDate(7));
  const [note, setNote] = useState(task?.note ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // Kunci dipakai ulang hanya bila hasil kirim tidak pasti (jaringan putus), supaya tugas tidak tersimpan ganda.
  const submitKey = useRef(null);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError('');
    submitKey.current = submitKey.current || newIdempotencyKey();
    const text = { departmentId, dueDate, title: title.trim() };
    try {
      const res = task
        ? await radarApi.updateTask(task.id, { ...text, note: note.trim() || null })
        : await radarApi.createTask(source, { ...text, ...(note.trim() ? { note: note.trim() } : {}) }, submitKey.current);
      onSaved(res.data, !task);
    } catch (err) {
      if (!isUncertainFailure(err)) submitKey.current = null;
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', backdropFilter: 'blur(4px)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
      <div role="dialog" aria-modal="true" aria-labelledby="task-form-title" style={{ background: 'var(--srf)', borderRadius: 'var(--r16)', width: '100%', maxWidth: '520px', maxHeight: '90vh', overflowY: 'auto', boxShadow: 'var(--sh2)', border: '1px solid var(--line)' }}>
        <div style={{ padding: '14px 20px', background: 'var(--blue-s)', borderBottom: '1px solid var(--blue-m)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h3 id="task-form-title" style={{ fontSize: '15px', fontWeight: 700, color: 'var(--blue)' }}>{task ? 'Ubah Tugas Tindak Lanjut' : 'Buat Tugas Tindak Lanjut'}</h3>
            <div style={{ fontSize: '11.5px', color: 'var(--t2)', marginTop: '2px' }}>{task ? sourceText(task.source) : defaults.sourceLabel}</div>
          </div>
          <button type="button" className="btn ghost xs ico" onClick={onClose} aria-label="Tutup">✕</button>
        </div>
        <form onSubmit={submit} style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div>
            <label style={lab} htmlFor="task-title">Apa yang harus dikerjakan *</label>
            <input id="task-title" style={field} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} required autoFocus />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '12px' }}>
            <div>
              <label style={lab} htmlFor="task-dept">Unit penanggung jawab *</label>
              <select id="task-dept" style={field} value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} required>
                <option value="">— Pilih unit —</option>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <div>
              <label style={lab} htmlFor="task-due">Tenggat *</label>
              {/* Tugas yang sudah terlambat boleh disimpan dengan tenggat lamanya. */}
              <input id="task-due" type="date" style={field} value={dueDate} min={task?.overdue ? task.dueDate : witaDate()} onChange={(e) => setDueDate(e.target.value)} required />
            </div>
          </div>
          <div>
            <label style={lab} htmlFor="task-note">Catatan</label>
            <textarea id="task-note" style={field} rows="3" value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} />
            <div style={{ fontSize: '11px', color: 'var(--t3)', marginTop: '3px' }}>Jangan menulis nama, nomor telepon, atau No. RM pasien di judul maupun catatan.</div>
          </div>
          {error && <div role="alert" style={{ fontSize: '12px', color: '#991b1b', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 'var(--r6)', padding: '8px 10px' }}>{error}</div>}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', paddingTop: '10px', borderTop: '1px solid var(--line)' }}>
            <button type="button" className="btn ghost" onClick={onClose}>Batal</button>
            <button type="submit" className="btn pri" disabled={busy}>{busy ? 'Menyimpan…' : task ? 'Simpan perubahan' : 'Buat tugas'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

const ACTION_LABEL = { OPEN: 'Kembalikan ke Open', IN_PROGRESS: 'Mulai kerjakan', DONE: 'Tandai selesai', CANCELLED: 'Batalkan' };

function TaskCard({ task, canManage, onEdit, onOpenSource, onChanged }) {
  // 'DONE' | 'CANCELLED': kotak catatan sedang terbuka untuk status itu.
  const [asking, setAsking] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const setStatus = async (status, text) => {
    if (busy) return;
    setBusy(true); setError('');
    try {
      const res = await radarApi.updateTaskStatus(task.id, { status, ...(text ? { note: text } : {}) });
      setAsking(null); setNote(''); setBusy(false);
      onChanged(res.data);
    } catch (err) {
      setError(err.message); setBusy(false);
    }
  };
  const ask = (status) => { setAsking(status); setNote(''); setError(''); };
  const editable = task.status === 'OPEN' || task.status === 'IN_PROGRESS';

  return (
    <div className="card" data-testid="task-card" style={{ borderLeft: `4px solid ${task.overdue ? 'var(--red)' : task.status === 'DONE' ? 'var(--green)' : 'var(--line2)'}`, padding: '14px 16px' }}>
      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
        <StatusBadges task={task} />
        <span style={{ fontSize: '11.5px', color: task.overdue ? 'var(--red)' : 'var(--t2)', fontWeight: 600, marginLeft: 'auto' }}>Tenggat {fmtDate(task.dueDate)}</span>
      </div>
      <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--t1)', marginTop: '8px', overflowWrap: 'anywhere' }}>{task.title}</div>
      <div style={{ fontSize: '12px', color: 'var(--t2)', marginTop: '3px' }}>Penanggung jawab: <strong>{task.department ?? '-'}</strong></div>
      {task.note && <div style={{ fontSize: '12.5px', color: 'var(--t1)', marginTop: '6px', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{task.note}</div>}
      {task.statusNote && (
        <div style={{ fontSize: '12px', color: 'var(--t2)', background: 'var(--srf2)', borderRadius: 'var(--r6)', padding: '7px 10px', marginTop: '8px', overflowWrap: 'anywhere' }}>
          <strong>{task.status === 'CANCELLED' ? 'Alasan batal:' : 'Hasil:'}</strong> {task.statusNote}
        </div>
      )}
      <div style={{ fontSize: '11px', color: 'var(--t3)', marginTop: '8px' }}>
        {sourceText(task.source)}{task.createdBy ? ` · Dibuat oleh ${task.createdBy}` : ''}
      </div>

      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '10px' }}>
        {canManage && !asking && task.allowedStatuses.map((s) => (
          <button key={s} type="button" className={`btn sm ${s === (task.status === 'OPEN' ? 'IN_PROGRESS' : 'DONE') ? 'pri' : 'ghost'}`} disabled={busy}
            onClick={() => (s === 'DONE' || s === 'CANCELLED' ? ask(s) : setStatus(s))}>
            {s === 'IN_PROGRESS' && task.status === 'DONE' ? 'Buka kembali' : ACTION_LABEL[s]}
          </button>
        ))}
        {canManage && !asking && editable && <button type="button" className="btn ghost sm" onClick={() => onEdit(task)}>Ubah</button>}
        <button type="button" className="btn ghost sm" style={{ marginLeft: 'auto' }} onClick={() => onOpenSource(task.source)}>Buka sumber</button>
      </div>

      {asking && (
        <form onSubmit={(e) => { e.preventDefault(); setStatus(asking, note.trim()); }} style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '8px' }}>
          <input style={{ ...field, flex: 1, minWidth: '200px', width: 'auto' }} value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} autoFocus
            required={asking === 'CANCELLED'} aria-label={asking === 'CANCELLED' ? 'Alasan pembatalan' : 'Catatan hasil'}
            placeholder={asking === 'CANCELLED' ? 'Alasan pembatalan (wajib)' : 'Catatan hasil (opsional)'} />
          <button type="submit" className={`btn sm ${asking === 'CANCELLED' ? 'danger' : 'pri'}`} disabled={busy || (asking === 'CANCELLED' && !note.trim())}>
            {asking === 'CANCELLED' ? 'Batalkan tugas' : 'Selesai'}
          </button>
          <button type="button" className="btn ghost sm" onClick={() => setAsking(null)}>Kembali</button>
        </form>
      )}
      {error && <div role="alert" style={{ fontSize: '12px', color: '#b91c1c', marginTop: '6px' }}>{error}</div>}
    </div>
  );
}

/** version: angka yang naik setiap ada tugas dibuat/diubah di tempat lain, agar daftar dimuat ulang. */
export function TaskPanel({ departments, canManage, version, onEdit, onOpenSource, onChanged }) {
  const [filter, setFilter] = useState('active');
  const [departmentId, setDepartmentId] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null); // { items, total, summary }
  const [state, setState] = useState('loading'); // 'loading' | 'ready' | 'error'
  const [error, setError] = useState('');
  const req = useRef(0); // respons lama yang datang terlambat diabaikan

  const load = useCallback(async () => {
    const n = ++req.current;
    setState('loading');
    try {
      const res = await radarApi.tasks({ ...FILTERS.find((f) => f.id === filter).query, departmentId, page, pageSize: PAGE_SIZE });
      if (n !== req.current) return;
      // Halaman terakhir menjadi kosong setelah tugasnya pindah status: mundur satu halaman.
      if (res.data.length === 0 && page > 1) { setPage(page - 1); return; }
      setData({ items: res.data, total: res.meta.total, summary: res.meta.summary });
      setState('ready');
    } catch (err) {
      if (n !== req.current) return;
      setError(err.message); setState('error');
    }
  }, [filter, departmentId, page]);
  useEffect(() => { load(); }, [load, version]);

  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <div className="card" style={{ padding: '14px 16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <div>
            <div className="card-title">Tugas Tindak Lanjut</div>
            <div className="card-sub">{data ? `${data.summary.active} masih berjalan · ${data.summary.overdue} terlambat` : 'Memuat…'}</div>
          </div>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            <select aria-label="Filter unit" style={{ ...field, width: 'auto' }} value={departmentId} onChange={(e) => { setDepartmentId(e.target.value); setPage(1); }}>
              <option value="">Semua unit</option>
              {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
            <button type="button" className="btn ghost sm" onClick={load} disabled={state === 'loading'}>↻ Muat Ulang</button>
          </div>
        </div>
        <div className="tabs" style={{ flexWrap: 'wrap', gap: '4px', margin: '10px 0 0' }}>
          {FILTERS.map((f) => (
            <button key={f.id} type="button" className={`tab ${filter === f.id ? 'on' : ''}`} style={{ fontSize: '11.5px', padding: '4px 10px' }}
              onClick={() => { setFilter(f.id); setPage(1); }}>{f.label}</button>
          ))}
        </div>
      </div>

      {state === 'error' && (
        <div className="card" role="alert" style={{ padding: '14px 16px', fontSize: '13px', color: '#b91c1c' }}>
          Daftar tugas tidak dapat dimuat: {error}
        </div>
      )}
      {state !== 'error' && data?.items.length === 0 && (
        <div className="card" style={{ padding: '24px', textAlign: 'center', fontSize: '13px', color: 'var(--t3)' }}>
          Tidak ada tugas pada filter ini.{canManage ? ' Buat tugas dari rincian keluhan, masukan staf, atau korelasi yang sudah dikonfirmasi.' : ''}
        </div>
      )}
      {state !== 'error' && data?.items.map((t) => (
        <TaskCard key={t.id} task={t} canManage={canManage} onEdit={onEdit} onOpenSource={onOpenSource} onChanged={onChanged} />
      ))}
      {state !== 'error' && pages > 1 && (
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '10px', fontSize: '12px', color: 'var(--t2)' }}>
          <button type="button" className="btn ghost sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Sebelumnya</button>
          Halaman {page} dari {pages}
          <button type="button" className="btn ghost sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>Berikutnya</button>
        </div>
      )}
    </div>
  );
}

/** Tombol "Buat tugas" + tugas yang sudah ada untuk satu sumber. Pakai key={id sumber} agar tidak menampilkan data sumber lama. */
export function SourceTasks({ source, canManage, blockedReason, version, onCreate, onOpenTasks }) {
  const [tasks, setTasks] = useState(null); // null = belum dimuat / gagal
  const [error, setError] = useState('');
  const { feedbackId, correlationKey } = source;
  useEffect(() => {
    let alive = true;
    radarApi.tasks({ feedbackId, correlationKey, pageSize: 100 })
      .then((r) => { if (alive) { setTasks(r.data); setError(''); } })
      .catch((err) => { if (alive) setError(err.message); });
    return () => { alive = false; };
  }, [feedbackId, correlationKey, version]);

  return (
    <div data-testid="source-tasks" style={{ borderTop: '1px solid var(--line)', paddingTop: '10px', marginTop: '12px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
        <div style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--t3)' }}>TUGAS TINDAK LANJUT{tasks ? ` (${tasks.length})` : ''}</div>
        {canManage && (
          <button type="button" className="btn pri sm" disabled={!!blockedReason} title={blockedReason || undefined} onClick={onCreate}>
            <span className="ic s">add_task</span> Buat tugas tindak lanjut
          </button>
        )}
      </div>
      {error && <div style={{ fontSize: '11.5px', color: '#b91c1c', marginTop: '6px' }}>Tugas tidak dapat dimuat: {error}</div>}
      {tasks?.map((t) => (
        <button key={t.id} type="button" onClick={onOpenTasks} title="Buka daftar tugas"
          style={{ display: 'flex', width: '100%', gap: '6px', alignItems: 'center', flexWrap: 'wrap', textAlign: 'left', border: '1px solid var(--line)', background: 'var(--srf)', borderRadius: 'var(--r8)', padding: '7px 10px', marginTop: '6px', cursor: 'pointer', fontSize: '12px', color: 'var(--t1)' }}>
          <StatusBadges task={t} />
          <span style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{t.title}</span>
          <span style={{ color: 'var(--t3)', fontSize: '11px' }}>{t.department} · {fmtDate(t.dueDate)}</span>
        </button>
      ))}
    </div>
  );
}
