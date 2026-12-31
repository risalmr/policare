import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { activityApi } from '../services/activityApi';

/*  ═══════════════════════════════════════════════════════════════════════
 *  HistoryScreen – Riwayat Aktivitas & Jejak Tindak Lanjut
 *  ═══════════════════════════════════════════════════════════════════════
 *  Isinya catatan resmi di server (GET /activities) dan tidak bisa diubah. Server hanya mengirim
 *  kelompok yang modulnya boleh dibuka pengguna. Pembuat aspirasi anonim tidak pernah dikirim.
 *  ══════════════════════════════════════════════════════════════════════= */

// Asal tampilan dan alur: repo risalmr/policare, commit b5560fa (1 Des 2026), karya author repo tersebut.

// tab = modul asal, tujuan tombol "Buka Modul".
const TYPE_META = {
  correlation:   { label: 'Korelasi & Mutu',    short: 'Korelasi', icon: 'hub',               color: '#0F766E', tab: 'radar' },
  patient_voice: { label: 'Suara Pasien',       short: 'Pasien',   icon: 'record_voice_over', color: '#1D4ED8', tab: 'radar' },
  staff_voice:   { label: 'Aspirasi Nakes',     short: 'Nakes',    icon: 'medical_services',  color: '#065F46', tab: 'radar' },
  crisis:        { label: 'Crisis Management',  short: 'Krisis',   icon: 'emergency',         color: '#B91C1C', tab: 'crisis' },
  task:          { label: 'Tugas Tindak Lanjut', short: 'Tugas',   icon: 'task_alt',          color: '#6D28D9', tab: 'radar' },
  import:        { label: 'Impor Data',         short: 'Impor',    icon: 'upload_file',       color: '#0F766E', tab: 'radar' },
  survey:        { label: 'Survei & Program',   short: 'Survei',   icon: 'biotech',           color: '#92400E', tab: 'survey' },
  community:     { label: 'Komunitas Pasien',   short: 'Komunitas', icon: 'groups',           color: '#1D4ED8', tab: 'community' },
  promotion:     { label: 'Promosi & Edukasi',  short: 'Konten',   icon: 'campaign',          color: '#C2410C', tab: 'promotion' },
  security:      { label: 'Keamanan & Akses',   short: 'Keamanan', icon: 'shield_lock',       color: '#334155', tab: 'roles' },
};

