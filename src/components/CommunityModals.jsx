import { useEffect, useState } from 'react';
import { communityApi } from '../services/communityApi';
import { Modal, useSubmit } from './CrisisModals';
import { Empty, ErrorBox, Field } from './SurveyShared';

/* Jendela isian Komunitas Pasien. Kegagalan tampil di jendelanya dan isian tidak hilang. */

export const CATEGORIES = [
  ['PREGNANCY', 'Kehamilan & Persalinan', 'pregnant_woman'], ['POSTPARTUM', 'Pasca Persalinan / Nifas', 'favorite'],
  ['PARENTING', 'Parenting & Tumbuh Kembang', 'child_care'], ['IMMUNIZATION', 'Imunisasi & Gizi', 'vaccines'],
  ['CHRONIC', 'Penyakit Kronis & Risti', 'monitor_heart'], ['OTHER', 'Lainnya', 'groups'],
];
export const RISKS = [['LOW', 'Rendah'], ['MEDIUM', 'Sedang'], ['HIGH', 'Tinggi']];
export const REFERRERS = [['DOCTOR', 'Dokter'], ['NURSE', 'Perawat / Bidan'], ['STAFF', 'Petugas RS'], ['SELF', 'Mendaftar sendiri']];
const ACCESS = [['REFERRAL', 'Rujukan Dokter / Tim Medis'], ['PUBLIC', 'Publik Pasien RSUD Daya'], ['PRIVATE', 'Privat (Undangan Khusus)']];
const STATUSES = [['ACTIVE', 'Aktif'], ['LAUNCHING', 'Launching (persiapan)'], ['ARCHIVED', 'Diarsipkan']];

const area = { fontSize: '12.5px', resize: 'vertical', lineHeight: 1.45, fontWeight: 400 };
const column = { display: 'flex', flexDirection: 'column', gap: '14px' };
const row = { display: 'flex', gap: '12px', flexWrap: 'wrap' };
const options = (list) => list.map(([value, label]) => <option key={value} value={value}>{label}</option>);
const todayWita = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Makassar' });

function useForm(initial) {
  const [form, setForm] = useState(initial);
  const bind = (k) => ({ className: 'inp', value: form[k], onChange: (e) => setForm((f) => ({ ...f, [k]: e.target.value })) });
  return { form, setForm, bind };
}

function Footer({ busy, disabled, submit, tone = 'pri', onClose }) {
  return (
    <div className="modal-ft">
      <button type="button" className="btn ghost" disabled={busy} onClick={onClose}>Batal</button>
      <button type="submit" className={`btn ${tone}`} disabled={busy || disabled}>{busy ? 'Menyimpan...' : submit}</button>
    </div>
  );
}

