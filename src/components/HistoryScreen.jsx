import { useState, useMemo } from 'react';

/*  ═══════════════════════════════════════════════════════════════════════
 *  HistoryScreen – Riwayat Aktivitas & Jejak Tindak Lanjut
 *  ═══════════════════════════════════════════════════════════════════════
 *  Catatan terpusat seluruh aksi lintas modul Policare:
 *    • Disposisi akar masalah (korelasi 360°)
 *    • Input suara pasien manual & impor spreadsheet
 *    • Aspirasi internal nakes (VOE)
 *    • Eskalasi & penanganan krisis
 *    • Outreach WhatsApp & loyalitas
 *    • Survei & riset SKM
 *  ══════════════════════════════════════════════════════════════════════= */

// Asal tampilan dan alur: repo risalmr/policare, commit b5560fa (1 Des 2026), karya author repo tersebut.
// Isinya masih di memori browser (hilang saat dimuat ulang). Saat T19 diganti catatan dari server.

const TYPE_META = {
  correlation:   { label: 'Korelasi & Mutu',      icon: 'hub',               color: '#0F766E', cssVar: 'kl' },
  patient_voice: { label: 'Suara Pasien',          icon: 'record_voice_over', color: '#1D4ED8', cssVar: 'kb' },
  staff_voice:   { label: 'Aspirasi Nakes',        icon: 'medical_services',  color: '#065F46', cssVar: 'kg' },
  import:        { label: 'Impor Data',            icon: 'upload_file',       color: '#0F766E', cssVar: 'kg' },
  crisis:        { label: 'Crisis Management',     icon: 'emergency',         color: '#B91C1C', cssVar: 'kr' },
  outreach:      { label: 'Relasi & Outreach',     icon: 'chat',              color: '#1D4ED8', cssVar: 'kl' },
  survey:        { label: 'Survei & Program',      icon: 'biotech',           color: '#92400E', cssVar: 'ka' }
};

