import { useState } from 'react';
import { promotionApi } from '../services/promotionApi';
import { Modal, useSubmit } from './CrisisModals';
import { ErrorBox, Field, tanggal } from './SurveyShared';

/* Studio naskah dan jendela isian Promosi & Edukasi. AI belum tersambung: naskah ditulis petugas. */

export const KIND = {
  EDUCATION: { label: 'Edukasi', long: 'Informasi & Edukasi Medis', hint: 'Fokus literasi, tips dokter & SOP (non-komersial)', icon: 'menu_book', color: '#0369a1', soft: '#f0f9ff', line: '#bae6fd' },
  PROMOTION: { label: 'Promosi', long: 'Promosi & Penawaran Layanan', hint: 'Fokus pengenalan layanan & paket RS', icon: 'local_offer', color: '#c2410c', soft: '#fff7ed', line: '#fed7aa' },
};
export const STATUS_BADGE = { DRAFT: 'n', REVIEW: 'a', SCHEDULED: 'b', PUBLISHED: 'g', CANCELLED: 'n' };
const CHANNELS = [
  ['INSTAGRAM', 'Instagram', 'photo_camera'], ['TIKTOK', 'TikTok & Reels', 'videocam'], ['WHATSAPP', 'WhatsApp', 'chat'],
  ['WEBSITE', 'Artikel Website', 'article'], ['SIGNAGE', 'Layar / Poster di RS', 'tv'], ['OTHER', 'Kanal lain', 'campaign'],
];
const SOURCES = [['MANUAL', 'Usulan petugas'], ['RADAR', 'Voice & Feedback'], ['SURVEY', 'Hasil SKM'], ['CLINICAL', 'SOP & update klinis'], ['COMMUNITY', 'Komunitas pasien'], ['MARKET', 'Pengamatan pasar']];
const URGENCIES = [['NORMAL', 'Biasa'], ['HIGH', 'Tinggi'], ['URGENT', 'Sangat tinggi']];
// Kerangka kosong untuk memulai. Bukan tulisan AI dan tidak memuat klaim medis.
const OUTLINE = {
  EDUCATION: '[Pembuka: satu kalimat tentang masalah yang sering dialami pasien]\n\nYang perlu diketahui:\n1. ...\n2. ...\n3. ...\n\nKapan harus ke rumah sakit: ...\n\nKonsultasikan dengan dokter Anda di RSUD Daya Kota Makassar.',
  PROMOTION: '[Pembuka: kebutuhan pasien yang dijawab layanan ini]\n\nYang Anda dapatkan:\n- ...\n- ...\n\nJadwal dan tempat: ...\nBiaya / syarat: ...\nCara mendaftar: ...',
};
const area = { fontSize: '12.5px', resize: 'vertical', lineHeight: 1.5, fontWeight: 400 };
const column = { display: 'flex', flexDirection: 'column', gap: '12px' };
const row = { display: 'flex', gap: '12px', flexWrap: 'wrap' };
const options = (list) => list.map(([value, label]) => <option key={value} value={value}>{label}</option>);
export const todayWita = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Makassar' });

