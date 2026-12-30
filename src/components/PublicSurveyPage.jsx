import { useEffect, useRef, useState } from 'react';
import { newIdempotencyKey } from '../services/radarApi';
import { publicSurveyApi } from '../services/surveyApi';
import '../survey.css';

/* ─────────────────────────────────────────────────────────────────────────────
 *  Halaman yang dibuka pasien/keluarga dari QR (/s/<token>). TANPA login dan anonim.
 *  SurveyForm dipakai juga oleh layar petugas untuk pratinjau kuesioner.
 * ─────────────────────────────────────────────────────────────────────────────*/

const STORAGE = (token) => `policare-survei-${token}`;
// localStorage bisa diblokir browser (mode privat): pengisian tetap harus jalan.
const remember = (token) => { try { localStorage.setItem(STORAGE(token), '1'); } catch { /* abaikan */ } };
const alreadyFilled = (token) => { try { return !!localStorage.getItem(STORAGE(token)); } catch { return false; } };

export default function PublicSurveyPage({ token }) {
  const [form, setForm] = useState(null);
  const [error, setError] = useState(null);
  const [round, setRound] = useState(0);
  const [filled, setFilled] = useState(() => alreadyFilled(token));

  const load = () => {
    setError(null);
    publicSurveyApi.form(token).then(setForm).catch(setError);
  };
  useEffect(load, [token]);
  useEffect(() => { if (form) document.title = `${form.title} - ${form.hospital}`; }, [form]);

  if (!form) {
    return (
      <div className="sv-page"><div className="sv-wrap"><div className="sv-bd">
        {!error ? <p className="sv-p" role="status">Memuat survei...</p> : (
          <div className="sv-done" role="alert">
            <h1 className="sv-q">{error.status === 404 ? 'Survei tidak ditemukan' : 'Survei belum bisa dibuka'}</h1>
            <p className="sv-p">{error.status === 404 ? 'Pindai ulang kode QR, atau tanyakan kepada petugas.' : error.message}</p>
            {error.status !== 404 && <button className="sv-btn" style={{ flex: 'none', padding: '0 28px' }} onClick={load}>Coba lagi</button>}
          </div>
        )}
      </div></div></div>
    );
  }

  return (
    <div className="sv-page"><div className="sv-wrap">
      <SurveyHeader form={form} />
      {!form.open ? (
        <div className="sv-bd"><div className="sv-done"><h1 className="sv-q">Survei ini sudah ditutup</h1><p className="sv-p">Terima kasih atas perhatian Anda.</p></div></div>
      ) : filled ? (
        <div className="sv-bd"><div className="sv-done">
          <div className="sv-tick" aria-hidden="true">✓</div>
          <h1 className="sv-q">Terima kasih!</h1>
          <p className="sv-p">Jawaban dari HP ini sudah kami terima.</p>
          <button className="sv-btn alt" onClick={() => { setFilled(false); setRound(round + 1); }}>Isi untuk orang lain</button>
        </div></div>
      ) : (
        <SurveyForm key={round} form={form} onSubmit={(body) => publicSurveyApi.submit(token, body)} onDone={() => { remember(token); setFilled(true); }} />
      )}
    </div></div>
  );
}

export function SurveyHeader({ form }) {
  return (
    <div className="sv-hd">
      <div className="sv-hd-h">{form.hospital}</div>
      <div className="sv-hd-t">{form.title}</div>
      <div className="sv-hd-u">{[form.period, form.unit].filter(Boolean).join(' · ')}</div>
    </div>
  );
}