/** Buat (tanpa `community`) atau ubah komunitas. `names` = nama tim medis yang pernah dipakai, sebagai saran isian. */
export function CommunityModal({ community, names, onClose, onDone }) {
  const c = community;
  const { form, bind } = useForm({
    name: c?.name ?? '', category: c?.category ?? 'PREGNANCY', accessMode: c?.accessMode ?? 'REFERRAL', status: c?.status ?? 'ACTIVE',
    doctorName: c?.doctorName ?? '', doctorRole: c?.doctorRole ?? '', nurseName: c?.nurseName ?? '', nurseRole: c?.nurseRole ?? '',
    quota: c?.quota ?? '', whatsappUrl: c?.whatsappUrl ?? '', description: c?.description ?? '',
  });
  const { busy, error, run } = useSubmit();
  const submit = (e) => {
    e.preventDefault();
    run((key) => communityApi.save(c?.id, { ...form, quota: form.quota === '' ? null : Number(form.quota) }, key), (data) => onDone(data));
  };
  return (
    <Modal icon="group_add" title={c ? 'Ubah Komunitas' : 'Buat Komunitas Pasien Baru'} sub="Grup komunitas yang dibina dokter dan perawat/bidan" width={600} busy={busy} onClose={onClose}>
      <form onSubmit={submit} style={column}>
        {error && <ErrorBox message={error} />}
        <Field label="Nama Komunitas *"><input required maxLength={100} placeholder="Contoh: Komunitas Ibu Menyusui & Laktasi" {...bind('name')} /></Field>
        <div style={row}>
          <Field label="Kategori Medis"><select {...bind('category')}>{options(CATEGORIES)}</select></Field>
          <Field label="Mode Akses"><select {...bind('accessMode')}>{options(ACCESS)}</select></Field>
        </div>
        <div style={{ border: '1.5px solid var(--blue-m)', borderRadius: 'var(--r8)', padding: '14px', background: 'var(--blue-s)', ...column, gap: '10px' }}>
          <div style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--t1)', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span className="ic s" style={{ color: 'var(--blue)' }}>verified_user</span> Tim Medis Pembina (wajib 1 dokter dan 1 perawat/bidan)
          </div>
          <div style={row}>
            <Field label="1. Dokter Penanggung Jawab (DPJP) *"><input required maxLength={100} list="cm-doctors" placeholder="Nama dan gelar dokter" {...bind('doctorName')} /></Field>
            <Field label="Spesialisasi / jabatan"><input maxLength={100} placeholder="Contoh: Dokter Spesialis Kandungan" {...bind('doctorRole')} /></Field>
          </div>
          <div style={row}>
            <Field label="2. Perawat / Bidan Pendamping *"><input required maxLength={100} list="cm-nurses" placeholder="Nama dan gelar" {...bind('nurseName')} /></Field>
            <Field label="Peran pendamping"><input maxLength={100} placeholder="Contoh: Bidan Edukator" {...bind('nurseRole')} /></Field>
          </div>
          <datalist id="cm-doctors">{names.doctors.map((n) => <option key={n} value={n} />)}</datalist>
          <datalist id="cm-nurses">{names.nurses.map((n) => <option key={n} value={n} />)}</datalist>
        </div>
        <div style={row}>
          <Field label="Kuota Pasien (boleh kosong)"><input type="number" min="1" max="1000" {...bind('quota')} /></Field>
          <Field label="Status" hint={form.status === 'ARCHIVED' ? 'Tidak menerima anggota dan kegiatan baru. Datanya tetap tersimpan.' : undefined}><select {...bind('status')}>{options(c ? STATUSES : STATUSES.slice(0, 2))}</select></Field>
        </div>
        <Field label="Link Grup WhatsApp (boleh kosong)"><input type="url" maxLength={200} placeholder="https://chat.whatsapp.com/..." {...bind('whatsappUrl')} /></Field>
        <Field label="Deskripsi & Tujuan Komunitas"><textarea rows="3" maxLength={1000} placeholder="Tuliskan tujuan dan aturan komunitas..." {...bind('description')} style={area} /></Field>
        <Footer busy={busy} submit={c ? 'Simpan perubahan' : 'Buat Komunitas'} onClose={onClose} />
      </form>
    </Modal>
  );
}

export function AddMemberModal({ communities, communityId, onClose, onDone }) {
  const first = communities.find((c) => c.id === communityId) ?? communities[0];
  const { form, setForm, bind } = useForm({
    communityId: first.id, name: '', mrn: '', phone: '', risk: 'LOW', condition: '', referrerType: 'DOCTOR', referrerName: first.doctorName, note: '', consent: false,
  });
  const { busy, error, run } = useSubmit();
  // Nama perujuk terisi dari tim pembina komunitas, dan tetap bisa diganti.
  const suggest = (id, type) => {
    const c = communities.find((x) => x.id === id);
    return { DOCTOR: c.doctorName, NURSE: c.nurseName, SELF: 'Mendaftar sendiri', STAFF: '' }[type];
  };
  const change = (patch) => setForm((f) => { const next = { ...f, ...patch }; return { ...next, referrerName: suggest(next.communityId, next.referrerType) }; });
  const submit = (e) => {
    e.preventDefault();
    const { communityId: target, ...body } = form;
    run((key) => communityApi.addMember(target, body, key), () => onDone(target));
  };
  return (
    <Modal icon="person_add" title="Tambah Anggota Komunitas" sub="Masukkan pasien ke komunitas sesuai kondisi medis dan rujukan" width={620} busy={busy} onClose={onClose}>
      <form onSubmit={submit} style={column}>
        {error && <ErrorBox message={error} />}
        <Field label="Komunitas Tujuan *">
          <select className="inp" value={form.communityId} onChange={(e) => change({ communityId: e.target.value })}>
            {communities.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.categoryLabel})</option>)}
          </select>
        </Field>
        <div style={row}>
          <Field label="Nama Lengkap Pasien *"><input required maxLength={150} autoComplete="off" {...bind('name')} /></Field>
          <Field label="No. Rekam Medis (RM) *"><input required maxLength={50} autoComplete="off" placeholder="Contoh: RM-889099" {...bind('mrn')} /></Field>
        </div>
        <div style={row}>
          <Field label="No. WhatsApp / HP"><input type="tel" maxLength={20} autoComplete="off" placeholder="08xx-xxxx-xxxx" {...bind('phone')} /></Field>
          <Field label="Tingkat Risiko Medis"><select {...bind('risk')}>{options(RISKS)}</select></Field>
        </div>
        <Field label="Diagnosa / Kondisi Medis"><input maxLength={300} autoComplete="off" placeholder="Contoh: G2P1A0 32 minggu" {...bind('condition')} /></Field>
        <div style={{ border: '1px solid var(--line)', borderRadius: 'var(--r8)', padding: '12px', background: 'var(--srf2)', ...column, gap: '10px' }}>
          <div style={row}>
            <Field label="Dirujuk oleh"><select className="inp" value={form.referrerType} onChange={(e) => change({ referrerType: e.target.value })}>{options(REFERRERS)}</select></Field>
            <Field label="Nama perujuk *"><input required maxLength={100} {...bind('referrerName')} /></Field>
          </div>
          <Field label="Catatan Rekomendasi Medis"><input maxLength={1000} placeholder="Contoh: Pantau tekanan darah" {...bind('note')} /></Field>
        </div>
        <label style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', padding: '10px 12px', borderRadius: 'var(--r8)', background: 'var(--green-s)', border: '1px solid var(--green-m)', fontSize: '12px', color: 'var(--t1)', cursor: 'pointer' }}>
          <input type="checkbox" required checked={form.consent} onChange={(e) => setForm({ ...form, consent: e.target.checked })} style={{ marginTop: '2px' }} />
          <span><strong>Pasien sudah setuju bergabung</strong> dan datanya dicatat di komunitas ini. Undangan tidak terkirim otomatis; hubungi pasien lewat tombol kontak di daftar anggota.</span>
        </label>
        <Footer busy={busy} disabled={!form.consent} submit="Masukkan Anggota" onClose={onClose} />
      </form>
    </Modal>
  );
}