export const KindBadge = ({ kind }) => (
  <span className="bdg" style={{ background: KIND[kind].color, color: '#fff', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px', whiteSpace: 'nowrap' }}>
    <span className="ic s" style={{ fontSize: '12px' }}>{KIND[kind].icon}</span>{KIND[kind].label}
  </span>
);

const blank = { kind: 'EDUCATION', channel: 'INSTAGRAM', title: '', body: '', videoScript: '', hashtags: '', visualNote: '', audience: '' };
const fill = (source) => Object.fromEntries(Object.entries(blank).map(([k, v]) => [k, source?.[k] ?? v]));

/**
 * content = konten yang sedang dibuka (null = naskah baru), idea = ide asal untuk naskah baru.
 * Komponen ini dipasang ulang (key) setiap kali konten atau versinya berganti, jadi isian selalu sesuai naskah di server.
 */
export function Studio({ content, idea, isReadOnly, onSaved, onModal, onNew, onDirty }) {
  const start = fill(content ?? (idea ? { kind: idea.kind, title: idea.topic } : null));
  const [form, setForm] = useState(start);
  const { busy, error, run } = useSubmit();
  const step = useSubmit();
  const change = (patch) => { setForm({ ...form, ...patch }); onDirty(true); };
  const bind = (k) => ({ className: 'inp', value: form[k], disabled: locked, onChange: (e) => change({ [k]: e.target.value }) });
  const locked = isReadOnly || (content && !content.actions.edit);
  const dirty = Object.keys(blank).some((k) => form[k] !== start[k]);
  const k = KIND[form.kind];
  const submit = (e) => {
    e.preventDefault();
    const body = content ? { ...form, version: content.version } : { ...form, ...(idea ? { ideaId: idea.id } : {}) };
    run((key) => promotionApi.save(content?.id, body, key), (data) => onSaved(data, content ? 'Perubahan naskah disimpan.' : 'Naskah disimpan sebagai draf.'));
  };
  const approvedText = content && (content.medical || content.comms || content.status === 'SCHEDULED');

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))', gap: '16px', alignItems: 'start' }}>
      {/* LANGKAH 1: NASKAH */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
          <h3 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--t1)', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span className="ic" style={{ color: '#eb5e28' }}>edit_note</span> Langkah 1: {content ? 'Naskah' : 'Tulis Naskah'}
          </h3>
          {content && !isReadOnly && <button type="button" className="btn ghost sm" onClick={onNew}><span className="ic s">add</span> Naskah baru</button>}
        </div>

        <form onSubmit={submit} style={column}>
          {error && <ErrorBox message={error} />}
          <div role="group" aria-label="Tipe materi" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            {Object.entries(KIND).map(([id, x]) => (
              <button key={id} type="button" disabled={locked} aria-pressed={form.kind === id} onClick={() => change({ kind: id })} style={{
                padding: '10px', borderRadius: '8px', cursor: locked ? 'default' : 'pointer', textAlign: 'left',
                border: form.kind === id ? `2px solid ${x.color}` : '1px solid var(--line2)', background: form.kind === id ? x.soft : 'var(--srf)', color: form.kind === id ? x.color : 'var(--t2)',
              }}>
                <div style={{ fontWeight: 700, fontSize: '12.5px', display: 'flex', alignItems: 'center', gap: '6px' }}><span className="ic s">{x.icon}</span> {x.long}</div>
                <div style={{ fontSize: '11px', color: 'var(--t3)', marginTop: '2px' }}>{x.hint}</div>
              </button>
            ))}
          </div>

          {(idea || content?.ideaTopic) && (
            <div style={{ padding: '10px 12px', background: k.soft, borderRadius: '8px', border: `1px solid ${k.line}`, fontSize: '12px', color: k.color, lineHeight: 1.5 }}>
              📌 <strong>Dari ide:</strong> {idea?.topic ?? content.ideaTopic}
              {idea?.description && <div style={{ color: 'var(--t2)' }}>{idea.description}</div>}
              {idea?.cta && <div style={{ color: 'var(--t2)' }}>Ajakan: {idea.cta}</div>}
            </div>
          )}

          <Field label="Kanal publikasi">
            <select {...bind('channel')}>{options(CHANNELS)}</select>
          </Field>
          <Field label="Judul *"><input required maxLength={200} {...bind('title')} /></Field>
          <Field label="Isi naskah *" hint="Jangan menulis nama atau kasus pasien tertentu.">
            <textarea required rows="10" maxLength={20000} {...bind('body')} style={area} />
          </Field>
          {!locked && !form.body && (
            <button type="button" className="btn ghost sm" style={{ alignSelf: 'flex-start' }} onClick={() => change({ body: OUTLINE[form.kind] })}><span className="ic s">format_list_bulleted</span> Isi dengan kerangka kosong</button>
          )}
          {(form.channel === 'TIKTOK' || form.videoScript) && <Field label="Skrip video (per detik)"><textarea rows="4" maxLength={5000} placeholder={'00-05 dtk: pembuka\n05-30 dtk: penjelasan'} {...bind('videoScript')} style={area} /></Field>}
          <div style={row}>
            <Field label="Tagar"><input maxLength={500} placeholder="#EdukasiKesehatan #RSUDDaya" {...bind('hashtags')} /></Field>
            <Field label="Sasaran"><input maxLength={200} placeholder="Contoh: Ibu hamil trimester 3" {...bind('audience')} /></Field>
          </div>
          <Field label="Arahan visual untuk desainer"><textarea rows="2" maxLength={1000} {...bind('visualNote')} style={area} /></Field>

          {!locked && dirty && approvedText && (
            <div style={{ background: 'var(--amber-s)', border: '1px solid var(--amber-m)', borderRadius: 'var(--r10)', padding: '10px 14px', fontSize: '12px', color: 'var(--t1)' }}>
              Menyimpan perubahan akan membatalkan persetujuan dan jadwalnya, karena yang disetujui adalah naskah sebelumnya.
            </div>
          )}
          {!locked && (
            <button type="submit" className="btn pri" disabled={busy || (content && !dirty)} style={{ background: k.color, padding: '10px', justifyContent: 'center' }}>
              {busy ? 'Menyimpan...' : content ? 'Simpan Perubahan' : 'Simpan sebagai Draf'}
            </button>
          )}
        </form>
      </div>

      {/* LANGKAH 2: VALIDASI */}
      <div className="card">
        <h3 style={{ marginBottom: '12px', fontSize: '15px', fontWeight: 700, color: 'var(--t1)', display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span className="ic" style={{ color: '#10b981' }}>verified_user</span> Langkah 2: Validasi Dokter &amp; Penayangan
        </h3>
        {!content ? (
          <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--t3)', fontSize: '13px' }}>
            <span className="ic" style={{ fontSize: '48px', color: 'var(--line2)', display: 'block', marginBottom: '8px' }}>find_in_page</span>
            Simpan naskah dulu. Setelah itu persetujuan dokter dan jadwal tayang diatur di sini.
          </div>
        ) : (
          <Validation content={content} dirty={dirty} isReadOnly={isReadOnly} step={step} onSaved={onSaved} onModal={onModal} />
        )}
      </div>
    </div>
  );
}

