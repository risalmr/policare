import { useRef, useState } from 'react';
import { isUncertainFailure, newIdempotencyKey } from '../services/radarApi';
import { surveyApi } from '../services/surveyApi';
import { ErrorBox, Field, UnitPicker } from './SurveyShared';

/* Pembuat survei kustom, 3 langkah: Tujuan → Pertanyaan → Titik QR. Terpisah dari SKM: hasilnya tidak dihitung ke IKM. */

const STEPS = ['Tujuan', 'Pertanyaan', 'Titik QR'];
const TYPES = [['RATING5', 'Rating (1-5)'], ['SINGLE', 'Pilihan ganda'], ['MULTI', 'Kotak centang'], ['TEXT', 'Teks bebas']];
const SEGMENTS = ['Semua pasien', 'Pasien Rawat Jalan', 'Ibu Hamil (ANC)', 'Ibu Pasca Melahirkan', 'Orang Tua Bayi (Imunisasi)'];
const hasOptions = (q) => q.type === 'SINGLE' || q.type === 'MULTI';

export default function SurveyModal({ units, onClose, onLaunched }) {
  const [step, setStep] = useState(0);
  const [title, setTitle] = useState('');
  const [goal, setGoal] = useState('');
  const [segment, setSegment] = useState(SEGMENTS[0]);
  const [target, setTarget] = useState(100);
  const [endsOn, setEndsOn] = useState('');
  const [questions, setQuestions] = useState([{ id: 1, text: 'Seberapa puas Anda dengan layanan kami?', type: 'RATING5', options: ['', ''] }]);
  const [unitCodes, setUnitCodes] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const key = useRef(newIdempotencyKey());
  const nextId = useRef(2);

  const patch = (id, change) => setQuestions(questions.map((q) => (q.id === id ? { ...q, ...change } : q)));
  const problem = () => {
    if (step === 0) {
      if (!title.trim()) return 'Nama survei harus diisi.';
      if (!(Number(target) >= 1)) return 'Target responden minimal 1.';
    }
    if (step === 1) {
      if (questions.length === 0) return 'Tambahkan minimal satu pertanyaan.';
      const i = questions.findIndex((q) => !q.text.trim());
      if (i >= 0) return `Pertanyaan ${i + 1} masih kosong.`;
      const j = questions.findIndex((q) => hasOptions(q) && (q.options.length < 2 || q.options.some((o) => !o.trim())));
      if (j >= 0) return `Pertanyaan ${j + 1} butuh minimal 2 pilihan, dan semua pilihan harus terisi.`;
    }
    if (step === 2 && unitCodes.length === 0) return 'Pilih minimal satu titik layanan.';
    return '';
  };

  const next = async () => {
    const p = problem();
    setError(p);
    if (p) return;
    if (step < 2) { setStep(step + 1); return; }
    setBusy(true);
    try {
      const { data } = await surveyApi.launchCustom({
        title: title.trim(), goal: goal.trim() || null, segment, targetSample: Number(target), unitCodes, ...(endsOn ? { endsOn } : {}),
        questions: questions.map((q) => ({ text: q.text.trim(), type: q.type, ...(hasOptions(q) ? { options: q.options.map((o) => o.trim()) } : {}) })),
      }, key.current);
      onLaunched(data);
    } catch (err) {
      if (!isUncertainFailure(err)) key.current = newIdempotencyKey();
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={(e) => e.target.classList.contains('modal-overlay') && !busy && onClose()}>
      <div className="modal-box" style={{ width: '720px' }}>
        <div className="modal-hd">
          <div className="modal-hd-icon" style={{ background: 'var(--blue-s)' }}><span className="ic" style={{ color: 'var(--blue)' }}>biotech</span></div>
          <div><div className="modal-title">Buat Survei Kustom</div><div className="modal-sub">Hasilnya terpisah dan tidak dihitung ke nilai SKM.</div></div>
          <button type="button" className="modal-close" title="Tutup" onClick={onClose}><span className="ic s">close</span></button>
        </div>
        <div style={{ display: 'flex', gap: '8px', padding: '4px 0 14px' }}>
          {STEPS.map((label, i) => <div key={label} className={`s-step-node ${i === step ? 'on' : ''}`} style={{ opacity: i > step ? 0.6 : 1 }}>{i + 1}. {label}</div>)}
        </div>
        {error && <ErrorBox message={error} />}

        {step === 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <Field label="Nama survei"><input className="inp" maxLength={150} value={title} placeholder="Contoh: Kepuasan Layanan Farmasi" onChange={(e) => setTitle(e.target.value)} /></Field>
            <Field label="Tujuan" hint="Hanya dilihat petugas."><textarea className="inp" rows={3} style={{ height: 'auto', padding: '8px 12px' }} maxLength={1000} value={goal} onChange={(e) => setGoal(e.target.value)} /></Field>
            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
              <Field label="Sasaran"><select className="inp" value={segment} onChange={(e) => setSegment(e.target.value)}>{SEGMENTS.map((s) => <option key={s}>{s}</option>)}</select></Field>
              <Field label="Target responden"><input className="inp" type="number" min={1} max={100000} value={target} onChange={(e) => setTarget(e.target.value)} /></Field>
              <Field label="Hari terakhir (boleh kosong)"><input className="inp" type="date" value={endsOn} onChange={(e) => setEndsOn(e.target.value)} /></Field>
            </div>
          </div>
        )}

        {step === 1 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '400px', overflowY: 'auto' }}>
            {questions.map((q, i) => (
              <div key={q.id} style={{ background: 'var(--srf2)', border: '1px solid var(--line)', borderRadius: '10px', padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: '12px', color: 'var(--t3)' }}>{i + 1}.</strong>
                  <input className="inp" style={{ flex: '1 1 260px' }} aria-label={`Pertanyaan ${i + 1}`} maxLength={500} value={q.text} placeholder="Tulis pertanyaan..." onChange={(e) => patch(q.id, { text: e.target.value })} />
                  <select className="inp" style={{ width: '150px' }} aria-label={`Jenis pertanyaan ${i + 1}`} value={q.type} onChange={(e) => patch(q.id, { type: e.target.value })}>{TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
                  <button type="button" className="btn ghost sm" aria-label={`Hapus pertanyaan ${i + 1}`} onClick={() => setQuestions(questions.filter((x) => x.id !== q.id))}><span className="ic s">delete</span></button>
                </div>
                {hasOptions(q) && (
                  <div style={{ paddingLeft: '20px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {q.options.map((o, j) => (
                      <div key={j} style={{ display: 'flex', gap: '6px' }}>
                        <input className="inp" aria-label={`Pilihan ${j + 1} untuk pertanyaan ${i + 1}`} maxLength={150} value={o} placeholder={`Pilihan ${j + 1}`} onChange={(e) => patch(q.id, { options: q.options.map((x, k) => (k === j ? e.target.value : x)) })} />
                        {q.options.length > 2 && <button type="button" className="btn ghost sm" aria-label={`Hapus pilihan ${j + 1}`} onClick={() => patch(q.id, { options: q.options.filter((_, k) => k !== j) })}><span className="ic s">close</span></button>}
                      </div>
                    ))}
                    {q.options.length < 10 && <button type="button" className="btn ghost sm" style={{ alignSelf: 'flex-start' }} onClick={() => patch(q.id, { options: [...q.options, ''] })}><span className="ic s">add</span>Pilihan</button>}
                  </div>
                )}
              </div>
            ))}
            {questions.length < 10 && (
              <button type="button" className="btn ghost" style={{ alignSelf: 'flex-start' }} onClick={() => setQuestions([...questions, { id: nextId.current++, text: '', type: 'RATING5', options: ['', ''] }])}>
                <span className="ic s">add</span>Tambah pertanyaan ({questions.length}/10)
              </button>
            )}
          </div>
        )}

        {step === 2 && <UnitPicker units={units} value={unitCodes} onChange={setUnitCodes} />}

        <div className="modal-ft">
          <button type="button" className="btn ghost" disabled={busy} onClick={() => { setError(''); if (step) setStep(step - 1); else onClose(); }}>{step ? 'Kembali' : 'Batal'}</button>
          <button type="button" className="btn pri" disabled={busy} onClick={next}>{step < 2 ? 'Lanjut' : busy ? 'Meluncurkan...' : 'Luncurkan & Buat QR'}</button>
        </div>
      </div>
    </div>
  );
}