export function MoveModal({ member, communities, onClose, onDone }) {
  const [target, setTarget] = useState(communities[0]?.id ?? '');
  const { busy, error, run } = useSubmit();
  return (
    <Modal icon="swap_horiz" title="Pindahkan Komunitas Pasien" sub={`${member.name} (${member.mrn})`} width={480} busy={busy} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); run((key) => communityApi.move(member.id, target, key), () => onDone(target)); }} style={column}>
        {error && <ErrorBox message={error} />}
        {communities.length === 0 ? <Empty>Belum ada komunitas lain yang bisa dituju.</Empty> : (
          <Field label="Pilih Komunitas Tujuan *" hint="Riwayat kehadirannya di komunitas lama tetap tersimpan di sana.">
            <select className="inp" value={target} onChange={(e) => setTarget(e.target.value)}>{communities.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.categoryLabel})</option>)}</select>
          </Field>
        )}
        <Footer busy={busy} disabled={!target} submit="Pindahkan" onClose={onClose} />
      </form>
    </Modal>
  );
}

export function LeaveModal({ member, onClose, onDone }) {
  const [reason, setReason] = useState('');
  const { busy, error, run } = useSubmit();
  return (
    <Modal icon="person_remove" tone="red" title="Keluarkan Anggota" sub={`${member.name} (${member.mrn})`} width={480} busy={busy} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); run((key) => communityApi.leave(member.id, reason, key), () => onDone()); }} style={column}>
        {error && <ErrorBox message={error} />}
        <Field label="Alasan (boleh kosong)" hint="Pasien bisa didaftarkan lagi nanti."><textarea className="inp" rows="3" maxLength={500} style={area} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        <Footer busy={busy} submit="Keluarkan" tone="danger" onClose={onClose} />
      </form>
    </Modal>
  );
}