function Validation({ content: c, dirty, isReadOnly, step, onSaved, onModal }) {
  const [copied, setCopied] = useState('');
  const k = KIND[c.kind];
  const copy = async () => {
    try {
      await navigator.clipboard.writeText([c.body, c.hashtags].filter(Boolean).join('\n\n'));
      setCopied('Tersalin');
    } catch {
      setCopied('Gagal menyalin. Blok teksnya lalu salin manual.');
    }
  };
  const approval = (title, about, a) => (
    <div style={{ display: 'flex', gap: '8px', fontSize: '12px', color: 'var(--t1)', lineHeight: 1.5 }}>
      <span className="ic s" style={{ color: a ? '#15803d' : 'var(--t3)', marginTop: '2px' }}>{a ? 'check_circle' : 'radio_button_unchecked'}</span>
      <div><strong>{title}</strong><br />{a ? <>Disetujui <strong>{a.by}</strong>, {tanggal(a.at)}. Bukti: {a.evidence}. Dicatat oleh {a.recorder}.</> : <span style={{ color: 'var(--t3)' }}>{about}</span>}</div>
    </div>
  );
  const button = (action, label, icon, style) => c.actions[action] && (
    <button type="button" className="btn pri" disabled={dirty} style={{ justifyContent: 'center', padding: '10px', ...style }} onClick={() => onModal({ type: action, content: c })}><span className="ic s">{icon}</span> {label}</button>
  );
  return (
    <div style={column}>
      {step.error && <ErrorBox message={step.error} />}
      <div style={{ padding: '12px', background: k.soft, borderRadius: '10px', border: `1px solid ${k.line}` }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
          <KindBadge kind={c.kind} />
          <span style={{ display: 'flex', gap: '8px', alignItems: 'center', fontSize: '11px', color: 'var(--t3)' }}>{c.channelLabel} · versi {c.version} <span className={`bdg ${STATUS_BADGE[c.status]}`}>{c.statusLabel}</span></span>
        </div>
        <div style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--t1)', marginBottom: '8px' }}>{c.title}</div>
        <div style={{ fontSize: '12px', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', color: 'var(--t2)', lineHeight: 1.5, maxHeight: '260px', overflowY: 'auto' }}>{c.body}</div>
        {c.videoScript && <div style={{ marginTop: '10px', padding: '8px', background: '#0f172a', color: '#e2e8f0', borderRadius: '6px', fontSize: '11px', whiteSpace: 'pre-wrap', fontFamily: 'monospace' }}>{c.videoScript}</div>}
        {c.hashtags && <div style={{ marginTop: '10px', fontSize: '11px', color: k.color, fontWeight: 600 }}>{c.hashtags}</div>}
        <div style={{ marginTop: '10px', display: 'flex', gap: '8px', alignItems: 'center', fontSize: '11px', color: 'var(--t3)' }}>
          <button type="button" className="btn ghost xs" onClick={copy}><span className="ic s">content_copy</span> Salin teks</button><span role="status">{copied}</span>
        </div>
      </div>

      <div style={{ padding: '12px', background: '#f0fdf4', borderRadius: '10px', border: '1.5px solid #86efac', ...column, gap: '10px' }}>
        {approval('1. Persetujuan Medis (wajib)', c.kind === 'EDUCATION' ? 'Dokter memastikan informasinya akurat dan sesuai SOP RS.' : 'Dokter penanggung jawab menyetujui klaim layanannya.', c.medical)}
        {approval('2. Persetujuan Humas & Pemasaran', 'Visual, etika komunikasi, dan gaya bahasa sesuai aturan RS.', c.comms)}
        {c.actions.approve && <button type="button" className="btn ghost sm" disabled={dirty} style={{ alignSelf: 'flex-start' }} onClick={() => onModal({ type: 'approve', content: c })}><span className="ic s">how_to_reg</span> Catat persetujuan</button>}
      </div>

      {c.scheduledOn && c.status === 'SCHEDULED' && <p style={{ fontSize: '12.5px', color: c.late ? 'var(--red)' : 'var(--t2)' }}>Jadwal tayang: <strong>{tanggal(c.scheduledOn)}</strong>{c.late && '. Sudah lewat dan belum ditandai tayang.'}</p>}
      {c.publishedOn && <p style={{ fontSize: '12.5px', color: 'var(--t2)' }}>Tayang {tanggal(c.publishedOn)}. {c.publishedUrl && <a href={c.publishedUrl} target="_blank" rel="noopener noreferrer">Buka tayangan</a>}</p>}
      {dirty && !isReadOnly && <p style={{ fontSize: '12px', color: 'var(--amber)' }}>Simpan perubahan naskah dulu sebelum melanjutkan.</p>}

      {c.actions.submit && (
        <button type="button" className="btn pri" disabled={dirty || step.busy} style={{ justifyContent: 'center', padding: '10px' }} onClick={() => step.run((key) => promotionApi.act(c.id, 'submit', null, key), (data) => onSaved(data, 'Naskah menunggu validasi.'))}>
          <span className="ic s">send</span> {step.busy ? 'Mengirim...' : 'Ajukan untuk Validasi'}
        </button>
      )}
      {button('publish', 'Tandai Sudah Tayang', 'task_alt', { background: '#15803d' })}
      {button('schedule', c.status === 'SCHEDULED' ? 'Ubah Jadwal' : 'Masukkan ke Kalender', 'calendar_month')}
      {button('results', c.resultsAt ? 'Perbarui Hasil' : 'Isi Hasil', 'insights')}
      {c.actions.cancel && <button type="button" className="btn ghost sm" onClick={() => onModal({ type: 'cancel', content: c })}>Batalkan konten</button>}
      {isReadOnly && <div style={{ textAlign: 'center', padding: '10px', background: 'var(--srf2)', borderRadius: 'var(--r8)', fontSize: '12px', color: 'var(--t3)', fontWeight: 600 }}>Mode Pantau: penulisan dan penayangan dilakukan Promkes</div>}
    </div>
  );
}

/* ═══ JENDELA ISIAN ═══ */
function Form({ icon, tone, title, sub, submitLabel, danger, send, onClose, onDone, children }) {
  const { busy, error, run } = useSubmit();
  return (
    <Modal icon={icon} tone={tone} title={title} sub={sub} width={520} busy={busy} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); run(send, onDone); }} style={{ ...column, gap: '14px' }}>
        {error && <ErrorBox message={error} />}
        {children}
        <div className="modal-ft">
          <button type="button" className="btn ghost" disabled={busy} onClick={onClose}>{danger ? 'Kembali' : 'Batal'}</button>
          <button type="submit" className={`btn ${danger ? 'danger' : 'pri'}`} disabled={busy}>{busy ? 'Menyimpan...' : submitLabel}</button>
        </div>
      </form>
    </Modal>
  );
}

