import { useEffect, useState } from 'react';
import { surveyApi } from '../services/surveyApi';
import { SurveyForm, SurveyHeader } from './PublicSurveyPage';
import { Empty, ErrorBox } from './SurveyShared';

const MAX_EXTRA = 5;
const strip = (qs) => qs.map(({ code, name, text, options }) => ({ code, name, text, options }));
const isElement = (q) => /^U[1-9]$/.test(q.code);

/** Penyunting kuesioner SKM. 9 unsur tidak bisa dihapus; pertanyaan tambahan tidak dihitung ke IKM. */
export default function SkmQuestionnaire({ canEdit, hospital, showToast }) {
  const [saved, setSaved] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);

  const accept = (data) => { setSaved(data); setQuestions(strip(data.questions)); };
  const load = () => { setError(''); surveyApi.template().then((r) => accept(r.data)).catch((e) => setError(e.message)); };
  useEffect(load, []);

  if (!saved) return error ? <ErrorBox message={error} onRetry={load} /> : <Empty>Memuat kuesioner...</Empty>;

  const dirty = JSON.stringify(questions) !== JSON.stringify(strip(saved.questions));
  const patch = (i, change) => setQuestions(questions.map((q, k) => (k === i ? { ...q, ...change } : q)));
  const extras = questions.filter((q) => !isElement(q)).length;
  const add = () => {
    let n = 1;
    while (questions.some((q) => q.code === `T${n}`)) n++;
    setQuestions([...questions, { code: `T${n}`, name: 'Pertanyaan tambahan', text: '', options: ['Tidak Baik', 'Kurang Baik', 'Baik', 'Sangat Baik'] }]);
  };
  const save = async () => {
    if (questions.some((q) => !q.text.trim() || q.options.some((o) => !o.trim()))) { setError('Semua pertanyaan dan pilihan jawaban harus terisi.'); return; }
    setBusy(true); setError('');
    try {
      accept((await surveyApi.saveTemplate(questions)).data);
      showToast?.('Kuesioner tersimpan', 'Berlaku untuk SKM yang diluncurkan berikutnya.');
    } catch (e) { setError(e.message); }
    setBusy(false);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: '240px', fontSize: '12.5px', color: 'var(--t2)' }}>
          Perubahan berlaku untuk SKM berikutnya. Survei yang sedang berjalan tetap memakai kuesioner lamanya.
        </div>
        <button type="button" className="btn ghost sm" onClick={() => setPreview(true)}><span className="ic s">phone_android</span>Pratinjau di HP</button>
        {canEdit && (
          <>
            <button type="button" className="btn ghost sm" disabled={extras >= MAX_EXTRA} onClick={add}><span className="ic s">add</span>Pertanyaan Tambahan</button>
            <button type="button" className="btn ghost sm" onClick={() => setQuestions(strip(saved.defaults))}><span className="ic s">restart_alt</span>Kembalikan ke Baku</button>
            <button type="button" className="btn pri sm" disabled={!dirty || busy} onClick={save}><span className="ic s">save</span>{busy ? 'Menyimpan...' : dirty ? 'Simpan Perubahan' : 'Tersimpan'}</button>
          </>
        )}
      </div>
      {error && <ErrorBox message={error} />}
      {questions.map((q, i) => (
        <div key={q.code} className="card" style={{ padding: '14px 18px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
            <span className={`bdg ${isElement(q) ? 'b' : 'g'}`}>{q.code}</span>
            {isElement(q) ? <strong style={{ fontSize: '13px', color: 'var(--t1)', flex: 1 }}>{q.name}</strong> : (
              <>
                <input className="inp" style={{ flex: 1 }} aria-label="Nama pertanyaan tambahan" maxLength={100} disabled={!canEdit} value={q.name} onChange={(e) => patch(i, { name: e.target.value })} />
                <span style={{ fontSize: '11px', color: 'var(--t3)' }}>Tidak dihitung ke IKM</span>
                {canEdit && <button type="button" className="btn ghost sm" aria-label={`Hapus ${q.code}`} onClick={() => setQuestions(questions.filter((_, k) => k !== i))}><span className="ic s">delete</span></button>}
              </>
            )}
          </div>
          <textarea className="inp" rows={2} style={{ height: 'auto', padding: '8px 12px', width: '100%' }} aria-label={`Teks pertanyaan ${q.code}`} maxLength={500} disabled={!canEdit} value={q.text} placeholder="Tulis pertanyaan..." onChange={(e) => patch(i, { text: e.target.value })} />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '8px', marginTop: '8px' }}>
            {q.options.map((o, j) => (
              <label key={j} style={{ fontSize: '11px', color: 'var(--t3)', fontWeight: 600 }}>Nilai {j + 1}
                <input className="inp" style={{ width: '100%', marginTop: '3px' }} maxLength={100} disabled={!canEdit} value={o} onChange={(e) => patch(i, { options: q.options.map((x, k) => (k === j ? e.target.value : x)) })} />
              </label>
            ))}
          </div>
        </div>
      ))}

      {preview && (
        <div className="modal-overlay" onClick={(e) => e.target.classList.contains('modal-overlay') && setPreview(false)}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: '#fff', fontSize: '12.5px', marginBottom: '8px', gap: '12px' }}>
              <span>Pratinjau. Jawaban di sini tidak disimpan.</span>
              <button type="button" className="btn ghost sm" style={{ background: '#fff' }} onClick={() => setPreview(false)}>Tutup</button>
            </div>
            <div className="sv-frame">
              <SurveyHeader form={{ hospital, title: 'Survei Kepuasan Masyarakat (SKM)', unit: 'Contoh titik layanan' }} />
              <SurveyForm form={{ unit: '', questions: questions.map((q) => ({ ...q, type: 'SCALE4' })), profile: [] }} onSubmit={async () => {}} onDone={() => setPreview(false)} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
