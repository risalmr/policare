/**
 * =============================================================================
 * IMPORT MODAL — Impor Google Spreadsheet & Microsoft Excel ke Radar
 *
 * Alur dua langkah (tanpa menyimpan berkas di server di antara langkah):
 *   1) "Periksa berkas"  → POST /imports dryRun=true  → pratinjau (tidak menyimpan apa pun)
 *   2) "Impor N baris"   → POST /imports dryRun=false → menyimpan baris yang valid
 * Baris yang salah dilaporkan (nomor baris, kolom, alasan) dan dilewati; sisanya tetap diimpor.
 *
 *  - Google Spreadsheet : tempel tautan ATAU unggah .csv/.xlsx
 *  - Microsoft Excel    : unggah .xlsx saja
 * =============================================================================
 */
import { useState, useEffect, useRef } from 'react';
import { radarApi } from '../services/radarApi';

const DOMAINS = {
  VOC: { label: 'Keluhan Pasien (VOC)', icon: 'record_voice_over' },
  VOE: { label: 'Masukan Staf (VOE)', icon: 'groups' },
};
const SOURCES = {
  spreadsheet: { label: 'Google Spreadsheet', icon: 'table_view', accept: '.csv,.xlsx', hint: '.csv atau .xlsx' },
  excel: { label: 'Microsoft Excel', icon: 'grid_on', accept: '.xlsx', hint: '.xlsx' },
};
const fmtSize = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const fmtWhen = (iso) => new Date(iso).toLocaleString('id-ID', { timeZone: 'Asia/Makassar', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

export default function ImportModal({ open, initialSource = 'spreadsheet', initialDomain = 'VOC', onClose, onDone, showError }) {
  const [source, setSource] = useState(initialSource);
  const [domain, setDomain] = useState(initialDomain);
  const [file, setFile] = useState(null);
  const [url, setUrl] = useState('');
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(null); // 'check' | 'commit' | 'tpl'
  const [error, setError] = useState('');
  const [history, setHistory] = useState([]);
  const fileRef = useRef(null);

  // Reset setiap kali dibuka.
  useEffect(() => {
    if (!open) return;
    setSource(initialSource); setDomain(initialDomain);
    setFile(null); setUrl(''); setPreview(null); setResult(null); setError(''); setBusy(null);
    radarApi.importHistory().then((r) => setHistory(r.data || [])).catch(() => setHistory([]));
  }, [open, initialSource, initialDomain]);

  if (!open) return null;

  const resetOutcome = () => { setPreview(null); setResult(null); setError(''); };
  const useLink = source === 'spreadsheet' && url.trim() && !file;
  const hasInput = !!file || !!useLink;

  const run = async (dryRun) => {
    setBusy(dryRun ? 'check' : 'commit'); setError('');
    try {
      const res = await radarApi.importData({
        domain, sourceKind: source, dryRun,
        file: file || undefined, url: useLink ? url.trim() : undefined,
      });
      if (dryRun) setPreview(res.data); else { setResult(res.data); setPreview(null); onDone?.(res.data); }
    } catch (err) {
      setError(err.message || 'Gagal memproses berkas.');
    } finally { setBusy(null); }
  };

  const template = async (format) => {
    setBusy('tpl');
    try { await radarApi.downloadTemplate(domain, format); } catch (err) { showError ? showError(err, 'Gagal mengunduh template') : setError(err.message); }
    finally { setBusy(null); }
  };

  const pickFile = (f) => { setFile(f || null); if (f) setUrl(''); resetOutcome(); };
  const t = preview?.totals;
  const lab = { fontSize: 11, color: 'var(--t3)', marginBottom: 4, display: 'block', fontWeight: 600 };
  const chip = (active) => ({
    flex: 1, padding: '9px 10px', borderRadius: 'var(--r10)', cursor: 'pointer', fontSize: 12.5, fontWeight: 700,
    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
    border: `1.5px solid ${active ? '#059669' : 'var(--line)'}`, background: active ? '#ECFDF5' : 'var(--srf)', color: active ? '#065F46' : 'var(--t2)',
  });

  return (
    <div data-testid="import-modal" style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', backdropFilter: 'blur(4px)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div style={{ background: 'var(--srf)', borderRadius: 'var(--r16)', width: '100%', maxWidth: 720, boxShadow: 'var(--sh2)', border: '1px solid var(--line)', overflow: 'hidden', maxHeight: '92vh', display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: '14px 20px', background: '#ECFDF5', borderBottom: '1px solid #A7F3D0', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <h3 style={{ fontSize: 15, fontWeight: 700, color: '#065F46' }}>Impor Data dari Spreadsheet / Excel</h3>
            <div style={{ fontSize: 11, color: '#047857' }}>Periksa dulu (tidak menyimpan), lalu konfirmasi untuk mengimpor baris yang valid.</div>
          </div>
          <button className="btn ghost xs ico" onClick={onClose} aria-label="Tutup">✕</button>
        </div>

        <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14, overflowY: 'auto' }}>
          {result ? (
            <div data-testid="import-result" style={{ border: '1.5px solid #A7F3D0', background: '#F0FDF4', borderRadius: 'var(--r10)', padding: 16 }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: '#065F46' }}>✅ {result.imported} data berhasil diimpor</div>
              <div style={{ fontSize: 12, color: 'var(--t2)', marginTop: 6, lineHeight: 1.6 }}>
                Dilewati: {result.totals.invalid} baris salah, {result.totals.duplicateInFile + result.totals.duplicateExisting} duplikat.
                Data sudah muncul di daftar {DOMAINS[result.domain]?.label}.
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                <button className="btn pri sm" onClick={onClose}>Selesai</button>
                <button className="btn ghost sm" onClick={() => { setFile(null); setUrl(''); resetOutcome(); }}>Impor berkas lain</button>
              </div>
            </div>
          ) : (
            <>
              {/* 1. Sumber */}
              <div>
                <span style={lab}>1. Sumber data</span>
                <div style={{ display: 'flex', gap: 8 }}>
                  {Object.entries(SOURCES).map(([k, v]) => (
                    <button key={k} type="button" style={chip(source === k)} onClick={() => { setSource(k); setFile(null); setUrl(''); resetOutcome(); }}>
                      <span className="ic s">{v.icon}</span> {v.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 2. Jenis data + template */}
              <div>
                <span style={lab}>2. Jenis data</span>
                <div style={{ display: 'flex', gap: 8 }}>
                  {Object.entries(DOMAINS).map(([k, v]) => (
                    <button key={k} type="button" style={chip(domain === k)} onClick={() => { setDomain(k); resetOutcome(); }}>
                      <span className="ic s">{v.icon}</span> {v.label}
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 11.5, color: 'var(--t3)' }}>Belum punya format? Unduh template:</span>
                  <button type="button" className="btn ghost xs" disabled={busy === 'tpl'} onClick={() => template('xlsx')} data-testid="tpl-xlsx"><span className="ic s">download</span> Template Excel (.xlsx)</button>
                  <button type="button" className="btn ghost xs" disabled={busy === 'tpl'} onClick={() => template('csv')} data-testid="tpl-csv"><span className="ic s">download</span> Template CSV</button>
                </div>
              </div>

              {/* 3. Berkas / tautan */}
              <div>
                <span style={lab}>3. {source === 'spreadsheet' ? 'Tempel tautan atau unggah berkas' : 'Unggah berkas Excel'}</span>
                {source === 'spreadsheet' && (
                  <div style={{ marginBottom: 8 }}>
                    <input type="url" data-testid="import-url" value={url} disabled={!!file} placeholder="https://docs.google.com/spreadsheets/d/…"
                      onChange={(e) => { setUrl(e.target.value); resetOutcome(); }}
                      style={{ width: '100%', padding: '8px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: 12.5, background: file ? 'var(--srf2)' : '#fff' }} />
                    <div style={{ fontSize: 11, color: 'var(--t3)', marginTop: 4, lineHeight: 1.5 }}>
                      Di Google Sheets: <b>Bagikan → Siapa saja yang memiliki link → Pelihat</b>. Tab pertama (atau tab yang ada di tautan) yang dibaca. Atau unggah berkas di bawah.
                    </div>
                  </div>
                )}
                <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); pickFile(e.dataTransfer.files?.[0]); }}
                  style={{ border: '1.5px dashed var(--line)', borderRadius: 'var(--r10)', padding: 14, textAlign: 'center', background: 'var(--srf2)' }}>
                  <input ref={fileRef} data-testid="import-file" type="file" accept={SOURCES[source].accept} style={{ display: 'none' }} onChange={(e) => pickFile(e.target.files?.[0])} />
                  {file ? (
                    <div style={{ fontSize: 12.5, color: 'var(--t1)' }}>📄 <b>{file.name}</b> · {fmtSize(file.size)}{' '}
                      <button type="button" className="btn ghost xs" onClick={() => { pickFile(null); if (fileRef.current) fileRef.current.value = ''; }}>Hapus</button></div>
                  ) : (
                    <button type="button" className="btn ghost sm" onClick={() => fileRef.current?.click()}><span className="ic s">upload_file</span> Pilih berkas {SOURCES[source].hint}</button>
                  )}
                  <div style={{ fontSize: 11, color: 'var(--t3)', marginTop: 6 }}>Maks. 5 MB dan 1.000 baris. Format .xls lama tidak didukung — simpan ulang sebagai .xlsx.</div>
                </div>
              </div>

              {error && <div data-testid="import-error" role="alert" style={{ padding: '10px 12px', borderRadius: 'var(--r10)', background: '#FEF2F2', border: '1px solid #FECACA', color: '#B91C1C', fontSize: 12.5 }}>⚠️ {error}</div>}

              {/* Pratinjau */}
              {preview && (
                <div data-testid="import-preview" style={{ border: '1px solid var(--line)', borderRadius: 'var(--r10)', padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ fontSize: 13, fontWeight: 700 }}>Hasil pemeriksaan <span style={{ fontWeight: 400, color: 'var(--t3)' }}>· {preview.source?.name}</span></div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(110px,1fr))', gap: 8 }}>
                    {[['Total baris', t.rows, 'var(--t1)'], ['Siap diimpor', t.valid, '#047857'], ['Salah', t.invalid, t.invalid ? '#B91C1C' : 'var(--t3)'],
                      ['Duplikat di berkas', t.duplicateInFile, 'var(--t2)'], ['Sudah ada', t.duplicateExisting, 'var(--t2)']].map(([l, v, c]) => (
                      <div key={l} style={{ background: 'var(--srf2)', borderRadius: 'var(--r6)', padding: '8px 10px' }}>
                        <div style={{ fontSize: 18, fontWeight: 800, color: c }}>{v}</div><div style={{ fontSize: 10.5, color: 'var(--t3)' }}>{l}</div>
                      </div>))}
                  </div>
                  {preview.columns?.ignored?.length > 0 && (
                    <div style={{ fontSize: 11.5, color: '#92400E', background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: 'var(--r6)', padding: '6px 10px' }}>
                      Kolom tidak dikenali dan diabaikan: {preview.columns.ignored.join(', ')}
                    </div>)}
                  {preview.errors?.length > 0 && (
                    <div>
                      <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Baris bermasalah (akan dilewati)</div>
                      <div style={{ maxHeight: 160, overflowY: 'auto', border: '1px solid var(--line)', borderRadius: 'var(--r6)' }}>
                        <table style={{ width: '100%', fontSize: 11.5, borderCollapse: 'collapse' }}>
                          <thead><tr style={{ background: 'var(--srf2)', textAlign: 'left' }}><th style={{ padding: '5px 8px', width: 60 }}>Baris</th><th style={{ padding: '5px 8px', width: 130 }}>Kolom</th><th style={{ padding: '5px 8px' }}>Masalah</th></tr></thead>
                          <tbody>{preview.errors.map((e, i) => (
                            <tr key={i} style={{ borderTop: '1px solid var(--line)' }}><td style={{ padding: '4px 8px' }}>{e.row}</td><td style={{ padding: '4px 8px' }}>{e.column || '-'}</td><td style={{ padding: '4px 8px' }}>{e.message}</td></tr>))}</tbody>
                        </table>
                      </div>
                      {preview.errorsTruncated && <div style={{ fontSize: 11, color: 'var(--t3)', marginTop: 3 }}>Hanya 100 masalah pertama yang ditampilkan.</div>}
                    </div>)}
                  {preview.sample?.length > 0 && (
                    <div>
                      <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Contoh baris yang akan diimpor</div>
                      <div style={{ overflowX: 'auto', border: '1px solid var(--line)', borderRadius: 'var(--r6)' }}>
                        <table style={{ width: '100%', fontSize: 11.5, borderCollapse: 'collapse' }}>
                          <tbody>{preview.sample.map((s) => (
                            <tr key={s.row} style={{ borderTop: '1px solid var(--line)' }}>
                              <td style={{ padding: '4px 8px' }}>#{s.row}</td><td style={{ padding: "4px 8px", whiteSpace: "nowrap" }}>{fmtWhen(s.date)}</td>
                              <td style={{ padding: '4px 8px' }}>{s.unit} · {s.category}</td><td style={{ padding: '4px 8px' }}>{s.name}</td>
                              <td style={{ padding: '4px 8px', color: 'var(--t3)' }}>{s.excerpt}</td></tr>))}</tbody>
                        </table>
                      </div>
                    </div>)}
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, paddingTop: 10, borderTop: '1px solid var(--line)' }}>
                <button type="button" className="btn ghost" onClick={onClose}>Batal</button>
                <button type="button" className="btn ghost" data-testid="import-check" disabled={!hasInput || !!busy} onClick={() => run(true)}>
                  {busy === 'check' ? 'Memeriksa…' : preview ? 'Periksa ulang' : 'Periksa berkas'}
                </button>
                <button type="button" className="btn pri" data-testid="import-commit" disabled={!preview || t.valid === 0 || !!busy} onClick={() => run(false)} style={{ background: '#059669' }}>
                  {busy === 'commit' ? 'Mengimpor…' : preview ? `Impor ${t.valid} baris` : 'Impor'}
                </button>
              </div>

              {history.length > 0 && (
                <div>
                  <div style={{ fontSize: 11, color: 'var(--t3)', fontWeight: 600, marginBottom: 4 }}>Riwayat impor terakhir</div>
                  <div style={{ fontSize: 11.5, color: 'var(--t2)', display: 'flex', flexDirection: 'column', gap: 2 }}>
                    {history.slice(0, 5).map((h) => (
                      <div key={h.id}>{fmtWhen(h.createdAt)} · {h.type} · {h.rowsImported ?? h.imported ?? 0} data</div>))}
                  </div>
                </div>)}
            </>
          )}
        </div>
      </div>
    </div>
  );
}