function useFields(initial) {
  const [form, setForm] = useState(initial);
  return [form, (k) => ({ className: 'inp', value: form[k], onChange: (e) => setForm((f) => ({ ...f, [k]: e.target.value })) })];
}

export function IdeaModal({ initial, onClose, onDone }) {
  const [form, bind] = useFields({ kind: 'EDUCATION', source: 'MANUAL', urgency: 'NORMAL', topic: '', description: '', cta: '', ...initial });
  return (
    <Form icon="lightbulb" title="Catat Ide Konten" sub="Ide disimpan sampai ada yang menulis naskahnya" submitLabel="Simpan ide" send={(key) => promotionApi.createIdea(form, key)} onClose={onClose} onDone={() => onDone('Ide dicatat.')}>
      <div style={row}>
        <Field label="Tipe"><select {...bind('kind')}>{options(Object.entries(KIND).map(([id, x]) => [id, x.long]))}</select></Field>
        <Field label="Urgensi"><select {...bind('urgency')}>{options(URGENCIES)}</select></Field>
      </div>
      <Field label="Topik *"><input required maxLength={200} {...bind('topic')} /></Field>
      <Field label="Latar belakang"><textarea rows="3" maxLength={2000} placeholder="Mengapa topik ini perlu dibuat?" {...bind('description')} style={area} /></Field>
      <div style={row}>
        <Field label="Sumber ide"><select {...bind('source')}>{options(SOURCES)}</select></Field>
        <Field label="Ajakan (CTA)"><input maxLength={200} placeholder="Contoh: Daftar di loket 3" {...bind('cta')} /></Field>
      </div>
    </Form>
  );
}