/** Nomor utuh baru diminta setelah petugas menekan tombol, karena setiap pembukaan dicatat. */
export function ContactModal({ member, community, onClose }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const open = async () => {
    setBusy(true); setError('');
    try { setData((await communityApi.contact(member.id)).data); } catch (err) { setError(err.message); }
    setBusy(false);
  };
  const number = data?.phone?.replace(/\D/g, '').replace(/^0/, '62');
  const text = data && `Halo ${data.name}, kami dari RSUD Daya Kota Makassar. Anda terdaftar di komunitas "${community.name}" yang dibina ${community.doctorName}.${community.whatsappUrl ? ` Silakan bergabung lewat tautan ini: ${community.whatsappUrl}` : ''}`;
  return (
    <Modal icon="chat" tone="green" title="Hubungi Anggota" sub={`${member.name} (${member.mrn})`} width={480} busy={busy} onClose={onClose}>
      <div style={column}>
        {error && <ErrorBox message={error} />}
        {!data && <p style={{ fontSize: '12.5px', color: 'var(--t2)', lineHeight: 1.5 }}>Nama dan nomor HP utuh akan ditampilkan untuk menghubungi pasien ini. Pembukaannya tercatat di Riwayat Aktivitas atas nama Anda.</p>}
        {data && (
          <div style={{ background: 'var(--srf2)', border: '1px solid var(--line)', borderRadius: 'var(--r8)', padding: '12px 14px', fontSize: '13px', lineHeight: 1.7, color: 'var(--t1)' }}>
            <strong>{data.name}</strong><br />No. RM: {data.mrn}<br />No. HP: {data.phone ?? 'Belum dicatat'}
          </div>
        )}
        {number && <p style={{ fontSize: '12px', color: 'var(--t3)', lineHeight: 1.5 }}>Tombol di bawah membuka WhatsApp di perangkat Anda dengan pesan undangan yang sudah terisi. Pesan baru terkirim setelah Anda menekan kirim di WhatsApp.</p>}
        <div className="modal-ft">
          <button type="button" className="btn ghost" disabled={busy} onClick={onClose}>Tutup</button>
          {!data && <button type="button" className="btn pri" disabled={busy} onClick={open}>{busy ? 'Membuka...' : 'Tampilkan kontak'}</button>}
          {number && <a className="btn pri" style={{ textDecoration: 'none' }} href={`https://wa.me/${number}?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer">Buka WhatsApp</a>}
        </div>
      </div>
    </Modal>
  );
}

/** Catat kegiatan yang sudah berlangsung, atau koreksi (`activity` terisi). */
export function ActivityModal({ community, activity, show, onClose, onDone }) {
  const { form, bind } = useForm({ title: activity?.title ?? '', heldOn: activity?.heldOn ?? todayWita() });
  const [people, setPeople] = useState(null);
  const [present, setPresent] = useState(new Set());
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const { busy, error, run } = useSubmit();
  useEffect(() => {
    let alive = true;
    setLoadError('');
    (activity ? communityApi.attendance(activity.id) : communityApi.roster(community.id)).then(({ data }) => {
      if (!alive) return;
      setPeople(data);
      setPresent(new Set(data.filter((p) => p.present).map((p) => p.id)));
    }).catch((err) => alive && setLoadError(err.message));
    return () => { alive = false; };
  }, [activity, community.id, attempt]);

  const toggle = (id) => setPresent((s) => { const next = new Set(s); if (!next.delete(id)) next.add(id); return next; });
  const all = people?.length > 0 && present.size === people.length;
  const submit = (e) => {
    e.preventDefault();
    const body = { ...form, present: [...present] };
    run((key) => (activity ? communityApi.correctActivity(activity.id, body, key) : communityApi.recordActivity(community.id, body, key)), () => onDone());
  };
  return (
    <Modal icon="event_available" title={activity ? 'Koreksi Kegiatan' : 'Catat Kegiatan'} sub={community.name} width={560} busy={busy} onClose={onClose}>
      <form onSubmit={submit} style={column}>
        {error && <ErrorBox message={error} />}
        {loadError && <ErrorBox message={loadError} onRetry={() => setAttempt((n) => n + 1)} />}
        <div style={row}>
          <Field label="Nama kegiatan *"><input required maxLength={150} placeholder="Contoh: Kelas napas persalinan" {...bind('title')} /></Field>
          <Field label="Tanggal berlangsung *"><input type="date" required max={todayWita()} {...bind('heldOn')} /></Field>
        </div>
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', fontWeight: 700, color: 'var(--t2)', marginBottom: '6px' }}>
            <span>Yang hadir ({present.size} dari {people?.length ?? '…'})</span>
            {people?.length > 0 && <button type="button" className="btn ghost xs" onClick={() => setPresent(new Set(all ? [] : people.map((p) => p.id)))}>{all ? 'Kosongkan' : 'Pilih semua'}</button>}
          </div>
          <div style={{ maxHeight: '260px', overflowY: 'auto', border: '1px solid var(--line)', borderRadius: 'var(--r8)' }}>
            {!people && !loadError && <Empty>Memuat anggota...</Empty>}
            {people?.length === 0 && <Empty>Komunitas ini belum punya anggota.</Empty>}
            {people?.map(show).map((p) => (
              <label key={p.id} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '9px 12px', borderBottom: '1px solid var(--line)', fontSize: '12.5px', color: 'var(--t1)', cursor: 'pointer' }}>
                <input type="checkbox" checked={present.has(p.id)} onChange={() => toggle(p.id)} />
                <span style={{ flex: 1 }}>{p.name} <span style={{ color: 'var(--t3)', fontSize: '11px' }}>({p.mrn}) · {p.referrerName}</span></span>
              </label>
            ))}
          </div>
        </div>
        <Footer busy={busy} disabled={!people?.length} submit={activity ? 'Simpan koreksi' : 'Simpan kegiatan'} onClose={onClose} />
      </form>
    </Modal>
  );
}
