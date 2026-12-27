import { useEffect, useRef, useState, useCallback } from 'react';
import './policare.css';

// Import Deconstructed Component Screens for Patient Voice & Relationship
import SurveyModal from './components/SurveyModal';
import RadarScreen from './components/RadarScreen';
import CrisisScreen from './components/CrisisScreen';
import SurveyScreen from './components/SurveyScreen';
import StudioScreen from './components/StudioScreen';
import SimrsFollowUpScreen from './components/SimrsFollowUpScreen';
import { CommunityScreen } from './components/OtherScreens';
import MarketScreen from './components/MarketScreen';
import HistoryScreen from './components/HistoryScreen';
import PromotionScreen from './components/PromotionScreen';
import AiCompanionScreen from './components/AiCompanionScreen';
import WebsitePublikScreen from './components/WebsitePublikScreen';
import RoleManagementScreen from './components/RoleManagementScreen';
import { PiiMasker } from './utils/security';

/**
 * Modul yang belum tersambung ke server. Hapus barisnya setelah modul tersebut selesai dibuat,
 * lalu spanduk "masih contoh tampilan" hilang dengan sendirinya. (Krisis punya spanduk sendiri.)
 */
const PROTOTYPE_TABS = {
  survey: 'Survei, responden, dan angka di sini belum berasal dari server; cocokkan dengan laporan SKM resmi sebelum dikutip.',
  market: 'Angka pasar dan pembanding rumah sakit lain di sini bukan data nyata.',
  simrsFollowUp: 'Pasien dan jadwal di sini bukan data nyata; SIMRS dan WhatsApp belum tersambung.',
  studio: 'Pasien, poin, dan hasil program di sini bukan data nyata.',
  community: 'Komunitas dan anggota di sini bukan data nyata.',
  promotion: 'Konten dan angka kampanye di sini bukan data nyata; belum ada kanal yang tersambung.',
  aiCompanion: 'AI, SIMRS, dan WhatsApp belum tersambung; dokumen, log, dan jawaban di sini hanya contoh.',
  publicSite: 'Widget belum terpasang di website mana pun dan AI belum tersambung; pratinjau hanya memberi jawaban contoh.',
  history: 'Hanya memuat aksi sejak halaman ini dibuka, ditambah beberapa baris berlabel "Contoh". Log resmi ada di server dan belum bisa dibuka dari sini.',
};

// Isi awal layar Riwayat Aktivitas: CONTOH dari versi asli di GitHub (berlabel "Contoh" di layar). Hapus saat T19.
const SAMPLE_ACTIVITIES = [
  {
    id: 'hist-seed-1', isSample: true,
    type: 'crisis',
    module: 'Crisis Management',
    sourceTab: 'crisis',
    title: 'Eskalasi Keluhan Dosis Obat Poli Anak',
    description: 'Tiket komplain prioritas tinggi diteruskan ke Kepala Instalasi Farmasi untuk verifikasi resep dalam 2 jam.',
    actor: 'Bpk. Fajar Pratama, S.I.Kom',
    target: 'Kepala Instalasi Farmasi',
    channel: 'Sistem Internal Policare',
    dateGroup: 'Hari Ini',
    timestamp: '08:40 WITA'
  },
  {
    id: 'hist-seed-2', isSample: true,
    type: 'outreach',
    module: 'Patient Relationship',
    sourceTab: 'simrsFollowUp',
    title: 'Pengingat Kontrol ANC Trimester 2 Terkirim',
    description: 'Broadcast pengingat jadwal USG & kontrol lanjutan dikirim ke 12 pasien Poli Obgyn.',
    actor: 'Policare AI Autopilot',
    target: '12 Pasien ANC T2',
    channel: 'WhatsApp Auto-Reminder',
    dateGroup: 'Hari Ini',
    timestamp: '08:05 WITA'
  },
  {
    id: 'hist-seed-3', isSample: true,
    type: 'staff_voice',
    module: 'Voice & Feedback (Internal Staf & Tim Medis)',
    sourceTab: 'radar',
    title: 'Aspirasi Nakes: Buffer Stock Benang Bedah Vicryl 3-0',
    description: 'dr. Supriyadi, Sp.B melaporkan kebutuhan buffer stock tetap di Depo Kamar Operasi (OK).',
    actor: 'dr. Supriyadi, Sp.B',
    target: 'Radar Suara Internal Nakes',
    channel: 'Form Aspirasi Internal',
    dateGroup: 'Hari Ini',
    timestamp: '08:15 WITA'
  },
  {
    id: 'hist-seed-4', isSample: true,
    type: 'survey',
    module: 'Studio Riset',
    sourceTab: 'survey',
    title: 'Peluncuran Kuesioner SKM Triwulan II 2026',
    description: 'Survei Kepuasan Masyarakat standar Kemenkes dipublikasikan untuk seluruh unit rawat jalan.',
    actor: 'Sdri. Amanda Putri, S.KM',
    target: 'Pasien Rawat Jalan',
    channel: 'QR Code & WhatsApp Link',
    dateGroup: 'Kemarin',
    timestamp: '15:20 WITA'
  }
];

