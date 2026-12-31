import { useCallback, useEffect, useRef, useState } from 'react';
import { communityApi } from '../services/communityApi';
import { PiiMasker } from '../utils/security';
import { ActivityModal, AddMemberModal, CATEGORIES, CommunityModal, ContactModal, LeaveModal, MoveModal, REFERRERS, RISKS } from './CommunityModals';
import { Empty, ErrorBox, tanggal } from './SurveyShared';

/* ─────────────────────────────────────────────────────────────────────────────
 *  CommunityScreen — Komunitas Pasien
 *
 *  Semua data dari server (/communities). Partisipasi dan kehadiran dihitung dari kegiatan yang dicatat petugas.
 *  SIMRS dan WhatsApp belum tersambung: pasien diisi manual dan tidak ada pesan yang terkirim otomatis.
 * ─────────────────────────────────────────────────────────────────────────────*/

const PAGE_SIZE = 20;
const RISK_BADGE = { HIGH: 'r', MEDIUM: 'a', LOW: 'g' };
const STATUS_BADGE = { ACTIVE: 'g', LAUNCHING: 'a', ARCHIVED: 'n' };
const STATUS_COLOR = { ACTIVE: 'var(--green)', LAUNCHING: 'var(--amber)', ARCHIVED: 'var(--t3)' };
const ACCESS_BADGE = { REFERRAL: 'b', PUBLIC: 'g', PRIVATE: 'loy' };
const iconOf = (c) => CATEGORIES.find(([code]) => code === c.category)?.[2] ?? 'groups';
const percent = (v) => (v === null ? '—' : `${v}%`);
const control = { padding: '6px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12px', background: 'var(--srf)', color: 'var(--t1)' };

function Bar({ value, width = 70 }) {
  if (value === null) return <span style={{ fontSize: '11px', color: 'var(--t3)' }}>Belum ada kegiatan</span>;
  return (
    <div style={{ width: `${width}px` }}>
      <div className="bar"><div className={`bf ${value >= 80 ? 'bfg' : value >= 60 ? 'bfb' : 'bfa'}`} style={{ width: `${value}%` }} /></div>
      <div style={{ fontSize: '10px', color: 'var(--t3)', marginTop: '2px', fontWeight: 600 }}>{value}%</div>
    </div>
  );
}

const RiskBadge = ({ m, prefix = '' }) => <span className={`bdg ${RISK_BADGE[m.risk]}`} style={{ fontSize: '9.5px', padding: '1px 6px', flexShrink: 0, whiteSpace: 'nowrap' }}>{prefix}{m.riskLabel}</span>;