const ZONE = { timeZone: 'Asia/Makassar' };
const dayKey = (d) => new Date(d).toLocaleDateString('en-CA', ZONE);
const dayLabel = (iso) => {
  const key = dayKey(iso);
  if (key === dayKey(Date.now())) return 'Hari Ini';
  if (key === dayKey(Date.now() - 864e5)) return 'Kemarin';
  return new Date(iso).toLocaleDateString('id-ID', { ...ZONE, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
};
const timeLabel = (iso) => `${new Date(iso).toLocaleTimeString('id-ID', { ...ZONE, hour: '2-digit', minute: '2-digit' })} WITA`;

export default function HistoryScreen({
  active,
  activeFilter = 'Semua',
  onChangeFilter,
  onNavigateModule,
  onOpenCrisis
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [q, setQ] = useState(''); // kata cari yang sudah dikirim (jeda 400 ms setelah mengetik)
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [expandedId, setExpandedId] = useState(null);
  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState(null);
  const [state, setState] = useState('loading'); // loading | more | ready | error
  const [error, setError] = useState('');
  const seq = useRef(0); // jawaban lama yang datang terlambat diabaikan

  useEffect(() => {
    const t = setTimeout(() => setQ(searchQuery.trim()), 400);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const load = useCallback(async (page = 1) => {
    const mine = ++seq.current;
    setState(page === 1 ? 'loading' : 'more'); setError('');
    try {
      const res = await activityApi.list({ type: activeFilter === 'Semua' ? '' : activeFilter, q, from, to, page });
      if (mine !== seq.current) return;
      // Catatan baru bisa masuk di antara dua halaman dan menggeser isinya: buang yang sudah tampil.
      setItems((prev) => (page === 1 ? res.data : [...prev, ...res.data.filter((x) => !prev.some((p) => p.id === x.id))]));
      setMeta(res.meta); setState('ready');
    } catch (err) {
      if (mine !== seq.current) return;
      if (page === 1) { setItems([]); setMeta((m) => m && { ...m, total: 0, summary: {} }); }
      setError(err.message); setState('error');
    }
  }, [activeFilter, q, from, to]);

  useEffect(() => { if (active) load(); }, [active, load]);

  const groupedActivities = useMemo(() => {
    const groups = new Map();
    for (const item of items) {
      const key = dayLabel(item.createdAt);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(item);
    }
    return [...groups].map(([group, list]) => ({ group, items: list }));
  }, [items]);

  const isSecurity = activeFilter === 'security';
  const count = (...types) => (!meta || isSecurity ? '–' : types.reduce((n, t) => n + (meta.summary[t] ?? 0), 0));
  const allTypes = Object.keys(TYPE_META).filter((t) => t !== 'security');
  const filtered = !!(q || from || to);
  const options = [
    { key: 'Semua', icon: 'list', label: 'Semua' },
    ...Object.entries(TYPE_META).filter(([key]) => meta?.types.includes(key)).map(([key, m]) => ({ key, icon: m.icon, label: m.short })),
  ];
  const resetFilters = () => { setSearchQuery(''); setQ(''); setFrom(''); setTo(''); onChangeFilter?.('Semua'); };

  if (!active) return null;

  return (
    <div className="screen on" id="s-history">

      {/* ══════════ PAGE HEADER ══════════ */}
      <div className="ph">
        <div className="ph-text">
          <h2>Riwayat Aktivitas</h2>
          <p>
            Catatan resmi dari server: respon pasien, aspirasi nakes, disposisi, tugas, impor data, krisis, dan survei. Tidak bisa diubah atau dihapus.
          </p>
        </div>
        <div className="ph-act">
          <span style={{ fontSize: '11.5px', color: 'var(--t3)', textAlign: 'right' }}>
            <strong style={{ color: 'var(--t1)', fontSize: '18px', fontVariantNumeric: 'tabular-nums' }}>{meta?.total ?? '–'}</strong><br />
            {filtered || activeFilter !== 'Semua' ? 'Log Cocok' : 'Total Log'}
          </span>
        </div>
      </div>

      {/* ══════════ KPI STRIP ══════════ */}
      <div className="kstrip k4">
        <div className="kcard kl">
          <div className="kcard-ic"><span className="ic">history</span></div>
          <div className="kcard-lbl">Total Aktivitas</div>
          <div className="kcard-v">{count(...allTypes)}</div>
          <div className="kcard-d fl">{filtered ? 'Sesuai pencarian' : 'Lintas seluruh modul'}</div>
        </div>
        <div className="kcard kg">
          <div className="kcard-ic"><span className="ic">hub</span></div>
          <div className="kcard-lbl">Korelasi & Akar Masalah</div>
          <div className="kcard-v">{count('correlation')}</div>
          <div className="kcard-d fl">Tinjauan & laporan</div>
        </div>
        <div className="kcard kb">
          <div className="kcard-ic"><span className="ic">record_voice_over</span></div>
          <div className="kcard-lbl">Suara Pasien & Nakes</div>
          <div className="kcard-v">{count('patient_voice', 'staff_voice', 'import')}</div>
          <div className="kcard-d fl">Input, aspirasi & impor</div>
        </div>
        <div className="kcard kr">
          <div className="kcard-ic"><span className="ic">emergency</span></div>
          <div className="kcard-lbl">Krisis & Tugas</div>
          <div className="kcard-v">{count('crisis', 'task')}</div>
          <div className="kcard-d fl">Eskalasi & tindak lanjut</div>
        </div>
      </div>

      {/* ══════════ FILTER TABS + SEARCH ══════════ */}
      <div className="card" style={{ padding: '12px 16px', marginBottom: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>

          {/* Filter pills */}
          <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
            {options.map(opt => {
              const isOn = activeFilter === opt.key;
              const meta = TYPE_META[opt.key];
              return (
                <button
                  key={opt.key}
                  type="button"
                  className={`btn sm ${isOn ? 'pri' : 'ghost'}`}
                  onClick={() => onChangeFilter?.(opt.key)}
                  style={{
                    fontSize: '12px',
                    padding: '5px 11px',
                    borderRadius: 'var(--r6)',
                    ...(isOn && meta ? { background: meta.color, borderColor: meta.color, color: '#fff' } : {})
                  }}
                >
                  <span className="ic s" style={{ fontSize: '14px' }}>{opt.icon}</span>
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Search */}
          <div style={{ position: 'relative', minWidth: '220px', flex: '0 1 280px' }}>
            <span className="ic s" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--t3)', fontSize: '16px' }}>
              search
            </span>
            <input
              type="text"
              className="inp"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Cari aktivitas"
              maxLength={100}
              placeholder="Cari aktivitas, petugas, unit..."
              style={{ paddingLeft: '32px', fontSize: '12px' }}
            />
          </div>
        </div>

        {/* Rentang tanggal */}
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', marginTop: '10px', fontSize: '12px', color: 'var(--t2)' }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            Dari <input type="date" className="inp" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} style={{ width: 'auto', fontSize: '12px' }} />
          </label>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            Sampai <input type="date" className="inp" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} style={{ width: 'auto', fontSize: '12px' }} />
          </label>
          {filtered && <button type="button" className="btn ghost sm" onClick={resetFilters}><span className="ic s">filter_list_off</span> Hapus Filter</button>}
          <button type="button" className="btn ghost sm" style={{ marginLeft: 'auto' }} disabled={state === 'loading'} onClick={() => load()}>↻ Muat Ulang</button>
        </div>
      </div>

      {error && (
        <div role="alert" className="card" style={{ padding: '12px 16px', marginBottom: '16px', borderLeft: '4px solid #dc2626', fontSize: '12.5px', display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span style={{ flex: 1 }}>Riwayat gagal dimuat: {error}</span>
          <button type="button" className="btn ghost sm" onClick={() => load()}>Coba Lagi</button>
        </div>
      )}

      {/* ══════════ TIMELINE ══════════ */}
      {state === 'loading' && items.length === 0 ? (
        <div className="card" style={{ padding: '32px 20px', textAlign: 'center', color: 'var(--t3)', fontSize: '12.5px' }}>Memuat riwayat...</div>
      ) : items.length === 0 ? (!error && (
        <div className="card" style={{ padding: '48px 20px', textAlign: 'center' }}>
          <span className="ic" style={{ fontSize: '40px', color: 'var(--t4)' }}>history_toggle_off</span>
          <div style={{ fontWeight: 700, fontSize: '15px', color: 'var(--t2)', marginTop: '12px' }}>
            {filtered ? 'Tidak Ada yang Cocok' : 'Belum Ada Aktivitas'}
          </div>
          <div style={{ fontSize: '12.5px', color: 'var(--t3)', marginTop: '6px', maxWidth: '360px', margin: '6px auto 0' }}>
            {filtered
              ? 'Coba kata lain atau perlebar rentang tanggal.'
              : activeFilter !== 'Semua'
                ? `Belum ada riwayat untuk kategori "${TYPE_META[activeFilter]?.label || activeFilter}".`
                : 'Riwayat terisi otomatis setiap ada suara pasien, tindak lanjut, impor data, survei, atau krisis yang dicatat.'}
          </div>
          {(filtered || activeFilter !== 'Semua') && (
            <button
              type="button"
              className="btn ghost sm"
              onClick={resetFilters}
              style={{ marginTop: '14px' }}
            >
              <span className="ic s">filter_list_off</span> Tampilkan Semua Aktivitas
            </button>
          )}
        </div>
      )) : (
        <div aria-busy={state === 'loading'} style={{ display: 'flex', flexDirection: 'column', gap: '20px', opacity: state === 'loading' ? 0.55 : 1 }}>
          {groupedActivities.map(({ group, items }) => (
            <div key={group}>

              {/* Date Group Header */}
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                marginBottom: '10px',
                padding: '0 2px'
              }}>
                <span className="ic s" style={{ fontSize: '14px', color: 'var(--t3)' }}>calendar_today</span>
                <span style={{
                  fontSize: '12px',
                  fontWeight: 700,
                  color: 'var(--t2)',
                  textTransform: 'uppercase',
                  letterSpacing: '.06em'
                }}>
                  {group}
                </span>
                <div style={{ flex: 1, height: '1px', background: 'var(--line)' }} />
                <span className="bdg n" style={{ fontSize: '10.5px' }}>
                  {items.length} ditampilkan
                </span>
              </div>

              {/* Timeline Items */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {items.map(item => {
                  const meta = TYPE_META[item.type] || TYPE_META.patient_voice;
                  const summary = [item.unit, item.detail].filter(Boolean).join(' · ');
                  const isExpanded = expandedId === item.id;
                  return (
                    <div
                      key={item.id}
                      className="card interactive"
                      onClick={() => setExpandedId(prev => prev === item.id ? null : item.id)}
                      style={{
                        padding: '14px 16px',
                        borderLeft: `4px solid ${meta.color}`,
                        cursor: 'pointer',
                        transition: 'all .15s ease'
                      }}
                    >
                      {/* Row 1: Icon + Title + Badge + Time */}
                      <div
                        role="button"
                        tabIndex={0}
                        aria-expanded={isExpanded}
                        onKeyDown={(e) => {
                          if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return;
                          e.preventDefault();
                          setExpandedId(isExpanded ? null : item.id);
                        }}
                        style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '12px'
                      }}>
                        {/* Type icon */}
                        <div style={{
                          width: '36px',
                          height: '36px',
                          borderRadius: '10px',
                          background: `${meta.color}12`,
                          border: `1px solid ${meta.color}30`,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0
                        }}>
                          <span className="ic" style={{ color: meta.color, fontSize: '19px' }}>{meta.icon}</span>
                        </div>

                        {/* Title + Module */}
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{
                            fontSize: '13px',
                            fontWeight: 700,
                            color: 'var(--t1)',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis'
                          }}>
                            {item.title}
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px', flexWrap: 'wrap' }}>
                            <span style={{
                              fontSize: '10px',
                              fontWeight: 700,
                              padding: '1px 7px',
                              borderRadius: '10px',
                              background: `${meta.color}14`,
                              color: meta.color,
                              border: `1px solid ${meta.color}28`
                            }}>
                              {meta.label}
                            </span>
                            <span style={{ fontSize: '11px', color: 'var(--t3)' }}>
                              {[item.actor, item.unit].filter(Boolean).join(' · ')}
                            </span>
                          </div>
                        </div>

                        {/* Time + Expand */}
                        <div style={{ textAlign: 'right', flexShrink: 0, display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span style={{ fontSize: '11px', color: 'var(--t3)', fontWeight: 600 }}>
                            {timeLabel(item.createdAt)}
                          </span>
                          <span className="ic s" style={{
                            fontSize: '16px',
                            color: 'var(--t3)',
                            transition: 'transform .15s ease',
                            transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)'
                          }}>
                            expand_more
                          </span>
                        </div>
                      </div>

                      {/* Expanded Detail */}
                      {isExpanded && (
                        <div style={{
                          marginTop: '12px',
                          paddingTop: '12px',
                          borderTop: '1px solid var(--line)',
                          animation: 'fadeup-demo .15s ease'
                        }}>
                          {/* Description */}
                          <div style={{
                            fontSize: '12.5px',
                            color: 'var(--t2)',
                            lineHeight: 1.55,
                            marginBottom: '12px',
                            padding: '10px 12px',
                            background: 'var(--srf2)',
                            borderRadius: 'var(--r8)',
                            border: '1px solid var(--line)'
                          }}>
                            {summary || 'Tidak ada keterangan tambahan.'}
                          </div>

                          {/* Meta pills */}
                          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
                            {item.actor && (
                              <div style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '5px',
                                fontSize: '11.5px',
                                color: 'var(--t2)',
                                background: 'var(--srf2)',
                                border: '1px solid var(--line)',
                                padding: '5px 10px',
                                borderRadius: 'var(--rf)'
                              }}>
                                <span className="ic s" style={{ fontSize: '14px', color: 'var(--t3)' }}>person</span>
                                <strong>{item.actor}</strong>
                              </div>
                            )}
                            {item.target && (
                              <div style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '5px',
                                fontSize: '11.5px',
                                color: 'var(--t2)',
                                background: 'var(--srf2)',
                                border: '1px solid var(--line)',
                                padding: '5px 10px',
                                borderRadius: 'var(--rf)'
                              }}>
                                <span className="ic s" style={{ fontSize: '14px', color: 'var(--t3)' }}>send</span>
                                → <strong>{item.target}</strong>
                              </div>
                            )}

                            {/* Navigate to module */}
                            {onNavigateModule && (
                              <button
                                type="button"
                                className="btn ghost sm"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (item.crisisId) onOpenCrisis?.(item.crisisId);
                                  else onNavigateModule(meta.tab);
                                }}
                                style={{
                                  marginLeft: 'auto',
                                  fontSize: '11px',
                                  padding: '5px 12px',
                                  fontWeight: 600,
                                  color: meta.color,
                                  borderColor: `${meta.color}40`
                                }}
                              >
                                {item.crisisId ? 'Buka Krisis' : 'Buka Modul'} <span className="ic s" style={{ fontSize: '13px' }}>arrow_forward</span>
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
          {meta && items.length < meta.total && (
            <button type="button" className="btn ghost" style={{ alignSelf: 'center' }} disabled={state !== 'ready' && state !== 'error'}
              onClick={() => load(Math.floor(items.length / 30) + 1)}>
              {state === 'more' ? 'Memuat...' : `Muat Lebih Banyak (${items.length} dari ${meta.total})`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