export default function PolicareDashboard({ user, onLogout }) {
  const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';
  const [feedbacks, setFeedbacks] = useState([]);
  const [rules, setRules] = useState({
    ancChallenge: { points: 300, status: 'Aktif', target: 67 },
    referralBoost: { points: 200, status: 'Aktif', target: 120 },
    wellBabyStreak: { points: 400, status: 'Aktif', target: 89 }
  });
  const [activeTab, setActiveTab] = useState('radar');
  const [remindedPatients, setRemindedPatients] = useState({});
  const [isSurveyModalOpen, setIsSurveyModalOpen] = useState(false);
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);

  // UU PDP & Security Privacy State
  const [isPiiMasked, setIsPiiMasked] = useState(true);
  const [isSecurityModalOpen, setIsSecurityModalOpen] = useState(false);

  // Live clock
  const [currentTime, setCurrentTime] = useState(() => {
    const now = new Date();
    return now.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
      + ' · ' + now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZoneName: 'short' });
  });

  // Global toast system
  const [toasts, setToasts] = useState([]);
  const toastIdRef = useRef(0);
  const showToast = useCallback((title, msg = '', type = 'success', duration = 3500) => {
    const id = ++toastIdRef.current;
    setToasts(prev => [...prev, { id, title, msg, type }]);
    setTimeout(() => {
      setToasts(prev => prev.map(t => t.id === id ? { ...t, leaving: true } : t));
      setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 280);
    }, duration);
  }, []);
  const dismissToast = useCallback((id) => {
    setToasts(prev => prev.map(t => t.id === id ? { ...t, leaving: true } : t));
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 280);
  }, []);

  // ── Pengguna yang sedang login (dari server) ────────────────────────────────
  // Hak akses per modul diambil dari role pengguna di database (user.modules). Server tetap memeriksa ulang
  // setiap permintaan, jadi menyembunyikan menu di sini hanya soal tampilan, bukan pengamanan.
  const activeUser = {
    id: user.id,
    name: user.name,
    badge: user.roleName,
    color: user.badgeColor || '#4f30db',
    avatar: user.avatar,
  };

  // Riwayat belum menjadi modul di server (T19), isinya hanya aksi di browser ini: semua role boleh melihat.
  // Chatbot website adalah salah satu saluran AI Companion, jadi hak aksesnya mengikuti modul itu.
  const getModuleAccessLevel = (moduleId) => {
    if (moduleId === 'history') return 'VIEWER';
    return user.modules?.[moduleId === 'publicSite' ? 'aiCompanion' : moduleId] || 'NO_ACCESS';
  };

  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const [sintetaMessages, setSintetaMessages] = useState([
    {
      sender: 'sinteta',
      text: '[Contoh percakapan] Dari data 30 hari terakhir: Adherence ANC T2 turun 8% — ada 67 pasien yang berisiko tidak melanjutkan ke trimester 3. Saya punya 3 rekomendasi program. Mau mulai dari mana?'
    }
  ]);
  const [outreachLogs, setOutreachLogs] = useState([]);

  // ── Riwayat Aktivitas (di memori browser; catatan resmi tetap di log server) ──
  const [historyFilter, setHistoryFilter] = useState('Semua');
  const [activityHistory, setActivityHistory] = useState(SAMPLE_ACTIVITIES);
  const activitySeq = useRef(0);
  const addActivityLog = (entry) => {
    const timestamp = `${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Makassar' })} WITA`;
    const id = `hist-${++activitySeq.current}`;
    setActivityHistory((prev) => [{ actor: activeUser.name, ...entry, id, dateGroup: 'Hari Ini', timestamp }, ...prev]);
  };
  const openHistory = (filter = 'Semua') => { setHistoryFilter(filter); setActiveTab('history'); };

  const META = {
    radar:        ['Voice & Feedback', 'Pantau suara pasien & masukan tim medis dari semua saluran secara langsung'],
    crisis:       ['Crisis Management', 'Tangani, eskalasi, dan selesaikan isu kritis dengan cepat & terstruktur'],
    survey:       ['Studio Riset (SKM)', 'Buat survei kepuasan & luncurkan SKM standar resmi Kementerian Kesehatan'],
    market:       ['Intelijen Pasar', 'Tren pasar, analisis kompetitor, dan peluang strategis berbasis AI'],
    simrsFollowUp:['Patient Relationship', 'Data kunjungan terkini & tindak lanjut otomatis ke pasien via WhatsApp'],
    studio:       ['Loyalty Program', 'Rancang program loyalitas & kelola 4 jalur pengiriman intervensi pasien'],
    community:    ['Komunitas Pasien', 'Kelola grup komunitas — sumber insight organik dan akuisisi pasien baru'],
    promotion:    ['Promosi & Edukasi', 'Produksi dan distribusikan konten edukasi ke segmen audiens yang tepat'],
    publicSite:   ['Chatbot Website Eksternal', 'Rancang tampilan, sapaan, dan kode pemasangan chatbot untuk website resmi RS'],
    aiCompanion:  ['Pengaturan AI Companion', 'Kelola persona, basis pengetahuan, dan koneksi saluran Sinteta AI'],
    roles:        ['Manajemen Pengguna & Hak Akses', 'Kelola daftar pengguna, penetapan role, dan izin modul (Admin, Editor, Viewer)'],
    history:      ['Riwayat Aktivitas', 'Log terpusat seluruh tindak lanjut akar masalah, respon pasien, aspirasi nakes & aksi lintas modul']
  };

  // Live clock updater
  useEffect(() => {
    const tick = () => {
      const now = new Date();
      setCurrentTime(
        now.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
        + ' · ' + now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZoneName: 'short' })
      );
    };
    const timer = setInterval(tick, 30000);
    return () => clearInterval(timer);
  }, []);

  // Close notification dropdown on outside click
  useEffect(() => {
    if (!isNotificationOpen) return;
    const handler = (e) => {
      if (!e.target.closest('.notif') && !e.target.closest('.notif-dropdown')) {
        setIsNotificationOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [isNotificationOpen]);

  // Hanya menandai di layar (modul contoh). Belum ada layanan WhatsApp yang mengirimnya.
  const triggerWhatsAppReminder = (patientOrName, phone, message) => {
    let patientName = typeof patientOrName === 'string' ? patientOrName : patientOrName?.name || 'Pasien';
    let patientId = typeof patientOrName === 'object' ? (patientOrName.id || patientOrName.name) : patientOrName;
    let targetPhone = phone || (typeof patientOrName === 'object' ? patientOrName.phone : '0812-xxxx-xxxx');
    let messageText = message || (typeof patientOrName === 'object' ? patientOrName.message : 'Pesan pengingat kontrol & loyalitas RSUD Daya');

    setRemindedPatients(prev => ({
      ...prev,
      [patientName]: {
        time: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
        status: 'Ditandai'
      },
      [patientId]: {
        time: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
        status: 'Ditandai'
      }
    }));

    const newLog = {
      id: Date.now(),
      patientId: patientId || patientName,
      patientName: patientName,
      phone: targetPhone,
      message: messageText,
      channel: 'WhatsApp Auto-Reminder',
      program: 'ANC & Loyalty Outreach',
      timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
      status: 'Contoh, tidak terkirim'
    };
    setOutreachLogs(prev => [newLog, ...prev]);
  };

  const handleTriggerCrisis = (newCrisis) => {
    setFeedbacks(prev => [newCrisis, ...prev]);
    setActiveTab('crisis');
  };

  const handleRulePointsChange = (ruleKey, newPoints) => {
    setRules(prev => ({
      ...prev,
      [ruleKey]: {
        ...prev[ruleKey],
        points: parseInt(newPoints) || 0
      }
    }));
  };

  const saveRulePoints = () => {
    showToast('Belum tersimpan', 'Perubahan poin hanya berlaku di layar ini.', 'info');
  };

  const runLoyaltySimulation = () => {
    showToast('Simulasi belum tersedia', 'Perhitungan proyeksi belum dibuat.', 'info');
  };

  const sendSintetaMessage = (text) => {
    if (!text.trim()) return;
    const userMsg = { sender: 'user', text };
    setSintetaMessages(prev => [...prev, userMsg]);
    setTimeout(() => {
      let botReply = 'Saya mencatat preferensi Anda. Sedang memproses optimasi skenario loyalitas...';
      if (text.toLowerCase().includes('anc')) {
        botReply = 'Baik, untuk program ANC: Saya sarankan menaikkan reward ANC T2 menjadi 350 poin dan aktifkan auto-reminder WhatsApp H-3 jadwal periksa.';
      } else if (text.toLowerCase().includes('budget') || text.toLowerCase().includes('poin')) {
        botReply = 'Total alokasi poin bulanan saat ini aman di 15.000 poin (ekuivalen Rp 1.500.000 voucher layanan).';
      }
      setSintetaMessages(prev => [...prev, { sender: 'sinteta', text: botReply }]);
    }, 600);
  };

  const selectSintetaPrompt = (promptText) => {
    sendSintetaMessage(promptText);
  };

  const applyAICampaign = (campaignTitle) => {
    alert(`Contoh: program "${campaignTitle}" belum diaktifkan karena modul ini belum tersambung.`);
  };

  // Helper for rendering navigation item with seamless & elegant permission indicator
  const renderNavItem = (id, icon, label, badge, isLoyalty) => {
    const perm = getModuleAccessLevel(id);
    const isNoAccess = perm === 'NO_ACCESS';

    return (
      <button
        key={id}
        className={`ni ${isLoyalty ? 'loy' : ''} ${activeTab === id ? 'on' : ''}`}
        onClick={() => {
          setActiveTab(id);
          setIsMobileNavOpen(false);
        }}
        style={{
          opacity: isNoAccess ? 0.55 : 1,
          cursor: 'pointer',
          position: 'relative'
        }}
        title={isNoAccess ? `Akses ${label} dibatasi untuk role ${activeUser.badge}` : label}>
        <span className="ic" style={{ opacity: isNoAccess ? 0.7 : 1 }}>{icon}</span>
        <span style={{ flex: 1, textAlign: 'left' }}>
          {label}
        </span>
        {isNoAccess ? (
          <span className="ic s" style={{ fontSize: '13px', color: 'var(--t3)', opacity: 0.6, marginLeft: 'auto' }} title="Akses Dibatasi">
            lock
          </span>
        ) : badge ? (
          <span className={`nbadge ${badge.cls || 'nb-r'}`}>{badge.text}</span>
        ) : null}
      </button>
    );
  };

  const currentTabAccess = getModuleAccessLevel(activeTab);

  return (
    <div className="policare-scope" style={{ width: '100%', height: '100%', display: 'flex' }}>
      {/* ══════════ GLOBAL TOAST CONTAINER ══════════ */}
      <div className="toast-container">
        {toasts.map(t => (
          <div key={t.id} className={`toast ${t.type} ${t.leaving ? 'leaving' : ''}`}>
            <div className="toast-icon">
              <span className="ic s">
                {t.type === 'success' ? 'check_circle' : t.type === 'error' ? 'error' : t.type === 'warn' ? 'warning' : t.type === 'loy' ? 'bolt' : 'info'}
              </span>
            </div>
            <div className="toast-body">
              <div className="toast-title">{t.title}</div>
              {t.msg && <div className="toast-msg">{t.msg}</div>}
            </div>
            <button className="toast-close" onClick={() => dismissToast(t.id)}>
              <span className="ic s">close</span>
            </button>
          </div>
        ))}
      </div>

      {/* ══════════ MOBILE BACKDROP OVERLAY ══════════ */}
      {isMobileNavOpen && (
        <div
          className="sb-backdrop"
          onClick={() => setIsMobileNavOpen(false)}
          title="Tutup Navigasi"
        />
      )}

      {/* ══════════ SIDEBAR POLICARE ══════════ */}
      <aside className={`sb ${isMobileNavOpen ? 'mobile-open' : ''}`}>
        <div className="sb-hd">
          <div className="sb-logo">
            <div className="sb-logo-mark"><span className="ic">health_and_safety</span></div>
            <div style={{ flex: 1 }}>
              <div className="sb-logo-txt">POLICARE</div>
              <div className="sb-logo-sub">PATIENT VOICE & CARE</div>
            </div>
            <button
              className="sb-close-btn"
              onClick={() => setIsMobileNavOpen(false)}
              title="Tutup Menu">
              <span className="ic">close</span>
            </button>
          </div>
          <div className="sb-pow"><span className="ic s">bolt</span>Didukung oleh Sinteta AI</div>
        </div>

        <div className="sb-rs">
          <div className="rs-name">RSUD Daya Kota Makassar</div>
          <div className="rs-meta">Makassar · Sejak Jan 2026</div>
          <div className="rs-pill" style={{ background: 'var(--srf2)', borderColor: 'var(--line)', color: 'var(--t3)' }}>SIMRS belum tersambung</div>
        </div>

        <nav>
          {/* ── PILAR 1: Radar Layanan ── */}
          <div className="ng">Radar Layanan</div>
          {renderNavItem('radar', 'record_voice_over', 'Voice & Feedback')}
          {renderNavItem('crisis', 'emergency', 'Crisis Management')}
          {renderNavItem('survey', 'biotech', 'Studio Riset (SKM)')}
          {renderNavItem('market', 'insights', 'Intelijen Pasar')}

          {/* ── PILAR 2: Relasi & Program Pasien ── */}
          <div className="ng">Relasi &amp; Program Pasien</div>
          {renderNavItem('simrsFollowUp', 'cloud_sync', 'Patient Relationship')}
          {renderNavItem('studio', 'auto_awesome', 'Loyalty Program', { cls: 'nb-loy', text: 'AI' }, true)}
          {renderNavItem('community', 'groups', 'Komunitas Pasien')}
          {renderNavItem('promotion', 'campaign', 'Promosi & Edukasi')}
          {renderNavItem('publicSite', 'forum', 'Chatbot Website Eksternal')}

          {/* ── PENGATURAN ── */}
          <div className="ng">Pengaturan</div>
          {renderNavItem('history', 'history', 'Riwayat Aktivitas', { cls: 'nb-b', text: String(activityHistory.length) })}
          {renderNavItem('aiCompanion', 'psychology', 'AI Companion', { cls: 'nb-loy', text: 'AI' }, true)}
          {renderNavItem('roles', 'admin_panel_settings', 'Hak Akses & Pengguna')}
        </nav>

        <div className="sb-foot" style={{ flexDirection: 'column', alignItems: 'stretch', gap: '8px', padding: '10px 12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div className="user-av" style={{ background: activeUser.color }}>
              {activeUser.avatar}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="user-name">{activeUser.name}</div>
              <div className="user-role" style={{ color: activeUser.color, fontWeight: 700 }}>{activeUser.badge}</div>
            </div>
            <button
              className="btn ghost xs ico"
              onClick={onLogout}
              title="Keluar dari akun ini"
              aria-label="Keluar"
              style={{ flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 700 }}>
              <span className="ic s">logout</span> Keluar
            </button>
          </div>

        </div>
      </aside>

      <div className="main">
        <div className="topbar">
          <div className="tb-l">
            <button
              className="tb-menu-btn"
              onClick={() => setIsMobileNavOpen(true)}
              title="Buka Navigasi">
              <span className="ic">menu</span>
            </button>
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <h1 style={{ margin: 0, fontSize: '16px' }}>{META[activeTab]?.[0]}</h1>
                {currentTabAccess === 'VIEWER' && activeTab !== 'history' && (
                  <span style={{
                    display: 'inline-flex', alignItems: 'center', gap: '4px',
                    background: 'rgba(5,150,105,0.08)', color: '#059669',
                    border: '1px solid rgba(5,150,105,0.2)', padding: '2px 8px',
                    borderRadius: '12px', fontSize: '10.5px', fontWeight: 600
                  }}>
                    <span className="ic s" style={{ fontSize: '12px' }}>visibility</span> Mode Pantau
                  </span>
                )}
                <span className="bdg" style={{ background: `${activeUser.color}12`, color: activeUser.color, border: `1px solid ${activeUser.color}30`, fontSize: '10.5px', fontWeight: 600 }}>
                  {activeUser.badge}
                </span>
              </div>
              <p style={{ fontSize: '11.5px', color: 'var(--t3)', margin: '2px 0 0' }}>{META[activeTab]?.[1]}</p>
            </div>
          </div>
          <div className="tb-r" style={{ position: 'relative' }}>
              <button
                className="btn sm"
                onClick={() => setIsSecurityModalOpen(true)}
                style={{
                  background: isPiiMasked ? 'var(--green-s)' : 'var(--amber-s)',
                  borderColor: isPiiMasked ? 'var(--green-m)' : 'var(--amber-m)',
                  color: isPiiMasked ? 'var(--green)' : 'var(--amber)',
                  fontWeight: 600,
                  fontSize: '11px',
                  padding: '4px 10px',
                  borderRadius: 'var(--rf)'
                }}
                title="Pelindungan data pasien"
              >
                <span className="ic s" style={{ fontSize: '13px' }}>{isPiiMasked ? 'verified_user' : 'lock_open'}</span>
                <span className="tb-btn-txt">{isPiiMasked ? 'Data pasien disamarkan' : 'Data pasien terbuka'}</span>
              </button>

              {getModuleAccessLevel('crisis') !== 'NO_ACCESS' && (
                <button className="btn danger sm tb-action-btn" onClick={() => setActiveTab('crisis')}>
                  <span className="ic s">add_alert</span><span className="tb-btn-txt">Tangani Krisis</span>
                </button>
              )}
              <button
                type="button"
                className={`btn sm tb-action-btn ${activeTab === 'history' ? 'pri' : 'ghost'}`}
                onClick={() => openHistory()}
                title="Buka Riwayat Aktivitas Lintas Modul">
                <span className="ic s">history</span><span className="tb-btn-txt">Riwayat ({activityHistory.length})</span>
              </button>
              <div
                className="notif"
                onClick={() => setIsNotificationOpen(!isNotificationOpen)}
                title="Pemberitahuan">
                <span className="ic">notifications</span>
              </div>
              <span className="tb-date" style={{ fontSize: '11px', color: 'var(--t3)', padding: '0 4px', whiteSpace: 'nowrap' }}>{currentTime}</span>

              {isNotificationOpen && (
                <div className="notif-dropdown">
                  <div className="notif-hd">
                    <strong style={{ fontSize: '13px', color: 'var(--t1)' }}>Pemberitahuan</strong>
                  </div>
                  <div className="notif-item" style={{ cursor: 'default' }}>
                    <div className="notif-item-desc">Pemberitahuan otomatis belum tersedia. Keluhan kritis dan tugas terlambat dapat dilihat di Voice &amp; Feedback.</div>
                  </div>
                </div>
              )}
            </div>
        </div>

        <div className="content">
          {currentTabAccess === 'NO_ACCESS' ? (
            <div className="access-denied">
              <div className="access-denied-icon">
                <span className="ic xl">lock</span>
              </div>
              <h3>Akses Modul "{META[activeTab]?.[0]}" Dibatasi</h3>
              <p>
                Anda aktif sebagai <strong>{activeUser.name}</strong> dengan role <strong>{activeUser.badge}</strong>.
                Berdasarkan kebijakan RBAC RSUD Daya, role ini tidak memiliki izin untuk membuka modul ini.
              </p>
              <div style={{ display: 'inline-flex', gap: '10px', flexWrap: 'wrap', justifyContent: 'center' }}>
                <button className="btn ghost" onClick={() => setActiveTab('radar')} style={{ borderColor: 'rgba(185,28,28,0.3)', color: '#991b1b' }}>
                  Kembali ke Radar Layanan
                </button>
              </div>
            </div>
          ) : (
            <>
              {PROTOTYPE_TABS[activeTab] && (
                <div role="note" data-testid="prototype-note" style={{ background: 'var(--amber-s)', border: '1.5px solid var(--amber-m)', color: 'var(--t1)', padding: '10px 16px', borderRadius: 'var(--r12)', fontSize: '12.5px', marginBottom: '14px', flexShrink: 0 }}>
                  <strong>Modul ini masih contoh tampilan.</strong> {PROTOTYPE_TABS[activeTab]} Tidak ada pesan yang terkirim, dan perubahan hilang saat halaman dimuat ulang.
                </div>
              )}
              <RadarScreen
                userName={activeUser.name}
                onTriggerCrisis={handleTriggerCrisis}
                active={activeTab === 'radar'}
                onLogActivity={addActivityLog}
                onOpenHistory={openHistory}
                accessLevel={currentTabAccess}
                isPiiMasked={isPiiMasked}
              />
              <SimrsFollowUpScreen
                userName={activeUser.name}
                active={activeTab === 'simrsFollowUp'}
                onLogActivity={addActivityLog}
                onOpenHistory={openHistory}
                onTriggerCrisis={handleTriggerCrisis}
                outreachLogs={outreachLogs}
                onTriggerWhatsAppReminder={triggerWhatsAppReminder}
                accessLevel={currentTabAccess}
                isPiiMasked={isPiiMasked}
                showToast={showToast}
              />
              <CrisisScreen
                feedbacks={feedbacks}
                userName={activeUser.name}
                active={activeTab === 'crisis'}
                accessLevel={currentTabAccess}
              />
              <SurveyScreen
                onOpenSurveyModal={() => setIsSurveyModalOpen(true)}
                onTriggerCrisis={handleTriggerCrisis}
                active={activeTab === 'survey'}
                API_URL={API_URL}
                accessLevel={currentTabAccess}
              />
              <StudioScreen
                rules={rules}
                sintetaMessages={sintetaMessages}
                onSendSintetaMessage={sendSintetaMessage}
                onSelectSintetaPrompt={selectSintetaPrompt}
                onApplyAICampaign={applyAICampaign}
                onRulePointsChange={handleRulePointsChange}
                onSaveRulePoints={saveRulePoints}
                onRunLoyaltySimulation={runLoyaltySimulation}
                outreachLogs={outreachLogs}
                remindedPatients={remindedPatients}
                onTriggerWhatsAppReminder={triggerWhatsAppReminder}
                active={activeTab === 'studio'}
                accessLevel={currentTabAccess}
                isPiiMasked={isPiiMasked}
              />
              <CommunityScreen active={activeTab === 'community'} accessLevel={currentTabAccess} />
              <MarketScreen
                active={activeTab === 'market'}
                accessLevel={currentTabAccess}
                onLogActivity={addActivityLog}
                showToast={showToast}
                onNavigateModule={setActiveTab}
              />
              <HistoryScreen
                active={activeTab === 'history'}
                activities={activityHistory}
                activeFilter={historyFilter}
                onChangeFilter={setHistoryFilter}
                onNavigateModule={setActiveTab}
              />
              <PromotionScreen active={activeTab === 'promotion'} accessLevel={currentTabAccess} />
              <WebsitePublikScreen
                active={activeTab === 'publicSite'}
                accessLevel={currentTabAccess}
                showToast={showToast}
                onLogActivity={addActivityLog}
              />
              <AiCompanionScreen active={activeTab === 'aiCompanion'} accessLevel={currentTabAccess} />
              <RoleManagementScreen
                active={activeTab === 'roles'}
                currentUserId={user.id}
                accessLevel={currentTabAccess}
              />
            </>
          )}
        </div>
      </div>

      <SurveyModal isOpen={isSurveyModalOpen} onClose={() => setIsSurveyModalOpen(false)} API_URL={API_URL} />

      {/* PELINDUNGAN DATA PASIEN */}
      {isSecurityModalOpen && (
        <div className="modal-overlay" onClick={(e) => e.target.classList.contains('modal-overlay') && setIsSecurityModalOpen(false)}>
          <div className="modal-box" style={{ width: '640px' }}>
            <div className="modal-hd">
              <div className="modal-hd-icon" style={{ background: 'var(--green-s)' }}>
                <span className="ic" style={{ color: 'var(--green)' }}>verified_user</span>
              </div>
              <div>
                <div className="modal-title">Pelindungan Data Pasien</div>
                <div className="modal-sub">Apa yang sudah dan belum dilakukan sistem</div>
              </div>
              <button className="modal-close" onClick={() => setIsSecurityModalOpen(false)}>
                <span className="ic s">close</span>
              </button>
            </div>

            {/* Tulis hanya yang benar-benar dikerjakan sistem. Perbarui daftar ini bila kodenya berubah. */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* PII MASKING CONTROLLER */}
              <div style={{ padding: '16px', borderRadius: 'var(--r12)', background: isPiiMasked ? 'var(--green-s)' : 'var(--amber-s)', border: `1.5px solid ${isPiiMasked ? 'var(--green-m)' : 'var(--amber-m)'}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '14px' }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 700, fontSize: '13px', color: isPiiMasked ? 'var(--green)' : 'var(--amber)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span className="ic s">{isPiiMasked ? 'visibility_off' : 'visibility'}</span>
                    Samarkan data pasien di layar ini
                  </div>
                  <p style={{ fontSize: '11.5px', color: isPiiMasked ? 'var(--green)' : 'var(--amber)', margin: '4px 0 0', lineHeight: 1.45 }}>
                    {isPiiMasked
                      ? 'Nama, telepon, dan No. RM pasien disamarkan di layar Anda.'
                      : 'Data pasien tampil sesuai hak akses Anda. Pastikan layar tidak terlihat orang lain.'}
                  </p>
                </div>
                <label className="toggle-switch">
                  <input
                    type="checkbox"
                    checked={isPiiMasked}
                    onChange={(e) => {
                      const val = e.target.checked;
                      setIsPiiMasked(val);
                      showToast(
                        val ? 'Data pasien disamarkan' : 'Data pasien terbuka',
                        val ? 'Berlaku di layar Anda sampai diubah lagi.' : 'Pastikan layar Anda tidak terlihat orang lain.',
                        val ? 'success' : 'warn'
                      );
                    }}
                  />
                  <span className="toggle-track"><span className="toggle-thumb"></span></span>
                </label>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '10px' }}>
                <div style={{ padding: '12px 14px', borderRadius: 'var(--r10)', background: 'var(--green-s)', border: '1.5px solid var(--green-m)', fontSize: '11.5px', color: 'var(--t1)', lineHeight: 1.5 }}>
                  <strong style={{ color: 'var(--green)' }}>Sudah berjalan</strong>
                  <ul style={{ margin: '6px 0 0', paddingLeft: '16px' }}>
                    <li>Nama, telepon, dan No. RM pelapor keluhan disimpan terenkripsi (AES-256-GCM).</li>
                    <li>Selain ADMIN modul Radar, server hanya mengirim versi tersamar.</li>
                    <li>Perubahan data keluhan, login, serta perubahan pengguna dan role dicatat di log yang tidak bisa diubah.</li>
                  </ul>
                </div>
                <div style={{ padding: '12px 14px', borderRadius: 'var(--r10)', background: 'var(--amber-s)', border: '1.5px solid var(--amber-m)', fontSize: '11.5px', color: 'var(--t1)', lineHeight: 1.5 }}>
                  <strong style={{ color: 'var(--amber)' }}>Belum tersedia</strong>
                  <ul style={{ margin: '6px 0 0', paddingLeft: '16px' }}>
                    <li>Catatan siapa saja yang melihat data pasien.</li>
                    <li>Aturan masa simpan dan penghapusan data pasien.</li>
                    <li>Penilaian kepatuhan UU No. 27/2022 (PDP) oleh pihak berwenang di rumah sakit.</li>
                  </ul>
                </div>
              </div>
              <div style={{ fontSize: '11.5px', color: 'var(--t3)', lineHeight: 1.5 }}>
                Isi keluhan tidak dienkripsi, jadi jangan menulis identitas pasien di dalamnya. Belum ada layanan AI yang tersambung, sehingga tidak ada data pasien yang dikirim ke AI.
              </div>
            </div>

            <div className="modal-ft">
              <button type="button" className="btn ghost" onClick={() => setIsSecurityModalOpen(false)}>Tutup</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}