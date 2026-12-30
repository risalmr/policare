import { useRef, useState } from 'react';
import { crisisApi } from '../services/crisisApi';
import { isUncertainFailure, newIdempotencyKey } from '../services/radarApi';
import { ErrorBox, Field } from './SurveyShared';

/* Jendela isian modul krisis. Kegagalan tampil di jendelanya dan isian tidak hilang. */

/** Kirim sekali: kunci yang sama dipakai lagi bila hasilnya tidak pasti (koneksi putus), supaya tidak tercatat ganda. */
export function useSubmit() {
  const key = useRef(newIdempotencyKey());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (send, done) => {
    if (busy) return;
    setBusy(true); setError('');
    try {
      const { data } = await send(key.current);
      key.current = newIdempotencyKey();
      setBusy(false);
      done(data);
    } catch (err) {
      if (!isUncertainFailure(err)) key.current = newIdempotencyKey();
      setError(err.message);
      setBusy(false);
    }
  };
  return { busy, error, run };
}

export function Modal({ icon, tone = 'blue', title, sub, width = 560, busy, onClose, children }) {
  return (
    <div className="modal-overlay" onClick={(e) => e.target.classList.contains('modal-overlay') && !busy && onClose()}>
      <div className="modal-box" role="dialog" aria-label={title} style={{ width: `${width}px` }}>
        <div className="modal-hd">
          <div className="modal-hd-icon" style={{ background: `var(--${tone}-s)` }}><span className="ic" style={{ color: `var(--${tone})` }}>{icon}</span></div>
          <div><div className="modal-title">{title}</div><div className="modal-sub">{sub}</div></div>
          <button type="button" className="modal-close" title="Tutup" disabled={busy} onClick={onClose}><span className="ic s">close</span></button>
        </div>
        {children}
      </div>
    </div>
  );
}

const area = { fontSize: '12.5px', resize: 'vertical', lineHeight: 1.45, fontWeight: 400 };
const RECIPIENTS = ['Direktur Utama RSUD Daya', 'Kabid Pelayanan & Etika Medis', 'Head of Legal & Legal Compliance'];

const ACTIONS = {
  'verification/request': {
    icon: 'health_and_safety', title: 'Pemberitahuan ke Bagian Mutu (KMKP)', sub: 'Minta cek status pelapor di SIMRS',
    label: 'Catatan / instruksi cek SIMRS', submit: 'Kirim ke daftar Mutu', toast: 'Masuk ke daftar "Menunggu cek Mutu".',
    note: 'Mohon bantuan Bagian Mutu (KMKP) untuk memeriksa di SIMRS apakah pelapor terdaftar sebagai pasien, riwayat kunjungan terakhir, serta DPJP yang menangani.',
    info: 'Bagian Mutu melihatnya saat membuka Policare. Tidak ada WhatsApp atau email yang terkirim, jadi kabari langsung bila mendesak.',
  },
  escalate: {
    icon: 'gavel', tone: 'red', title: 'Eskalasi ke Pimpinan RS', sub: 'Minta arahan resmi dari pimpinan',
    label: 'Catatan ringkas disposisi', submit: 'Eskalasi', button: 'danger', toast: 'Krisis dieskalasi ke pimpinan.', recipient: true,
    info: 'Pimpinan melihatnya saat membuka Policare. Tidak ada pesan yang terkirim, jadi hubungi langsung bila mendesak.',
  },
  resume: { icon: 'play_arrow', title: 'Lanjutkan Penanganan', sub: 'Arahan pimpinan sudah diterima', label: 'Isi arahan pimpinan', submit: 'Lanjutkan', toast: 'Arahan dicatat, penanganan dilanjutkan.' },
  notes: { icon: 'edit_note', title: 'Tambah Catatan', sub: 'Masuk ke rekam jejak dan tidak bisa diubah lagi', label: 'Catatan perkembangan', submit: 'Simpan catatan', toast: 'Catatan disimpan.' },
  resolve: {
    icon: 'task_alt', tone: 'green', title: 'Tutup Krisis', sub: 'Tandai krisis sudah selesai', label: 'Hasil penanganan', submit: 'Tutup krisis', toast: 'Krisis ditutup.',
    info: 'Keluhan asalnya di Voice & Feedback tidak ikut tertutup. Selesaikan di sana setelah pasien dijawab.',
  },
  reopen: { icon: 'restart_alt', title: 'Buka Kembali Krisis', sub: 'Krisis ternyata belum tuntas', label: 'Alasan dibuka kembali', submit: 'Buka kembali', toast: 'Krisis dibuka kembali.' },
};