export function CommunityScreen({ active, accessLevel = 'ADMIN', isPiiMasked = true, showToast }) {
  const isReadOnly = accessLevel === 'VIEWER';
  const [data, setData] = useState(null); // { items, meta }
  const [error, setError] = useState('');
  const [selectedId, setSelectedId] = useState(null); // null = semua komunitas
  const [version, setVersion] = useState(0); // naik setelah penyimpanan, supaya rincian dimuat ulang
  const [modal, setModal] = useState(null); // { type, ...data }
  const seq = useRef(0);

  const load = useCallback(async () => {
    const mine = ++seq.current;
    try {
      const res = await communityApi.list();
      if (mine === seq.current) { setData({ items: res.data, meta: res.meta }); setError(''); }
    } catch (err) {
      if (mine === seq.current) setError(err.message);
    }
  }, []);
  useEffect(() => { if (active) load(); }, [active, load, version]);

  if (!active) return null;

  // Tombol "Data pasien disamarkan" di atas layar ikut menyamarkan data yang utuh. Yang sudah disamarkan server dibiarkan.
  const show = (m) => ({
    ...m,
    name: !isPiiMasked || m.name.includes('*') ? m.name : PiiMasker.maskName(m.name),
    mrn: !isPiiMasked || m.mrn.includes('*') ? m.mrn : PiiMasker.maskRmNumber(m.mrn),
    phone: !m.phone || !isPiiMasked || m.phone.includes('*') ? m.phone : PiiMasker.maskPhone(m.phone),
  });

  const communities = data?.items ?? [];
  const open = communities.filter((c) => c.status !== 'ARCHIVED');
  const current = communities.find((c) => c.id === selectedId);
  const summary = data?.meta.summary;
  const n = (v) => (summary ? v : '–');
  const names = { doctors: [...new Set(communities.map((c) => c.doctorName))], nurses: [...new Set(communities.map((c) => c.nurseName))] };
  const close = () => setModal(null);
  const saved = (message, goTo) => {
    close();
    if (goTo) setSelectedId(goTo);
    setVersion((v) => v + 1);
    showToast?.('Tersimpan', message, 'success');
  };

  return (
    <div className="screen on" id="s-community">
      {/* HEADER PAGE */}
      <div className="ph" style={{ flexWrap: 'wrap' }}>
        <div className="ph-text" style={{ flex: '1 1 300px' }}>
          <h2>Komunitas Pasien</h2>
          <p>Kelola grup komunitas, tambah anggota oleh dokter &amp; staf medis, dan pantau partisipasi pasien.</p>
        </div>
        <div className="ph-act" style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          {!isReadOnly ? (
            <>
              <button className="btn ghost" disabled={!open.length} onClick={() => setModal({ type: 'member', communityId: selectedId })}>
                <span className="ic s">person_add</span>Tambah Anggota
              </button>
              <button className="btn pri" disabled={!data} onClick={() => setModal({ type: 'community' })}>
                <span className="ic s">group_add</span>Buat Komunitas
              </button>
            </>
          ) : (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '6px 12px', background: 'var(--srf2)', border: '1px solid var(--line)', borderRadius: 'var(--r8)', fontSize: '11.5px', color: 'var(--t3)', fontWeight: 600 }}>
              <span className="ic s" style={{ fontSize: '14px' }}>visibility</span> Mode Pantau Eksekutif (Read-Only)
            </div>
          )}
        </div>
      </div>

      {isReadOnly && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', background: 'var(--blue-s)', border: '1.5px solid var(--blue-m)', padding: '12px 16px', borderRadius: 'var(--r10)', marginBottom: '16px' }}>
          <span className="ic s" style={{ color: 'var(--blue)', fontSize: '20px' }}>groups</span>
          <div style={{ fontSize: '12px', color: 'var(--t1)', lineHeight: 1.4 }}>
            <strong>Mode Pantau:</strong> Anda dapat memantau komunitas, tim pembina, dan partisipasi. Identitas pasien disamarkan dan kondisi medis tidak ditampilkan.
          </div>
        </div>
      )}

      {error && <ErrorBox message={error} onRetry={load} />}

      {/* KEY METRICS STRIP */}
      <div className="kstrip k4">
        <div className="kcard kg">
          <div className="kcard-ic"><span className="ic">groups</span></div>
          <div className="kcard-lbl">Komunitas Berjalan</div>
          <div className="kcard-v">{n(summary?.communities)}</div>
          <div className="kcard-d fl">Tidak termasuk yang diarsipkan</div>
        </div>
        <div className="kcard kg">
          <div className="kcard-ic"><span className="ic">person</span></div>
          <div className="kcard-lbl">Total Anggota</div>
          <div className="kcard-v">{n(summary?.members)}</div>
          <div className="kcard-d fl">Pasien terdaftar aktif</div>
        </div>
        <div className="kcard">
          <div className="kcard-ic"><span className="ic">forum</span></div>
          <div className="kcard-lbl">Kegiatan &amp; Diskusi</div>
          <div className="kcard-v">{n(summary?.activities)}</div>
          <div className="kcard-d fl">{data?.meta.windowDays ?? 90} hari terakhir</div>
        </div>
        <div className="kcard kl">
          <div className="kcard-ic"><span className="ic">health_and_safety</span></div>
          <div className="kcard-lbl">Via Rujukan Dokter</div>
          <div className="kcard-v">{n(summary?.doctorReferral ?? '—')}{typeof summary?.doctorReferral === 'number' && <small>%</small>}</div>
          <div className="kcard-d fl">Dari seluruh anggota aktif</div>
        </div>
      </div>

      {/* COMMUNITY TABS */}
      <div className="tabs" id="comm-tabs" style={{ flexWrap: 'wrap' }}>
        <button className={`tab ${!current ? 'on' : ''}`} onClick={() => setSelectedId(null)}>
          <span className="ic s">grid_view</span>Semua Komunitas ({communities.length})
        </button>
        {communities.map((c) => (
          <button key={c.id} className={`tab ${current?.id === c.id ? 'on' : ''}`} onClick={() => setSelectedId(c.id)}>
            <span className="ic s">{iconOf(c)}</span>
            {c.name}
            <span style={{ background: STATUS_COLOR[c.status], color: '#fff', padding: '1px 7px', borderRadius: 'var(--rf)', fontSize: '10.5px', fontWeight: 700, marginLeft: '4px' }}>{c.members}</span>
          </button>
        ))}
      </div>

      {!data && !error && <div className="card"><Empty>Memuat komunitas...</Empty></div>}
      {data && !current && (
        <Overview
          communities={communities} meta={data.meta} isReadOnly={isReadOnly} show={show}
          onOpen={setSelectedId} onAdd={(id) => setModal({ type: 'member', communityId: id })} onCreate={() => setModal({ type: 'community' })}
        />
      )}
      {current && (
        <Detail key={current.id} c={current} version={version} isReadOnly={isReadOnly} show={show} canMove={open.length > 1} onModal={setModal} />
      )}

      {modal?.type === 'community' && (
        <CommunityModal community={modal.community} names={names} onClose={close} onDone={(c) => saved(modal.community ? 'Perubahan komunitas disimpan.' : 'Komunitas dibuat.', c.id)} />
      )}
      {modal?.type === 'member' && <AddMemberModal communities={open} communityId={modal.communityId} onClose={close} onDone={(id) => saved('Anggota ditambahkan.', id)} />}
      {modal?.type === 'move' && (
        <MoveModal member={modal.member} communities={open.filter((c) => c.id !== modal.member.communityId)} onClose={close} onDone={() => saved('Anggota dipindahkan.')} />
      )}
      {modal?.type === 'leave' && <LeaveModal member={modal.member} onClose={close} onDone={() => saved('Anggota dikeluarkan.')} />}
      {modal?.type === 'contact' && <ContactModal member={modal.member} community={communities.find((c) => c.id === modal.member.communityId)} onClose={close} />}
      {modal?.type === 'activity' && (
        <ActivityModal community={current} activity={modal.activity} show={show} onClose={close} onDone={() => saved(modal.activity ? 'Koreksi kegiatan disimpan.' : 'Kegiatan dicatat.')} />
      )}
    </div>
  );
}

