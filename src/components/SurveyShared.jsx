import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import qrcode from 'qrcode-generator';
import { surveyLink } from '../services/surveyApi';
import '../survey.css';

/* Bagian yang dipakai bersama oleh layar-layar Studio Riset. */

export const GRADE_COLOR = { A: '#047857', B: '#1d4ed8', C: '#b45309', D: '#b91c1c' };
export const GRADE_BADGE = { A: 'g', B: 'b', C: 'a', D: 'r' };
export const num = (n, digits = 0) => (n === null || n === undefined ? '—' : n.toLocaleString('id-ID', { minimumFractionDigits: digits, maximumFractionDigits: digits }));
export const tanggal = (iso) => new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Makassar' });

export function StatusBadge({ survey }) {
  if (survey.open) return <span className="bdg g">Berjalan</span>;
  return <span className="bdg n">{survey.status === 'ACTIVE' ? 'Lewat tanggal akhir' : 'Ditutup'}</span>;
}

export function ErrorBox({ message, onRetry }) {
  return (
    <div role="alert" style={{ padding: '12px 16px', borderRadius: '10px', background: 'var(--red-s, #fef2f2)', border: '1px solid #fca5a5', color: '#991b1b', fontSize: '12.5px', display: 'flex', gap: '12px', alignItems: 'center', margin: '0 0 14px' }}>
      <span style={{ flex: 1 }}>{message}</span>
      {onRetry && <button type="button" className="btn ghost sm" onClick={onRetry}>Coba lagi</button>}
    </div>
  );
}

export const Empty = ({ children }) => <div style={{ textAlign: 'center', padding: '32px 16px', color: 'var(--t3)', fontSize: '12.5px' }}>{children}</div>;

/** Batang sebaran jawaban per pilihan. */
export function Distribution({ rows }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
      {rows.map((r) => (
        <div key={r.label} style={{ display: 'grid', gridTemplateColumns: 'minmax(90px, 200px) 1fr 105px', gap: '10px', alignItems: 'center', fontSize: '12px', color: 'var(--t2)' }}>
          <span>{r.label}</span>
          <div style={{ height: '8px', borderRadius: '99px', background: 'var(--srf2)', overflow: 'hidden' }}><div style={{ width: `${r.pct}%`, height: '100%', background: 'var(--blue)' }} /></div>
          <span style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{num(r.count)} ({num(r.pct, 1)}%)</span>
        </div>
      ))}
    </div>
  );
}

/** Cetak `children` saja. Dirender langsung di <body> supaya tidak terpotong oleh wadah layar yang bisa digulir. */
export function PrintPortal({ children, onDone }) {
  useEffect(() => {
    document.body.classList.add('is-printing');
    // Beri waktu React menggambar isi cetakan sebelum dialog cetak dibuka.
    const t = setTimeout(() => { window.print(); onDone(); }, 100);
    return () => { clearTimeout(t); document.body.classList.remove('is-printing'); };
  }, []);
  return createPortal(<div className="print-root">{children}</div>, document.body);
}

function QrCode({ text }) {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  // SVG dibuat pustaka dari alamat kita sendiri (tanpa isian pengguna), jadi aman disisipkan.
  return <div role="img" aria-label="Kode QR survei" dangerouslySetInnerHTML={{ __html: qr.createSvgTag({ cellSize: 4, margin: 16, scalable: true }) }} />;
}

function Standee({ survey, point, hospital }) {
  return (
    <div className="qr-card">
      <div className="qr-h">{hospital}</div>
      <div className="qr-t">{survey.title}</div>
      <div className="qr-u">{point.unitName}</div>
      <QrCode text={surveyLink(point.token)} />
      <div className="qr-n">Pindai dengan kamera HP. Tanpa nama dan tanpa nomor telepon.</div>
    </div>
  );
}

/** Peringatan bila alamat yang sedang dibuka petugas tidak bisa dijangkau HP pasien. */
function reachWarning() {
  const host = window.location.hostname;
  if (host === 'localhost' || host === '127.0.0.1') return 'QR ini mengarah ke komputer Anda sendiri, jadi tidak bisa dibuka dari HP. Buka Policare dari alamat server sebelum mencetak.';
  if (host.endsWith('.ts.net')) return 'QR ini mengarah ke server uji. Hanya HP yang terhubung ke Tailscale yang bisa membukanya, jadi jangan dipasang untuk pasien dulu.';
  return null;
}

