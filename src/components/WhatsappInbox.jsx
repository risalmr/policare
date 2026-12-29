/**
 * =============================================================================
 * WHATSAPP INBOX — Kotak masuk WhatsApp di Radar
 *
 * Alur: chat pasien masuk -> petugas memilih pesan -> "Jadikan keluhan" atau "Bukan keluhan".
 * Tidak ada chat yang otomatis menjadi keluhan, karena banyak yang hanya bertanya jadwal atau tarif.
 *
 * Selama nomor rumah sakit belum tersambung ke Meta, tombol "Buat pesan contoh" mengisi kotak masuk
 * dengan chat fiktif. Tombol itu tidak muncul di produksi (ditentukan server: meta.simulation).
 * =============================================================================
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { radarApi, newIdempotencyKey, isUncertainFailure } from '../services/radarApi';
import { SENTIMENT_API, formatTime } from '../services/radarMapper';

const VIEWS = [{ id: 'new', label: 'Perlu ditangani' }, { id: 'handled', label: 'Sudah ditangani' }];
const PAGE_SIZE = 20;
const REFRESH_MS = 30_000; // pesan baru dicek tiap 30 detik selama tab ini terbuka
const CONTENT_MAX = 5000;

const field = { width: '100%', padding: '8px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12.5px', background: 'var(--srf)', color: 'var(--t1)' };
const lab = { display: 'block', fontSize: '11.5px', fontWeight: 600, color: 'var(--t2)', marginBottom: '4px' };
const errorBox = { fontSize: '12px', color: '#991b1b', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 'var(--r6)', padding: '8px 10px' };

const SimulatedBadge = () => <span className="bdg a">Simulasi</span>;

/** Formulir "Jadikan keluhan". Isi awal = gabungan pesan terpilih, boleh dirapikan petugas. */
function ConvertForm({ conversation, messages, departments, categories, onCancel, onDone }) {
  const [content, setContent] = useState(() => messages.map((m) => m.text).join('\n').slice(0, CONTENT_MAX));
  const [departmentId, setDepartmentId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [sentiment, setSentiment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // Kunci dipakai ulang hanya bila hasil kirim tidak pasti (jaringan putus), supaya keluhan tidak tersimpan ganda.
  const submitKey = useRef(null);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError('');
    submitKey.current = submitKey.current || newIdempotencyKey();
    try {
      const res = await radarApi.whatsappConvert(conversation.id, {
        messageIds: messages.map((m) => m.id), departmentId, categoryId, sentiment, content: content.trim(),
      }, submitKey.current);
      onDone(res.data.feedbackId);
    } catch (err) {
      if (!isUncertainFailure(err)) submitKey.current = null;
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} data-testid="wa-convert" style={{ borderTop: '1px solid var(--line)', paddingTop: '12px', marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
      <div style={{ fontWeight: 700, fontSize: '13px' }}>Jadikan keluhan ({messages.length} pesan)</div>
      <div>
        <label style={lab} htmlFor="wa-content">Isi keluhan *</label>
        <textarea id="wa-content" style={field} rows="4" value={content} onChange={(e) => setContent(e.target.value)} maxLength={CONTENT_MAX} required />
        <div style={{ fontSize: '11px', color: 'var(--t3)', marginTop: '3px' }}>Hapus nama, nomor telepon, dan No. RM dari teks. Identitas pengirim sudah tersimpan terpisah.</div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px' }}>
        <div>
          <label style={lab} htmlFor="wa-dept">Unit *</label>
          <select id="wa-dept" style={field} value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} required>
            <option value="">— Pilih unit —</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </div>
        <div>
          <label style={lab} htmlFor="wa-cat">Kategori *</label>
          <select id="wa-cat" style={field} value={categoryId} onChange={(e) => setCategoryId(e.target.value)} required>
            <option value="">— Pilih kategori —</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div>
          <label style={lab} htmlFor="wa-sent">Sentimen *</label>
          <select id="wa-sent" style={field} value={sentiment} onChange={(e) => setSentiment(e.target.value)} required>
            <option value="">— Pilih sentimen —</option>
            {Object.entries(SENTIMENT_API).map(([label, code]) => <option key={code} value={code}>{label}</option>)}
          </select>
        </div>
      </div>
      {error && <div role="alert" style={errorBox}>{error}</div>}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
        <button type="button" className="btn ghost sm" onClick={onCancel} disabled={busy}>Batal</button>
        <button type="submit" className="btn pri sm" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan sebagai keluhan'}</button>
      </div>
    </form>
  );
}

/** Isi satu percakapan. Pasang dengan key={id} supaya pilihan pesan tidak terbawa ke percakapan lain. */
function Thread({ id, version, departments, categories, showName, showPhone, onChanged, onOpenFeedback }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [picked, setPicked] = useState(null); // null = semua pesan baru terpilih
  const [converting, setConverting] = useState(null); // null | pesan yang sedang dijadikan keluhan
  const [busy, setBusy] = useState(false);
  const req = useRef(0);

  const load = useCallback(async () => {
    const n = ++req.current;
    try {
      const res = await radarApi.whatsappConversation(id);
      if (n === req.current) { setData(res.data); setError(''); }
    } catch (err) {
      if (n === req.current) setError(err.message);
    }
  }, [id]);
  useEffect(() => { load(); }, [load, version]);

  if (!data) return <div className="card" style={{ padding: '24px', fontSize: '13px', color: 'var(--t3)' }}>{error ? `Percakapan tidak dapat dimuat: ${error}` : 'Memuat percakapan…'}</div>;

  const fresh = data.messages.filter((m) => m.status === 'NEW');
  const chosen = fresh.filter((m) => !picked || picked.includes(m.id));
  const toggle = (mid) => {
    const now = chosen.map((m) => m.id);
    setPicked(now.includes(mid) ? now.filter((x) => x !== mid) : [...now, mid]);
  };
  const mark = async (ids, status) => {
    setBusy(true); setError('');
    try {
      const res = await radarApi.whatsappMark(id, { messageIds: ids, status });
      req.current++; // abaikan pemuatan lama yang masih berjalan
      setData(res.data); setPicked(null);
      onChanged(status === 'NEW' ? 'Pesan dikembalikan ke daftar yang perlu ditangani.' : 'Pesan ditandai bukan keluhan.');
    } catch (err) {
      setError(err.message);
      load();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card" data-testid="wa-thread">
      <div className="card-hd">
        <div className="card-hd-l">
          <div className="card-title">{data.name ? showName(data.name) : 'Tanpa nama'} {data.simulated && <SimulatedBadge />}</div>
          <div className="card-sub">{data.phone ? showPhone(data.phone) : 'Nomor disembunyikan pengirim'}</div>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '380px', overflowY: 'auto' }}>
        {data.messages.map((m) => {
          const isNew = m.status === 'NEW';
          return (
            <div key={m.id} style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', padding: '9px 12px', borderRadius: 'var(--r8)', border: '1px solid var(--line)', background: isNew ? 'var(--green-s)' : 'var(--srf2)' }}>
              {isNew && (
                <input type="checkbox" aria-label={`Pilih pesan: ${m.text.slice(0, 60)}`} style={{ marginTop: '3px' }}
                  checked={chosen.includes(m)} disabled={!!converting || busy} onChange={() => toggle(m.id)} />
              )}
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: '13px', lineHeight: 1.5, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', color: 'var(--t1)' }}>{m.text}</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', marginTop: '3px', fontSize: '11px', color: 'var(--t3)' }}>
                  <span>{formatTime(m.sentAt)}</span>
                  {m.status === 'CONVERTED' && <span className="bdg g">Jadi keluhan</span>}
                  {m.feedbackId && <button type="button" className="btn ghost xs" onClick={() => onOpenFeedback(m.feedbackId)}>Buka keluhan</button>}
                  {m.status === 'DISMISSED' && (
                    <>
                      <span className="bdg n">Bukan keluhan</span>
                      <button type="button" className="btn ghost xs" disabled={busy} onClick={() => mark([m.id], 'NEW')}>Kembalikan</button>
                    </>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {error && <div role="alert" style={{ ...errorBox, marginTop: '10px' }}>{error}</div>}
      {fresh.length > 0 && !converting && (
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', marginTop: '12px' }}>
          <span style={{ fontSize: '12px', color: 'var(--t2)', marginRight: 'auto' }}>{chosen.length} dari {fresh.length} pesan baru dipilih</span>
          <button type="button" className="btn ghost sm" disabled={busy || !chosen.length} onClick={() => mark(chosen.map((m) => m.id), 'DISMISSED')}>Bukan keluhan</button>
          <button type="button" className="btn pri sm" disabled={busy || !chosen.length} onClick={() => setConverting(chosen)}>Jadikan keluhan</button>
        </div>
      )}
      {converting && (
        <ConvertForm conversation={data} messages={converting} departments={departments} categories={categories}
          onCancel={() => setConverting(null)}
          onDone={(feedbackId) => { setConverting(null); setPicked(null); load(); onChanged('Keluhan tersimpan di Suara Pasien.', feedbackId); }} />
      )}
    </div>
  );
}

export default function WhatsappInbox({ departments, categories, showName, showPhone, onToast, onUnhandled, onConverted, onOpenFeedback }) {
  const [view, setView] = useState('new');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null); // { items, meta }
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);
  const [version, setVersion] = useState(0); // naik = percakapan yang terbuka ikut dimuat ulang
  const [simulating, setSimulating] = useState(false);
  const req = useRef(0); // respons lama yang datang terlambat diabaikan

  const load = useCallback(async () => {
    const n = ++req.current;
    try {
      const res = await radarApi.whatsappConversations({ view, page, pageSize: PAGE_SIZE });
      if (n !== req.current) return;
      if (res.data.length === 0 && page > 1) { setPage(page - 1); return; }
      setData({ items: res.data, meta: res.meta });
      setError('');
      onUnhandled(res.meta.summary.unhandled);
    } catch (err) {
      if (n === req.current) setError(err.message);
    }
  }, [view, page, onUnhandled]);
  useEffect(() => {
    load();
    const t = setInterval(() => { if (!document.hidden) { load(); setVersion((v) => v + 1); } }, REFRESH_MS);
    return () => clearInterval(t);
  }, [load]);

  const simulate = async () => {
    setSimulating(true);
    try {
      const res = await radarApi.whatsappSimulate();
      setView('new'); setPage(1); setSelected(res.data.id);
      if (view === 'new' && page === 1) load();
    } catch (err) {
      onToast(`⚠️ Pesan contoh gagal dibuat: ${err.message}`);
    } finally {
      setSimulating(false);
    }
  };

  const pages = data ? Math.max(1, Math.ceil(data.meta.total / PAGE_SIZE)) : 1;
  return (
    <div className="g23">
      <div className="card">
        <div className="card-hd">
          <div className="card-hd-l">
            <div className="card-title">Kotak Masuk WhatsApp</div>
            <div className="card-sub">Pilih chat yang berisi keluhan. Chat lain tidak masuk ke Radar.</div>
          </div>
          <div className="card-hd-r">
            {data && <span className={`bdg ${data.meta.connected ? 'g' : 'a'}`}><span className="pdot"></span>{data.meta.connected ? 'Webhook aktif' : 'Belum tersambung'}</span>}
          </div>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
          <div className="tabs" style={{ margin: 0 }}>
            {VIEWS.map((v) => (
              <button key={v.id} type="button" className={`tab ${view === v.id ? 'on' : ''}`} style={{ fontSize: '11.5px', padding: '4px 10px' }}
                onClick={() => { if (view !== v.id) { setData(null); setView(v.id); setPage(1); setSelected(null); } }}>{v.label}</button>
            ))}
          </div>
          {data?.meta.simulation && (
            <button type="button" className="btn ghost sm" style={{ marginLeft: 'auto' }} disabled={simulating} onClick={simulate}
              title="Membuat chat fiktif untuk mencoba kotak masuk">{simulating ? 'Membuat…' : '+ Buat pesan contoh'}</button>
          )}
        </div>

        {error && <div role="alert" style={errorBox}>Kotak masuk tidak dapat dimuat: {error}</div>}
        {!error && !data && <div style={{ padding: '24px', textAlign: 'center', fontSize: '13px', color: 'var(--t3)' }}>Memuat…</div>}
        {data?.items.length === 0 && (
          <div style={{ padding: '30px', textAlign: 'center', fontSize: '13px', color: 'var(--t3)' }}>
            {view === 'new' ? 'Tidak ada chat yang perlu ditangani.' : 'Belum ada chat yang ditangani.'}
          </div>
        )}
        <div id="wa-list" style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '560px', overflowY: 'auto' }}>
          {data?.items.map((c) => (
            <button key={c.id} type="button" onClick={() => setSelected(c.id)} aria-pressed={selected === c.id}
              style={{ textAlign: 'left', padding: '10px 12px', borderRadius: 'var(--r8)', border: `1px solid ${selected === c.id ? 'var(--blue)' : 'var(--line)'}`, background: selected === c.id ? 'var(--blue-s)' : 'var(--srf)', cursor: 'pointer', color: 'var(--t1)', font: 'inherit' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                <span style={{ fontWeight: 700, fontSize: '13px' }}>{c.name ? showName(c.name) : 'Tanpa nama'}</span>
                {c.simulated && <SimulatedBadge />}
                {c.newCount > 0 && <span className="bdg g">{c.newCount} baru</span>}
                <span style={{ marginLeft: 'auto', fontSize: '11px', color: 'var(--t3)' }}>{formatTime(c.lastMessageAt)}</span>
              </span>
              <span style={{ display: 'block', marginTop: '3px', fontSize: '12px', color: 'var(--t2)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.preview}</span>
            </button>
          ))}
        </div>
        {pages > 1 && (
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '10px', fontSize: '12px', color: 'var(--t2)', marginTop: '10px' }}>
            <button type="button" className="btn ghost sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Sebelumnya</button>
            Halaman {page} dari {pages}
            <button type="button" className="btn ghost sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>Berikutnya</button>
          </div>
        )}
      </div>

      {selected ? (
        <Thread key={selected} id={selected} version={version} departments={departments} categories={categories}
          showName={showName} showPhone={showPhone} onOpenFeedback={onOpenFeedback}
          onChanged={(message, feedbackId) => { onToast(`✅ ${message}`); load(); if (feedbackId) onConverted(); }} />
      ) : (
        <div className="card" style={{ padding: '30px', textAlign: 'center', fontSize: '13px', color: 'var(--t3)' }}>Pilih chat di daftar untuk membacanya.</div>
      )}
    </div>
  );
}