/** Satu jendela untuk semua tindakan yang membutuhkan catatan. */
export function ActionModal({ crisis, action, onClose, onDone }) {
  const a = ACTIONS[action];
  const [note, setNote] = useState(a.note ?? '');
  const [recipient, setRecipient] = useState(RECIPIENTS[0]);
  const { busy, error, run } = useSubmit();
  const submit = (e) => {
    e.preventDefault();
    run((key) => crisisApi.act(crisis.id, action, { note: note.trim(), ...(a.recipient ? { recipient } : {}) }, key), (data) => onDone(data, a.toast));
  };
  return (
    <Modal icon={a.icon} tone={a.tone} title={a.title} sub={a.sub} busy={busy} onClose={onClose}>
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        {error && <ErrorBox message={error} />}
        <div style={{ background: 'var(--srf2)', border: '1.5px solid var(--line)', borderRadius: 'var(--r12)', padding: '12px 14px', fontSize: '12px', color: 'var(--t2)' }}>
          <strong style={{ color: 'var(--t1)', fontSize: '13px' }}>{crisis.title}</strong><br />Unit terkait: {crisis.department}
        </div>
        {a.recipient && (
          <Field label="Tujukan kepada">
            <select className="inp" value={recipient} onChange={(e) => setRecipient(e.target.value)}>{RECIPIENTS.map((r) => <option key={r}>{r}</option>)}</select>
          </Field>
        )}
        <Field label={a.label}><textarea className="inp" rows="4" required maxLength={2000} style={area} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        {a.info && <div style={{ background: 'var(--amber-s)', border: '1px solid var(--amber-m)', borderRadius: 'var(--r10)', padding: '10px 14px', fontSize: '12px', color: 'var(--t1)' }}>{a.info}</div>}
        <div className="modal-ft">
          <button type="button" className="btn ghost" disabled={busy} onClick={onClose}>Batal</button>
          <button type="submit" className={`btn ${a.button ?? 'pri'}`} disabled={busy || !note.trim()}>{busy ? 'Menyimpan...' : a.submit}</button>
        </div>
      </form>
    </Modal>
  );
}

/** Catat krisis yang bukan berasal dari Voice & Feedback. */
export function CreateCrisisModal({ units, onClose, onDone }) {
  const [form, setForm] = useState({ source: 'MANUAL', severity: 'HIGH', departmentId: '', title: '', reporter: '', description: '' });
  const { busy, error, run } = useSubmit();
  const bind = (k) => ({ className: 'inp', value: form[k], onChange: (e) => setForm({ ...form, [k]: e.target.value }) });
  const submit = (e) => {
    e.preventDefault();
    run((key) => crisisApi.create(form, key), (data) => onDone(data, 'Krisis dicatat.'));
  };
  return (
    <Modal icon="add_alert" tone="red" title="Catat Krisis" sub="Untuk kejadian yang tidak masuk lewat Voice & Feedback" width={640} busy={busy} onClose={onClose}>
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        {error && <ErrorBox message={error} />}
        <Field label="Judul" hint="Tampil di daftar dan laporan. Jangan menulis nama pasien di sini."><input required maxLength={200} {...bind('title')} /></Field>
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
          <Field label="Sumber"><select {...bind('source')}><option value="MANUAL">Kejadian langsung</option><option value="SURVEY">Hasil riset / SKM</option></select></Field>
          <Field label="Tingkat"><select {...bind('severity')}><option value="CRITICAL">Kritis</option><option value="HIGH">Tinggi</option><option value="MEDIUM">Sedang</option><option value="LOW">Rendah</option></select></Field>
        </div>
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
          <Field label="Unit terkait"><select required {...bind('departmentId')}><option value="">Pilih unit</option>{units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></Field>
          <Field label="Pelapor (boleh kosong)"><input maxLength={150} {...bind('reporter')} /></Field>
        </div>
        <Field label="Uraian kejadian"><textarea rows="4" required maxLength={5000} {...bind('description')} style={area} /></Field>
        <div className="modal-ft">
          <button type="button" className="btn ghost" disabled={busy} onClick={onClose}>Batal</button>
          <button type="submit" className="btn danger" disabled={busy}>{busy ? 'Menyimpan...' : 'Catat krisis'}</button>
        </div>
      </form>
    </Modal>
  );
}