/* ═══ SEMUA KOMUNITAS ═══ */
function Overview({ communities, meta, isReadOnly, show, onOpen, onAdd, onCreate }) {
  const { latest, attention } = meta;
  return (
    <div id="ct-semua" className="comm-panel cp-on">
      <div className="g21">
        <div className="card">
          <div className="card-hd">
            <div className="card-hd-l">
              <div className="card-title">Komunitas &amp; Tim Medis Pembina</div>
              <div className="card-sub">Setiap komunitas dibina oleh Dokter Penanggung Jawab (DPJP) &amp; Perawat/Bidan Pendamping</div>
            </div>
          </div>
          {communities.length === 0 ? (
            <Empty>
              Belum ada komunitas.
              {!isReadOnly && <div style={{ marginTop: '10px' }}><button className="btn pri sm" onClick={onCreate}><span className="ic s">group_add</span> Buat komunitas pertama</button></div>}
            </Empty>
          ) : (
            <table className="tbl">
              <thead><tr><th>Komunitas &amp; Tim Medis</th><th>Akses</th><th>Anggota</th><th>Kegiatan</th><th>Partisipasi</th><th>Status</th><th>Aksi</th></tr></thead>
              <tbody>
                {communities.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <div className="td1" style={{ fontWeight: 600, color: 'var(--t1)' }}>{c.name}</div>
                      <div className="td2" style={{ display: 'flex', flexDirection: 'column', gap: '2px', marginTop: '3px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '11.5px', color: 'var(--blue)' }}>
                          <span className="ic s" style={{ fontSize: '13px' }}>medical_services</span><span><strong>DPJP:</strong> {c.doctorName}</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: 'var(--t3)' }}>
                          <span className="ic s" style={{ fontSize: '13px', color: 'var(--green)' }}>person</span><span><strong>Pendamping:</strong> {c.nurseName}</span>
                        </div>
                      </div>
                    </td>
                    <td><span className={`bdg ${ACCESS_BADGE[c.accessMode]}`}>{c.accessLabel}</span></td>
                    <td><div style={{ fontWeight: 700, color: 'var(--t1)' }}>{c.members}{c.quota ? ` / ${c.quota}` : ''} pasien</div></td>
                    <td>{c.activities}×</td>
                    <td><Bar value={c.participation} width={65} /></td>
                    <td><span className={`bdg ${STATUS_BADGE[c.status]}`}><span className="pdot"></span>{c.statusLabel}</span></td>
                    <td>
                      <div style={{ display: 'flex', gap: '4px' }}>
                        {!isReadOnly && c.status !== 'ARCHIVED' && (
                          <button className="btn ghost xs" title="Tambah anggota ke komunitas ini" onClick={() => onAdd(c.id)}><span className="ic s">person_add</span> Tambah</button>
                        )}
                        <button className="btn ghost xs" onClick={() => onOpen(c.id)}>Lihat →</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="col">
          <div className="card">
            <div className="card-hd">
              <div className="card-hd-l">
                <div className="card-title"><span className="ic s" style={{ color: 'var(--blue)' }}>badge</span> Anggota Terbaru</div>
                <div className="card-sub">Didaftarkan oleh tim medis &amp; petugas</div>
              </div>
            </div>
            {latest.length === 0 && <Empty>Belum ada anggota.</Empty>}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '280px', overflowY: 'auto' }}>
              {latest.map(show).map((m) => (
                <div key={m.id} style={{ padding: '10px 12px', borderRadius: 'var(--r8)', background: 'var(--srf2)', border: '1px solid var(--line)', fontSize: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '6px', fontWeight: 600 }}>
                    <span style={{ color: 'var(--t1)' }}>{m.name} ({m.mrn})</span><RiskBadge m={m} />
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--t3)', marginTop: '2px' }}>Komunitas: <strong>{m.community}</strong></div>
                  <div style={{ fontSize: '11px', color: 'var(--blue)', marginTop: '2px' }}>Perujuk: <strong>{m.referrerName}</strong></div>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <div className="card-hd">
              <div className="card-hd-l">
                <div className="card-title"><span className="ic s" style={{ color: 'var(--loy)' }}>volunteer_activism</span> Perlu Disapa</div>
                <div className="card-sub">Berisiko tinggi dan tidak hadir {attention.missed} kegiatan terakhir</div>
              </div>
            </div>
            {attention.total === 0 ? <Empty>Tidak ada untuk saat ini.</Empty> : (
              <div className="ab loy">
                <div className="ab-hd">{attention.total} pasien perlu dihubungi</div>
                <div className="ab-body" style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '6px' }}>
                  {attention.items.map(show).map((m) => (
                    <div key={m.id} style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', alignItems: 'center' }}>
                      <span><strong>{m.name}</strong><br /><span style={{ fontSize: '11px' }}>{m.community}</span></span>
                      <button className="btn ghost xs" onClick={() => onOpen(m.communityId)}>Lihat →</button>
                    </div>
                  ))}
                  {attention.total > attention.items.length && <span style={{ fontSize: '11px' }}>dan {attention.total - attention.items.length} pasien lainnya</span>}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ═══ RINCIAN SATU KOMUNITAS ═══ */
function Detail({ c, version, isReadOnly, show, canMove, onModal }) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState({ q: '', risk: '', referrer: '', page: 1 });
  const [list, setList] = useState(null); // { items, total }
  const [listError, setListError] = useState('');
  const [activities, setActivities] = useState(null);
  const [activityError, setActivityError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const isOpen = c.status !== 'ARCHIVED';

  useEffect(() => {
    const t = setTimeout(() => setFilter((f) => (f.q === search.trim() ? f : { ...f, q: search.trim(), page: 1 })), 400);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    let alive = true; // jawaban filter lama yang terlambat datang diabaikan
    communityApi.members(c.id, { ...filter, pageSize: PAGE_SIZE }).then(({ data, meta }) => {
      if (!alive) return;
      const last = Math.max(1, Math.ceil(meta.total / PAGE_SIZE));
      if (filter.page > last) setFilter((f) => ({ ...f, page: last })); // anggota terakhir di halaman ini baru saja keluar
      else { setList({ items: data, total: meta.total }); setListError(''); }
    }).catch((err) => alive && setListError(err.message));
    return () => { alive = false; };
  }, [c.id, filter, version, attempt]);

  useEffect(() => {
    let alive = true;
    communityApi.activities(c.id).then(({ data }) => { if (alive) { setActivities(data); setActivityError(''); } }).catch((err) => alive && setActivityError(err.message));
    return () => { alive = false; };
  }, [c.id, version, attempt]);

  const pick = (key) => (e) => setFilter({ ...filter, [key]: e.target.value, page: 1 });
  const filtered = filter.q || filter.risk || filter.referrer;
  const pages = list ? Math.max(1, Math.ceil(list.total / PAGE_SIZE)) : 1;
  const retry = () => setAttempt((x) => x + 1);

  return (
    <div className="comm-panel cp-on">
      <div className="card" style={{ marginBottom: '16px' }}>
        <div className="card-hd" style={{ flexWrap: 'wrap', gap: '10px' }}>
          <div className="card-hd-l">
            <div className="card-title" style={{ fontSize: '15px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span className="ic" style={{ color: 'var(--blue)' }}>{iconOf(c)}</span>{c.name}
            </div>
            <div className="card-sub" style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', marginTop: '4px' }}>
              <span>👨‍⚕️ <strong>Dokter DPJP:</strong> {c.doctorName}{c.doctorRole && ` (${c.doctorRole})`}</span>
              <span>👩‍⚕️ <strong>Perawat/Bidan:</strong> {c.nurseName}{c.nurseRole && ` (${c.nurseRole})`}</span>
              <span>🔒 <strong>Mode:</strong> {c.accessLabel}</span>
            </div>
          </div>
          <div className="card-hd-r" style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            <span className={`bdg ${STATUS_BADGE[c.status]}`}><span className="pdot"></span>{c.statusLabel}</span>
            {c.whatsappUrl && <a className="btn ghost sm" style={{ textDecoration: 'none' }} href={c.whatsappUrl} target="_blank" rel="noopener noreferrer">Grup WhatsApp</a>}
            {!isReadOnly && <button className="btn ghost sm" onClick={() => onModal({ type: 'community', community: c })}><span className="ic s">edit</span> Ubah</button>}
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', background: 'var(--srf2)', padding: '12px 14px', borderRadius: 'var(--r8)', border: '1px solid var(--line)', marginBottom: '14px' }}>
          {[
            [c.members + (c.quota ? ` / ${c.quota}` : ''), c.quota ? 'Anggota / Kuota' : 'Total Anggota'],
            [percent(c.participation), 'Partisipasi 90 Hari', 'var(--green)'],
            [c.activities, 'Kegiatan 90 Hari', 'var(--blue)'],
          ].map(([v, l, color]) => <div key={l} className="mp" style={{ flex: '1 1 110px' }}><div className="v" style={{ color }}>{v}</div><div className="l">{l}</div></div>)}
        </div>
        {c.description && <p style={{ fontSize: '12.5px', color: 'var(--t2)', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>{c.description}</p>}
      </div>

      {/* DAFTAR ANGGOTA */}
      <div className="card" style={{ marginBottom: '16px' }}>
        <div className="card-hd" style={{ flexWrap: 'wrap', gap: '10px' }}>
          <div className="card-hd-l">
            <div className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span className="ic s" style={{ color: 'var(--blue)' }}>badge</span>Daftar Anggota ({list?.total ?? '…'})
            </div>
            <div className="card-sub">Kehadiran dihitung sejak pasien bergabung di komunitas ini</div>
          </div>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            <input type="search" aria-label="Cari anggota" placeholder={isReadOnly ? 'Cari nama perujuk...' : 'Cari nama / RM / kondisi / perujuk...'} value={search} onChange={(e) => setSearch(e.target.value)} style={{ ...control, width: '220px' }} />
            <select aria-label="Filter risiko" value={filter.risk} onChange={pick('risk')} style={control}>
              <option value="">Semua Tingkat Risiko</option>{RISKS.map(([v, l]) => <option key={v} value={v}>Risiko {l}</option>)}
            </select>
            <select aria-label="Filter perujuk" value={filter.referrer} onChange={pick('referrer')} style={control}>
              <option value="">Semua Perujuk</option>{REFERRERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            {!isReadOnly && isOpen && <button className="btn pri sm" onClick={() => onModal({ type: 'member', communityId: c.id })}><span className="ic s">person_add</span> Tambah Anggota</button>}
          </div>
        </div>

        {listError && <ErrorBox message={listError} onRetry={retry} />}
        {!list && !listError && <Empty>Memuat anggota...</Empty>}
        {list?.items.length === 0 && (
          <Empty>
            {filtered ? 'Tidak ada anggota yang cocok dengan pencarian ini.' : 'Komunitas ini belum punya anggota.'}
            {filtered && <div style={{ marginTop: '10px' }}><button className="btn ghost sm" onClick={() => { setSearch(''); setFilter({ q: '', risk: '', referrer: '', page: 1 }); }}>Reset Filter</button></div>}
          </Empty>
        )}
        {list?.items.length > 0 && (
          <table className="tbl">
            <thead><tr><th>Pasien &amp; No. RM</th><th>Kondisi Medis &amp; Risiko</th><th>Perujuk</th><th>Tgl Masuk</th><th>Kehadiran</th>{!isReadOnly && <th>Aksi</th>}</tr></thead>
            <tbody>
              {list.items.map(show).map((m) => (
                <tr key={m.id}>
                  <td>
                    <div className="td1" style={{ fontWeight: 600, color: 'var(--t1)' }}>{m.name}</div>
                    <div className="td2" style={{ fontSize: '11px', color: 'var(--t3)' }}>{m.mrn}{m.phone && ` · 📲 ${m.phone}`}</div>
                  </td>
                  <td>
                    {m.condition && <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--t1)' }}>{m.condition}</div>}
                    {m.note && <div style={{ fontSize: '11px', color: 'var(--t3)' }}>{m.note}</div>}
                    <div style={{ marginTop: '2px' }}><RiskBadge m={m} prefix="Risiko " /></div>
                  </td>
                  <td>
                    <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--blue)' }}>{m.referrerName}</div>
                    <div style={{ fontSize: '10.5px', color: 'var(--t3)' }}>{m.referrerLabel} · dicatat {m.addedBy}</div>
                  </td>
                  <td>{tanggal(m.joinedAt)}</td>
                  <td>
                    <Bar value={m.attendance} />
                    {m.invited > 0 && <div style={{ fontSize: '10px', color: 'var(--t3)' }}>{m.present} dari {m.invited} kegiatan</div>}
                  </td>
                  {!isReadOnly && (
                    <td>
                      <div style={{ display: 'flex', gap: '4px' }}>
                        <button className="btn ghost xs ico" title="Hubungi pasien" aria-label={`Hubungi ${m.name}`} onClick={() => onModal({ type: 'contact', member: m })}><span className="ic s" style={{ color: '#10b981' }}>chat</span></button>
                        {canMove && <button className="btn ghost xs ico" title="Pindahkan ke komunitas lain" aria-label={`Pindahkan ${m.name}`} onClick={() => onModal({ type: 'move', member: m })}><span className="ic s" style={{ color: 'var(--blue)' }}>swap_horiz</span></button>}
                        <button className="btn ghost xs ico" title="Keluarkan anggota" aria-label={`Keluarkan ${m.name}`} onClick={() => onModal({ type: 'leave', member: m })}><span className="ic s" style={{ color: 'var(--red)' }}>person_remove</span></button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {pages > 1 && (
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '12px', marginTop: '12px', fontSize: '12px', color: 'var(--t2)' }}>
            <button className="btn ghost sm" disabled={filter.page <= 1} onClick={() => setFilter({ ...filter, page: filter.page - 1 })}>← Sebelumnya</button>
            Halaman {filter.page} dari {pages}
            <button className="btn ghost sm" disabled={filter.page >= pages} onClick={() => setFilter({ ...filter, page: filter.page + 1 })}>Berikutnya →</button>
          </div>
        )}
      </div>

      {/* KEGIATAN */}
      <div className="card">
        <div className="card-hd" style={{ flexWrap: 'wrap', gap: '10px' }}>
          <div className="card-hd-l">
            <div className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><span className="ic s" style={{ color: 'var(--blue)' }}>event_available</span>Kegiatan &amp; Kehadiran</div>
            <div className="card-sub">Kelas, pertemuan, atau diskusi yang sudah berlangsung. Menampilkan 50 terbaru.</div>
          </div>
          {!isReadOnly && isOpen && <button className="btn pri sm" disabled={!c.members} title={c.members ? undefined : 'Tambah anggota dulu'} onClick={() => onModal({ type: 'activity' })}><span className="ic s">add</span> Catat Kegiatan</button>}
        </div>
        {activityError && <ErrorBox message={activityError} onRetry={retry} />}
        {!activities && !activityError && <Empty>Memuat kegiatan...</Empty>}
        {activities?.length === 0 && <Empty>Belum ada kegiatan. Partisipasi mulai terhitung setelah kegiatan pertama dicatat.</Empty>}
        {activities?.length > 0 && (
          <table className="tbl">
            <thead><tr><th>Kegiatan</th><th>Tanggal</th><th>Hadir</th><th>Partisipasi</th>{!isReadOnly && <th>Aksi</th>}</tr></thead>
            <tbody>
              {activities.map((a) => (
                <tr key={a.id}>
                  <td style={{ fontWeight: 600, color: 'var(--t1)' }}>{a.title}</td>
                  <td>{tanggal(a.heldOn)}</td>
                  <td>{a.present} dari {a.invited}</td>
                  <td><Bar value={a.attendance} /></td>
                  {!isReadOnly && <td><button className="btn ghost xs" onClick={() => onModal({ type: 'activity', activity: a })}>Koreksi</button></td>}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