export function DismissModal({ idea, onClose, onDone }) {
  return (
    <Form icon="delete" tone="red" title="Singkirkan Ide" sub={idea.topic} submitLabel="Singkirkan" danger send={(key) => promotionApi.dismissIdea(idea.id, key)} onClose={onClose} onDone={() => onDone('Ide disingkirkan.')}>
      <p style={{ fontSize: '12.5px', color: 'var(--t2)' }}>Ide ini tidak akan tampil lagi di daftar.</p>
    </Form>
  );
}

/** Tindakan pada satu konten: approve, schedule, publish, cancel, results. */
export function ContentActionModal({ type, content: c, onClose, onDone }) {
  const today = todayWita();
  const [form, bind] = useFields({
    approval: c.medical ? 'COMMS' : 'MEDICAL', approverName: '', evidence: '',
    date: type === 'schedule' && c.scheduledOn >= today ? c.scheduledOn : today, url: '',
    reach: c.reach ?? '', interactions: c.interactions ?? '', bookings: c.bookings ?? '',
  });
  const act = (body) => (key) => promotionApi.act(c.id, type, body, key);
  const common = { sub: c.title, onClose };
  const count = (k) => ({ type: 'number', min: 0, max: 1000000000, required: true, ...bind(k) });

  if (type === 'approve') return (
    <Form {...common} icon="how_to_reg" tone="green" title="Catat Persetujuan" submitLabel="Catat persetujuan" send={act({ type: form.approval, approverName: form.approverName, evidence: form.evidence, version: c.version })} onDone={(d) => onDone(d, 'Persetujuan dicatat.')}>
      <Field label="Jenis persetujuan"><select {...bind('approval')}><option value="MEDICAL">Persetujuan Medis (dokter)</option><option value="COMMS">Persetujuan Humas &amp; Pemasaran</option></select></Field>
      <Field label={form.approval === 'MEDICAL' ? 'Nama dokter yang menyetujui *' : 'Nama yang menyetujui *'}><input required maxLength={100} {...bind('approverName')} /></Field>
      <Field label="Bukti persetujuan *" hint="Nama Anda ikut tercatat sebagai pencatatnya."><input required maxLength={300} placeholder="Contoh: Paraf di naskah cetak 30 Desember" {...bind('evidence')} /></Field>
    </Form>
  );
  if (type === 'schedule') return (
    <Form {...common} icon="calendar_month" title="Jadwalkan Tayang" submitLabel="Simpan jadwal" send={act({ date: form.date })} onDone={(d) => onDone(d, 'Konten masuk kalender.')}>
      <Field label="Tanggal tayang *" hint="Policare tidak menerbitkan otomatis. Terbitkan sendiri di kanalnya pada tanggal ini."><input type="date" required min={today} {...bind('date')} /></Field>
    </Form>
  );
  if (type === 'publish') return (
    <Form {...common} icon="task_alt" tone="green" title="Tandai Sudah Tayang" submitLabel="Tandai tayang" send={act({ date: form.date, url: form.url })} onDone={(d) => onDone(d, 'Konten ditandai sudah tayang.')}>
      <Field label="Tanggal tayang *"><input type="date" required max={today} {...bind('date')} /></Field>
      <Field label="Tautan tayangan (boleh kosong)" hint="Setelah ditandai tayang, naskah tidak bisa diubah lagi."><input type="url" maxLength={500} placeholder="https://..." {...bind('url')} /></Field>
    </Form>
  );
  if (type === 'cancel') return (
    <Form {...common} icon="block" tone="red" title="Batalkan Konten" submitLabel="Ya, batalkan" danger send={act()} onDone={(d) => onDone(d, 'Konten dibatalkan.')}>
      <p style={{ fontSize: '12.5px', color: 'var(--t2)' }}>Konten yang dibatalkan tidak bisa dilanjutkan lagi. Naskahnya tetap bisa dibaca di kalender.</p>
    </Form>
  );
  const promo = c.kind === 'PROMOTION';
  return (
    <Form {...common} icon="insights" title="Isi Hasil Konten" submitLabel="Simpan hasil" send={act({ reach: Number(form.reach), interactions: Number(form.interactions), ...(promo ? { bookings: Number(form.bookings) } : {}) })} onDone={(d) => onDone(d, 'Hasil disimpan.')}>
      <p style={{ fontSize: '12.5px', color: 'var(--t2)' }}>Salin angkanya dari statistik kanal (misalnya Instagram Insights). Isi angka total terbaru, bukan tambahannya.</p>
      <Field label={promo ? 'Tayangan / jangkauan *' : 'Pembaca / jangkauan *'}><input {...count('reach')} /></Field>
      <Field label={promo ? 'Klik *' : 'Interaksi (suka, simpan, bagikan, komentar) *'}><input {...count('interactions')} /></Field>
      {promo && <Field label="Booking yang berasal dari konten ini *"><input {...count('bookings')} /></Field>}
    </Form>
  );
}