export function SurveyForm({ form, onSubmit, onDone }) {
  const { questions, profile } = form;
  // Urutan langkah: pembuka, tiap pertanyaan, profil (hanya SKM), saran + kirim.
  const steps = ['intro', ...questions, ...(profile.length ? ['profile'] : []), 'finish'];
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState({}); // { U1: { choices: [3], text: '' } }
  const [person, setPerson] = useState({});
  const [suggestion, setSuggestion] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const submissionId = useRef(newIdempotencyKey()); // tetap sama saat dikirim ulang, jadi tidak tersimpan dobel
  const heading = useRef(null);
  useEffect(() => { if (step) heading.current?.focus(); }, [step]); // pembaca layar ikut pindah ke pertanyaan baru

  const current = steps[step];
  const q = typeof current === 'object' ? current : null;
  const answer = q ? answers[q.code] ?? { choices: [], text: '' } : null;
  const setAnswer = (patch) => setAnswers((prev) => ({ ...prev, [q.code]: { ...answer, ...patch } }));
  const canNext = !q || q.type === 'TEXT' || answer.choices.length > 0;

  const choose = (n) => {
    if (q.type !== 'MULTI') return setAnswer({ choices: [n] });
    setAnswer({ choices: answer.choices.includes(n) ? answer.choices.filter((c) => c !== n) : [...answer.choices, n].sort((a, b) => a - b) });
  };

  const send = async () => {
    setSending(true); setError('');
    try {
      const list = questions.flatMap((x) => {
        const a = answers[x.code];
        if (!a) return [];
        const text = x.type === 'TEXT' || askReason(x, a) ? a.text.trim() : '';
        if (x.type === 'TEXT') return text ? [{ code: x.code, text }] : [];
        return [{ code: x.code, choices: a.choices, ...(text ? { text } : {}) }];
      });
      const known = Object.fromEntries(Object.entries(person).filter(([, v]) => v));
      await onSubmit({ submissionId: submissionId.current, answers: list, profile: known, ...(suggestion.trim() ? { suggestion: suggestion.trim() } : {}) });
      onDone();
    } catch (e) {
      setError(e.message);
      setSending(false);
    }
  };

  return (
    <>
      <div className="sv-prog"><div style={{ width: `${(step / (steps.length - 1)) * 100}%` }} /></div>
      <div className="sv-bd">
        {current === 'intro' && (
          <>
            <h1 className="sv-q">Bantu kami memperbaiki pelayanan</h1>
            <p className="sv-p">Ada {questions.length} pertanyaan singkat tentang pelayanan yang Anda terima{form.unit ? <> di <strong>{form.unit}</strong></> : null}.</p>
            <p className="sv-p">Survei ini anonim. Kami tidak meminta nama, nomor telepon, atau nomor rekam medis, dan jawaban Anda tidak memengaruhi pelayanan.</p>
          </>
        )}

        {q && (
          <>
            <div className="sv-step">Pertanyaan {step} dari {questions.length}</div>
            <h1 className="sv-q" id="sv-question" ref={heading} tabIndex={-1} style={{ outline: 'none' }}>{q.text}</h1>
            {q.type === 'MULTI' && <p className="sv-p">Boleh pilih lebih dari satu.</p>}
            {q.type === 'TEXT' ? (
              <label className="sv-lbl">Jawaban Anda (boleh dikosongkan)
                <textarea className="sv-in" rows={5} maxLength={500} value={answer.text} onChange={(e) => setAnswer({ text: e.target.value })} />
              </label>
            ) : (
              <>
                <div className={q.type === 'RATING5' ? 'sv-rate' : 'sv-opts'} role={q.type === 'MULTI' ? 'group' : 'radiogroup'} aria-labelledby="sv-question">
                  {(q.type === 'RATING5' ? ['1', '2', '3', '4', '5'] : q.options).map((label, i) => (
                    <button key={i} type="button" className="sv-opt" role={q.type === 'MULTI' ? 'checkbox' : 'radio'}
                      aria-checked={answer.choices.includes(i + 1)} onClick={() => choose(i + 1)}>
                      {q.type !== 'RATING5' && <span className={`sv-dot ${q.type === 'MULTI' ? 'box' : ''}`} aria-hidden="true" />}
                      {label}
                    </button>
                  ))}
                </div>
                {q.type === 'RATING5' && <div className="sv-ends"><span>1 = Sangat tidak puas</span><span>5 = Sangat puas</span></div>}
                {askReason(q, answer) && (
                  <label className="sv-lbl">Apa alasannya? (boleh dikosongkan)
                    <textarea className="sv-in" rows={3} maxLength={500} value={answer.text} onChange={(e) => setAnswer({ text: e.target.value })} />
                  </label>
                )}
              </>
            )}
          </>
        )}

        {current === 'profile' && (
          <>
            <h1 className="sv-q" ref={heading} tabIndex={-1} style={{ outline: 'none' }}>Sedikit tentang Anda</h1>
            <p className="sv-p">Hanya untuk ringkasan statistik. Boleh dilewati.</p>
            {profile.map((p) => (
              <label key={p.field} className="sv-lbl">{p.label}
                <select className="sv-in" value={person[p.field] ?? ''} onChange={(e) => setPerson({ ...person, [p.field]: e.target.value })}>
                  <option value="">Tidak diisi</option>
                  {p.options.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              </label>
            ))}
          </>
        )}

        {current === 'finish' && (
          <>
            <h1 className="sv-q" ref={heading} tabIndex={-1} style={{ outline: 'none' }}>Ada saran untuk kami?</h1>
            <label className="sv-lbl">Saran Anda (boleh dikosongkan)
              <textarea className="sv-in" rows={5} maxLength={1000} value={suggestion} onChange={(e) => setSuggestion(e.target.value)} />
            </label>
            <p className="sv-p">Mohon tidak menulis nama atau nomor telepon.</p>
            {error && <div className="sv-err" role="alert">{error}</div>}
          </>
        )}
      </div>
      <div className="sv-ft">
        {step > 0 && <button type="button" className="sv-btn alt" disabled={sending} onClick={() => setStep(step - 1)}>Kembali</button>}
        {current === 'finish'
          ? <button type="button" className="sv-btn" disabled={sending} onClick={send}>{sending ? 'Mengirim...' : 'Kirim Jawaban'}</button>
          : <button type="button" className="sv-btn" disabled={!canNext} onClick={() => setStep(step + 1)}>{step === 0 ? 'Mulai' : 'Lanjut'}</button>}
      </div>
    </>
  );
}

/** Alasan ditanyakan hanya untuk dua nilai terendah pada skala SKM, seperti di laporan resmi. */
const askReason = (q, a) => q.type === 'SCALE4' && a.choices[0] <= 2;