export default function HistoryScreen({
  active,
  activities = [],
  activeFilter = 'Semua',
  onChangeFilter,
  onNavigateModule
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedId, setExpandedId] = useState(null);

  const FILTER_OPTIONS = [
    { key: 'Semua',         icon: 'list',               label: 'Semua' },
    { key: 'correlation',   icon: 'hub',                label: 'Korelasi' },
    { key: 'patient_voice', icon: 'record_voice_over',  label: 'Pasien' },
    { key: 'staff_voice',   icon: 'medical_services',   label: 'Nakes' },
    { key: 'crisis',        icon: 'emergency',          label: 'Krisis' },
    { key: 'import',        icon: 'upload_file',        label: 'Impor' },
    { key: 'outreach',      icon: 'chat',               label: 'Outreach' },
    { key: 'survey',        icon: 'biotech',            label: 'Survei' }
  ];

  const filteredActivities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activities.filter(item => {
      if (activeFilter !== 'Semua' && item.type !== activeFilter) return false;
      if (!q) return true;
      return (
        item.title?.toLowerCase().includes(q) ||
        item.description?.toLowerCase().includes(q) ||
        item.actor?.toLowerCase().includes(q) ||
        item.module?.toLowerCase().includes(q) ||
        item.target?.toLowerCase().includes(q)
      );
    });
  }, [activities, activeFilter, searchQuery]);

  const groupedActivities = useMemo(() => {
    const groups = [];
    const map = new Map();
    filteredActivities.forEach(item => {
      const groupKey = item.dateGroup || 'Hari Ini';
      if (!map.has(groupKey)) {
        const arr = [];
        map.set(groupKey, arr);
        groups.push({ group: groupKey, items: arr });
      }
      map.get(groupKey).push(item);
    });
    return groups;
  }, [filteredActivities]);

  const counts = useMemo(() => ({
    total: activities.length,
    correlation: activities.filter(a => a.type === 'correlation').length,
    voice: activities.filter(a => a.type === 'patient_voice' || a.type === 'staff_voice' || a.type === 'import').length,
    action: activities.filter(a => a.type === 'crisis' || a.type === 'outreach' || a.type === 'survey').length
  }), [activities]);

  if (!active) return null;

  return (
    <div className="screen on" id="s-history">

      {/* ══════════ PAGE HEADER ══════════ */}
      <div className="ph">
        <div className="ph-text">
          <h2>Riwayat Aktivitas</h2>
          <p>
            Jejak lengkap seluruh aksi disposisi, respon pasien, aspirasi nakes, impor data, eskalasi krisis, dan outreach yang dilakukan sejak halaman ini dibuka.
          </p>
        </div>
        <div className="ph-act">
          <span style={{ fontSize: '11.5px', color: 'var(--t3)', textAlign: 'right' }}>
            <strong style={{ color: 'var(--t1)', fontSize: '18px', fontVariantNumeric: 'tabular-nums' }}>{activities.length}</strong><br />
            Total Log
          </span>
        </div>
      </div>

      {/* ══════════ KPI STRIP ══════════ */}
      <div className="kstrip k4">
        <div className="kcard kl">
          <div className="kcard-ic"><span className="ic">history</span></div>
          <div className="kcard-lbl">Total Aktivitas</div>
          <div className="kcard-v">{counts.total}</div>
          <div className="kcard-d fl">Lintas seluruh modul</div>
        </div>
        <div className="kcard kg">
          <div className="kcard-ic"><span className="ic">hub</span></div>
          <div className="kcard-lbl">Disposisi Akar Masalah</div>
          <div className="kcard-v">{counts.correlation}</div>
          <div className="kcard-d fl">Ke Komite Mutu / Direktur</div>
        </div>
        <div className="kcard kb">
          <div className="kcard-ic"><span className="ic">record_voice_over</span></div>
          <div className="kcard-lbl">Suara Pasien & Nakes</div>
          <div className="kcard-v">{counts.voice}</div>
          <div className="kcard-d fl">Input, aspirasi & impor</div>
        </div>
        <div className="kcard kr">
          <div className="kcard-ic"><span className="ic">emergency</span></div>
          <div className="kcard-lbl">Krisis & Outreach</div>
          <div className="kcard-v">{counts.action}</div>
          <div className="kcard-d fl">Eskalasi & tindak lanjut</div>
        </div>
      </div>

      {/* ══════════ FILTER TABS + SEARCH ══════════ */}
      <div className="card" style={{ padding: '12px 16px', marginBottom: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>

          {/* Filter pills */}
          <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
            {FILTER_OPTIONS.map(opt => {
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
              placeholder="Cari aktivitas, pelaku, unit..."
              style={{ paddingLeft: '32px', fontSize: '12px' }}
            />
          </div>
        </div>
      </div>

      {/* ══════════ TIMELINE ══════════ */}
      {groupedActivities.length === 0 ? (
        <div className="card" style={{ padding: '48px 20px', textAlign: 'center' }}>
          <span className="ic" style={{ fontSize: '40px', color: 'var(--t4)' }}>history_toggle_off</span>
          <div style={{ fontWeight: 700, fontSize: '15px', color: 'var(--t2)', marginTop: '12px' }}>
            Belum Ada Aktivitas
          </div>
          <div style={{ fontSize: '12.5px', color: 'var(--t3)', marginTop: '6px', maxWidth: '360px', margin: '6px auto 0' }}>
            {activeFilter !== 'Semua'
              ? `Belum ada riwayat untuk kategori "${TYPE_META[activeFilter]?.label || activeFilter}".`
              : 'Riwayat akan terisi otomatis setiap Anda menindaklanjuti akar masalah, mencatat suara pasien, mengimpor data, atau menangani krisis.'
            }
          </div>
          {activeFilter !== 'Semua' && (
            <button
              type="button"
              className="btn ghost sm"
              onClick={() => onChangeFilter?.('Semua')}
              style={{ marginTop: '14px' }}
            >
              <span className="ic s">filter_list_off</span> Tampilkan Semua Aktivitas
            </button>
          )}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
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
                  {items.length} aktivitas
                </span>
              </div>

              {/* Timeline Items */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {items.map(item => {
                  const meta = TYPE_META[item.type] || TYPE_META.patient_voice;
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
                      <div style={{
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
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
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
                            {item.isSample && <span className="bdg a" style={{ fontSize: '10px', padding: '1px 7px' }}>Contoh</span>}
                            {item.module && (
                              <span style={{ fontSize: '11px', color: 'var(--t3)' }}>
                                {item.module}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Time + Expand */}
                        <div style={{ textAlign: 'right', flexShrink: 0, display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span style={{ fontSize: '11px', color: 'var(--t3)', fontWeight: 600 }}>
                            {item.timestamp}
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
                            {item.description}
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
                            {item.channel && (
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
                                <span className="ic s" style={{ fontSize: '14px', color: 'var(--t3)' }}>route</span>
                                via <strong>{item.channel}</strong>
                              </div>
                            )}

                            {/* Navigate to module */}
                            {item.sourceTab && onNavigateModule && (
                              <button
                                type="button"
                                className="btn ghost sm"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onNavigateModule(item.sourceTab);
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
                                Buka Modul <span className="ic s" style={{ fontSize: '13px' }}>arrow_forward</span>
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
        </div>
      )}
    </div>
  );
}