export function QrModal({ survey, hospital, onClose }) {
  const [selected, setSelected] = useState(survey.points[0].token);
  const [printing, setPrinting] = useState(null); // daftar titik yang sedang dicetak
  const [copied, setCopied] = useState(false);
  const point = survey.points.find((p) => p.token === selected);
  const warning = reachWarning();

  const copy = async () => {
    try { await navigator.clipboard.writeText(surveyLink(point.token)); setCopied(true); } catch { setCopied(false); }
  };

  return (
    <div className="modal-overlay" onClick={(e) => e.target.classList.contains('modal-overlay') && onClose()}>
      <div className="modal-box" style={{ width: '780px' }}>
        <div className="modal-hd">
          <div className="modal-hd-icon" style={{ background: 'var(--blue-s)' }}><span className="ic" style={{ color: 'var(--blue)' }}>qr_code_2</span></div>
          <div><div className="modal-title">QR Survei per Titik Layanan</div><div className="modal-sub">{survey.title}. Setiap titik punya QR sendiri, jadi asal jawaban tercatat otomatis.</div></div>
          <button type="button" className="modal-close" title="Tutup" onClick={onClose}><span className="ic s">close</span></button>
        </div>
        {warning && <div style={{ padding: '10px 14px', borderRadius: '8px', background: '#fffbeb', border: '1px solid #fcd34d', color: '#92400e', fontSize: '12px', marginBottom: '12px' }}>{warning}</div>}
        {!survey.open && <div style={{ padding: '10px 14px', borderRadius: '8px', background: 'var(--srf2)', color: 'var(--t2)', fontSize: '12px', marginBottom: '12px' }}>Survei ini sudah ditutup. QR masih bisa dibuka, tetapi tidak menerima jawaban.</div>}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
          <div style={{ maxHeight: '420px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {survey.points.map((p) => (
              <button key={p.token} type="button" aria-pressed={p.token === selected} onClick={() => { setSelected(p.token); setCopied(false); }}
                style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', padding: '10px 12px', borderRadius: '8px', cursor: 'pointer', textAlign: 'left', fontSize: '12px', color: 'var(--t1)', fontFamily: 'inherit',
                  background: p.token === selected ? 'var(--blue-s)' : 'var(--srf)', border: `1.5px solid ${p.token === selected ? 'var(--blue)' : 'var(--line2)'}` }}>
                <strong>{p.unitName}</strong><span style={{ color: 'var(--t3)', whiteSpace: 'nowrap' }}>{num(p.responseCount)} jawaban</span>
              </button>
            ))}
          </div>
          <div>
            <Standee survey={survey} point={point} hospital={hospital} />
            <div style={{ fontSize: '11px', color: 'var(--t3)', textAlign: 'center', margin: '10px 0', wordBreak: 'break-all' }}>{surveyLink(point.token)}</div>
          </div>
        </div>
        <div className="modal-ft">
          <button type="button" className="btn ghost" onClick={copy}><span className="ic s">content_copy</span>{copied ? 'Tersalin' : 'Salin Tautan'}</button>
          <button type="button" className="btn ghost" onClick={() => setPrinting([point])}><span className="ic s">print</span>Cetak Titik Ini</button>
          <button type="button" className="btn pri" onClick={() => setPrinting(survey.points)}><span className="ic s">print</span>Cetak Semua ({survey.points.length})</button>
        </div>
      </div>
      {printing && (
        <PrintPortal onDone={() => setPrinting(null)}>
          {printing.map((p) => <div key={p.token} className="qr-sheet"><Standee survey={survey} point={p} hospital={hospital} /></div>)}
        </PrintPortal>
      )}
    </div>
  );
}

/** Pilihan titik layanan (dipakai saat meluncurkan SKM dan survei kustom). */
export function UnitPicker({ units, value, onChange }) {
  const toggle = (code) => onChange(value.includes(code) ? value.filter((c) => c !== code) : [...value, code]);
  const only = (test) => onChange(units.filter(test).map((x) => x.code));
  return (
    <fieldset style={{ border: '1px solid var(--line2)', borderRadius: '10px', padding: '12px', margin: 0 }}>
      <legend style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', padding: '0 6px' }}>Titik layanan ({value.length} dipilih, satu QR per titik)</legend>
      <div style={{ display: 'flex', gap: '6px', marginBottom: '8px', flexWrap: 'wrap' }}>
        <button type="button" className="btn ghost sm" onClick={() => only(() => true)}>Pilih semua</button>
        <button type="button" className="btn ghost sm" onClick={() => only((x) => x.category === 'Poliklinik')}>Hanya poli</button>
        <button type="button" className="btn ghost sm" onClick={() => onChange([])}>Kosongkan</button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: '6px', maxHeight: '210px', overflowY: 'auto' }}>
        {units.map((x) => (
          <label key={x.code} style={{ display: 'flex', gap: '8px', alignItems: 'center', padding: '7px 10px', borderRadius: '8px', cursor: 'pointer', fontSize: '12px', color: 'var(--t1)',
            background: value.includes(x.code) ? 'var(--blue-s)' : 'var(--srf)', border: `1px solid ${value.includes(x.code) ? 'var(--blue)' : 'var(--line2)'}` }}>
            <input type="checkbox" checked={value.includes(x.code)} onChange={() => toggle(x.code)} style={{ accentColor: 'var(--blue)' }} />
            <span><strong>{x.name}</strong><br /><span style={{ fontSize: '10.5px', color: 'var(--t3)' }}>{x.desk}</span></span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Field({ label, hint, children }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', flex: 1, minWidth: '180px' }}>
      {label}{children}
      {hint && <span style={{ fontWeight: 400, fontSize: '11px', color: 'var(--t3)' }}>{hint}</span>}
    </label>
  );
}
