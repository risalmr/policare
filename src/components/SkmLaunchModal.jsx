import { useRef, useState } from 'react';
import { isUncertainFailure, newIdempotencyKey } from '../services/radarApi';
import { surveyApi } from '../services/surveyApi';
import { ErrorBox, Field, UnitPicker } from './SurveyShared';

/** Peluncuran SKM resmi: periode, target, dan titik layanan. Kuesionernya memakai susunan yang tersimpan. */
export default function SkmLaunchModal({ units, onClose, onLaunched }) {
  const now = new Date();
  const [period, setPeriod] = useState(`Tahun ${now.getFullYear()} - Semester ${now.getMonth() < 6 ? 'I' : 'II'}`);
  const [title, setTitle] = useState('Survei Kepuasan Masyarakat (SKM)');
  const [target, setTarget] = useState(384);
  const [endsOn, setEndsOn] = useState('');
  const [unitCodes, setUnitCodes] = useState(units.map((u) => u.code));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const key = useRef(newIdempotencyKey());

  const submit = async (e) => {
    e.preventDefault();
    if (unitCodes.length === 0) { setError('Pilih minimal satu titik layanan.'); return; }
    setBusy(true); setError('');
    try {
      const { data } = await surveyApi.launchSkm({ title: title.trim(), period: period.trim(), targetSample: Number(target), unitCodes, ...(endsOn ? { endsOn } : {}) }, key.current);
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
          <div className="modal-hd-icon" style={{ background: 'var(--blue-s)' }}><span className="ic" style={{ color: 'var(--blue)' }}>verified</span></div>
          <div><div className="modal-title">Luncurkan SKM</div><div className="modal-sub">9 unsur PermenPAN-RB No. 14/2017. Kuesioner tidak bisa diubah lagi setelah diluncurkan.</div></div>
          <button type="button" className="modal-close" title="Tutup" onClick={onClose}><span className="ic s">close</span></button>
        </div>
        <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {error && <ErrorBox message={error} />}
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <Field label="Judul"><input className="inp" required maxLength={150} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
            <Field label="Periode"><input className="inp" required maxLength={100} value={period} onChange={(e) => setPeriod(e.target.value)} /></Field>
          </div>
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <Field label="Target responden" hint="384 cukup untuk populasi besar (Krejcie & Morgan, kesalahan 5%)."><input className="inp" type="number" required min={1} max={100000} value={target} onChange={(e) => setTarget(e.target.value)} /></Field>
            <Field label="Hari terakhir pengisian" hint="Boleh kosong. Survei tetap terbuka sampai Anda menutupnya."><input className="inp" type="date" value={endsOn} onChange={(e) => setEndsOn(e.target.value)} /></Field>
          </div>
          <UnitPicker units={units} value={unitCodes} onChange={setUnitCodes} />
          <div className="modal-ft">
            <button type="button" className="btn ghost" disabled={busy} onClick={onClose}>Batal</button>
            <button type="submit" className="btn pri" disabled={busy}><span className="ic s">rocket_launch</span>{busy ? 'Meluncurkan...' : 'Luncurkan & Buat QR'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
