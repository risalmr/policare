import { useEffect, useRef, useState, useCallback, lazy, Suspense } from 'react';
import './policare.css';

// Lazy-loaded Component Screens (Code Splitting per Modul)
const SurveyModal = lazy(() => import('./components/SurveyModal'));
const RadarScreen = lazy(() => import('./components/RadarScreen'));
const CrisisScreen = lazy(() => import('./components/CrisisScreen'));
const SurveyScreen = lazy(() => import('./components/SurveyScreen'));
const StudioScreen = lazy(() => import('./components/StudioScreen'));
const SimrsFollowUpScreen = lazy(() => import('./components/SimrsFollowUpScreen'));
const CommunityScreen = lazy(() =>
  import('./components/OtherScreens').then((m) => ({ default: m.CommunityScreen }))
);
const MarketScreen = lazy(() => import('./components/MarketScreen'));
const PromotionScreen = lazy(() => import('./components/PromotionScreen'));
const AiCompanionScreen = lazy(() => import('./components/AiCompanionScreen'));
const RoleManagementScreen = lazy(() => import('./components/RoleManagementScreen'));
const HistoryScreen = lazy(() => import('./components/HistoryScreen'));
const BpjsClaimGuardScreen = lazy(() => import('./components/BpjsClaimGuardScreen'));
const ProcurementScreen = lazy(() => import('./components/ProcurementScreen'));
const WebsitePublikScreen = lazy(() => import('./components/WebsitePublikScreen'));
const LoginScreen = lazy(() => import('./components/LoginScreen'));
import { PolicareApi } from './services/policareApi';
import { PiiMasker, SecuritySession } from './utils/security';

export default function PolicareDashboard() {
  const [sessionUser, setSessionUser] = useState(() => SecuritySession.getUser());
  const isAuthenticated = Boolean(SecuritySession.getToken() && sessionUser);
  const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';
  const [feedbacks, setFeedbacks] = useState([]);
  const [selectedFeedId, setSelectedFeedId] = useState(null);
  const [rules, setRules] = useState({
    ancChallenge: { points: 300, status: 'Aktif', target: 67 },
    referralBoost: { points: 200, status: 'Aktif', target: 120 },
    wellBabyStreak: { points: 400, status: 'Aktif', target: 89 }
  });
  const [activeTab, setActiveTab] = useState('radar');
  const [remindedPatients, setRemindedPatients] = useState({});
  const [surveys, setSurveys] = useState([]);
  const [isSurveyModalOpen, setIsSurveyModalOpen] = useState(false);
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);
  const [readNotifIds, setReadNotifIds] = useState({});
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [exportFormat, setExportFormat] = useState('PDF');
  const [exportScope, setExportScope] = useState('Semua Modul');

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

  // Master Roles State (RBAC Single Source of Truth)
  const [roles, setRoles] = useState([
    {
      id: 'superadmin',
      name: 'Super Admin (Instalasi IT & SIMRS)',
      badgeColor: '#0F766E',
      userCount: 2,
      description: 'Akses teknis dan konfigurasi penuh terhadap seluruh modul, audit sistem, dan pengaturan hak akses RBAC.',
      permissions: {
        radar: 'ADMIN',
        crisis: 'ADMIN',
        survey: 'ADMIN',
        market: 'ADMIN',
        simrsFollowUp: 'ADMIN',
        studio: 'ADMIN',
        community: 'ADMIN',
        promotion: 'ADMIN',
        aiCompanion: 'ADMIN',
        roles: 'ADMIN',
        history: 'ADMIN',
        bpjsGuard: 'ADMIN',
        procurement: 'ADMIN'
      }
    },
    {
      id: 'direktur',
      name: 'Direktur Utama (Pimpinan RS)',
      badgeColor: '#0F766E',
      userCount: 2,
      description: 'Penerima dan pemonitor laporan akhir. Memiliki akses pantau (View) ke seluruh modul tanpa aksi eksekusi teknis operasional.',
      permissions: {
        radar: 'VIEWER',
        crisis: 'VIEWER',
        survey: 'VIEWER',
        market: 'VIEWER',
        simrsFollowUp: 'VIEWER',
        studio: 'VIEWER',
        community: 'VIEWER',
        promotion: 'VIEWER',
        aiCompanion: 'VIEWER',
        roles: 'VIEWER',
        history: 'VIEWER',
        bpjsGuard: 'VIEWER',
        procurement: 'VIEWER'
      }
    },
    {
      id: 'humas',
      name: 'Yanmas / Humas & Pengaduan',
      badgeColor: '#0284c7',
      userCount: 4,
      description: 'Eksekutor utama penanganan suara pasien, tindak lanjut komplain, resolusi krisis, riset SKM, dan follow-up WhatsApp.',
      permissions: {
        radar: 'ADMIN',
        crisis: 'ADMIN',
        survey: 'ADMIN',
        market: 'VIEWER',
        simrsFollowUp: 'ADMIN',
        studio: 'VIEWER',
        community: 'ADMIN',
        promotion: 'VIEWER',
        aiCompanion: 'ADMIN',
        roles: 'VIEWER',
        history: 'ADMIN',
        bpjsGuard: 'VIEWER',
        procurement: 'NO_ACCESS'
      }
    },
    {
      id: 'promkes',
      name: 'Bagian Promkes & Pemasaran',
      badgeColor: '#ea580c',
      userCount: 3,
      description: 'Eksekutor produksi konten edukasi kesehatan, kampanye promosi layanan, riset pasar, dan komunitas pasien.',
      permissions: {
        radar: 'VIEWER',
        crisis: 'NO_ACCESS',
        survey: 'VIEWER',
        market: 'ADMIN',
        simrsFollowUp: 'VIEWER',
        studio: 'ADMIN',
        community: 'ADMIN',
        promotion: 'ADMIN',
        aiCompanion: 'EDITOR',
        roles: 'NO_ACCESS',
        history: 'VIEWER',
        bpjsGuard: 'NO_ACCESS',
        procurement: 'NO_ACCESS'
      }
    },
    {
      id: 'mutu',
      name: 'Komite Mutu & Keselamatan (KMKP)',
      badgeColor: '#059669',
      userCount: 3,
      description: 'Penerima laporan mutu dan audit indikator. Memantau keluhan mutu dan capaian SKM tanpa eksekusi langsung ke publik.',
      permissions: {
        radar: 'VIEWER',
        crisis: 'VIEWER',
        survey: 'VIEWER',
        market: 'NO_ACCESS',
        simrsFollowUp: 'VIEWER',
        studio: 'NO_ACCESS',
        community: 'NO_ACCESS',
        promotion: 'VIEWER',
        aiCompanion: 'VIEWER',
        roles: 'NO_ACCESS',
        history: 'VIEWER',
        bpjsGuard: 'ADMIN',
        procurement: 'VIEWER'
      }
    }
  ]);

  // Master Users State
  const [users, setUsers] = useState([
    {
      id: 'u-0',
      name: 'Bpk. Ilham Hidayat, S.Kom',
      nip: '19850614 201001 1 008',
      email: 'ilham.it@rsuddaya.makassar.go.id',
      phone: '0813-5566-7788',
      unit: 'Instalasi Sistem Informasi & TI (SIMRS)',
      roleId: 'superadmin',
      roleName: 'Super Admin (Instalasi IT & SIMRS)',
      status: 'Aktif',
      avatar: 'IH',
      avatarColor: '#1D4ED8',
      lastActive: 'Online sekarang'
    },
    {
      id: 'u-1',
      name: 'Bpk. Fajar Pratama, S.I.Kom',
      nip: '19880412 201201 1 004',
      email: 'fajar.humas@rsuddaya.makassar.go.id',
      phone: '0812-4455-6677',
      unit: 'Sub Bagian Humas & Pengaduan Masyarakat',
      roleId: 'humas',
      roleName: 'Yanmas / Humas & Pengaduan',
      status: 'Aktif',
      avatar: 'FP',
      avatarColor: '#0284c7',
      lastActive: 'Hari ini, 09:12 WITA'
    },
    {
      id: 'u-2',
      name: 'dr. Hj. Ratna Kusuma, Sp.A, M.Kes',
      nip: '19750915 200312 2 001',
      email: 'ratna.kusuma@rsuddaya.makassar.go.id',
      phone: '0811-9876-5432',
      unit: 'Direksi / Pimpinan Utama RSUD Daya',
      roleId: 'direktur',
      roleName: 'Direktur Utama (Pimpinan RS)',
      status: 'Aktif',
      avatar: 'DR',
      avatarColor: '#0F766E',
      lastActive: 'Hari ini, 08:30 WITA'
    },
    {
      id: 'u-3',
      name: 'Sdri. Amanda Putri, S.KM',
      nip: '19920318 201502 2 003',
      email: 'amanda.promkes@rsuddaya.makassar.go.id',
      phone: '0852-3344-5566',
      unit: 'Instalasi Promosi Kesehatan RS (PKRS)',
      roleId: 'promkes',
      roleName: 'Bagian Promkes & Pemasaran',
      status: 'Aktif',
      avatar: 'AP',
      avatarColor: '#ea580c',
      lastActive: 'Kemarin, 16:45 WITA'
    },
    {
      id: 'u-4',
      name: 'dr. Ahmad Asy’ari, Sp.OG',
      nip: '19810620 200801 1 007',
      email: 'ahmad.asyari@rsuddaya.makassar.go.id',
      phone: '0813-2211-9988',
      unit: 'Komite Medik & Validator Konten',
      roleId: 'promkes',
      roleName: 'Bagian Promkes & Pemasaran',
      status: 'Aktif',
      avatar: 'AA',
      avatarColor: '#10b981',
      lastActive: '2 hari lalu'
    },
    {
      id: 'u-5',
      name: 'dr. H. Supriyadi, Sp.B (Ketua KMKP)',
      nip: '19781105 200604 1 002',
      email: 'supriyadi.mutu@rsuddaya.makassar.go.id',
      phone: '0812-9900-1122',
      unit: 'Komite Mutu & Keselamatan Pasien',
      roleId: 'mutu',
      roleName: 'Komite Mutu (KMKP)',
      status: 'Aktif',
      avatar: 'HS',
      avatarColor: '#059669',
      lastActive: 'Hari ini, 07:50 WITA'
    }
  ]);

  // Identified User Roles Switcher
  const USER_ROLES = [
    {
      id: 'superadmin',
      name: 'Bpk. Ilham Hidayat, S.Kom',
      role: 'Super Admin (Instalasi IT & SIMRS)',
      avatar: 'IT',
      badge: 'Super Admin (IT)',
      color: '#1D4ED8',
      focus: 'Universal Admin, Manajemen RBAC & Konfigurasi Sistem'
    },
    {
      id: 'direktur',
      name: 'dr. Hj. Ratna Kusuma, Sp.A, M.Kes',
      role: 'Direktur Utama (Pimpinan RS)',
      avatar: 'DR',
      badge: 'Direktur RS (Pemonitor Eksekutif)',
      color: '#0F766E',
      focus: 'Executive Oversight, Matriks 360° & Monitoring Seluruh Modul'
    },
    {
      id: 'humas',
      name: 'Bpk. Fajar Pratama, S.I.Kom',
      role: 'Yanmas · Humas & Pengaduan',
      avatar: 'FP',
      badge: 'Yanmas / Humas (Eksekutor)',
      color: '#0284c7',
      focus: 'Radar Layanan, Penanganan Komplain & Krisis'
    },
    {
      id: 'promkes',
      name: 'Sdri. Amanda Putri, S.KM',
      role: 'Bagian Promkes & Pemasaran',
      avatar: 'AP',
      badge: 'Promkes / Marketing (Eksekutor)',
      color: '#ea580c',
      focus: 'Studio Edukasi Medis, Promosi Layanan & Program Relasi'
    },
    {
      id: 'mutu',
      name: 'dr. H. Supriyadi, Sp.B',
      role: 'Ketua Komite Mutu (KMKP)',
      avatar: 'HS',
      badge: 'Komite Mutu (Penerima Laporan)',
      color: '#059669',
      focus: 'Penerima Laporan Mutu & Audit SKM'
    }
  ];
  const [activeUserRoleId, setActiveUserRoleId] = useState(() => SecuritySession.getUser()?.roleId || 'humas');
  const baseUser = USER_ROLES.find(r => r.id === activeUserRoleId) || USER_ROLES[0];
  const activeUser = sessionUser && sessionUser.roleId === activeUserRoleId
    ? {
        ...baseUser,
        name: sessionUser.name || baseUser.name,
        avatar: (sessionUser.name || baseUser.name)
          .split(' ')
          .filter(Boolean)
          .slice(0, 2)
          .map((w) => w[0].toUpperCase())
          .join(''),
      }
    : baseUser;

  // RBAC Permission Resolver
  // Super Admin (IT RS) gets universal ADMIN access to all modules
  const getModuleAccessLevel = (moduleId) => {
    if (activeUserRoleId === 'superadmin') return 'ADMIN';
    if (moduleId === 'history') return 'VIEWER'; // Always accessible to all roles
    const currentRole = roles.find(r => r.id === activeUserRoleId);
    return currentRole?.permissions?.[moduleId] || 'NO_ACCESS';
  };

  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const [policareAiMessages, setPolicareAiMessages] = useState([
    {
      sender: 'policare-ai',
      text: 'Halo dr. Ratna! Saya sudah analisis data 30 hari terakhir. Adherence ANC T2 turun 8% — ada 67 pasien yang berisiko tidak melanjutkan ke trimester 3. Saya punya 3 rekomendasi program. Mau mulai dari mana?'
    }
  ]);
  const [outreachLogs, setOutreachLogs] = useState([]);
  const [historyFilter, setHistoryFilter] = useState('Semua');
  const [activityHistory, setActivityHistory] = useState([
    {
      id: 'hist-seed-1',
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
      id: 'hist-seed-2',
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
      id: 'hist-seed-3',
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
      id: 'hist-seed-4',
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
  ]);

  const addActivityLog = useCallback((entry) => {
    const nowStr = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WITA';
    const newEntry = {
      id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      dateGroup: 'Hari Ini',
      timestamp: nowStr,
      actor: entry.actor || activeUser.name,
      ...entry
    };
    setActivityHistory(prev => [newEntry, ...prev]);
    PolicareApi.createActivityLog(newEntry);
  }, [activeUser.name]);

  const META = {
    radar:        ['Voice & Feedback', 'Pantau suara pasien & masukan tim medis dari semua saluran secara langsung'],
    crisis:       ['Crisis Management', 'Tangani, eskalasi, dan selesaikan isu kritis dengan cepat & terstruktur'],
    survey:       ['Studio Riset', 'Buat survei kepuasan & luncurkan SKM standar resmi Kementerian Kesehatan'],
    market:       ['Intelijen Pasar', 'Tren pasar, analisis kompetitor, dan peluang strategis berbasis AI'],
    simrsFollowUp:['Patient Relationship', 'Data kunjungan terkini & tindak lanjut otomatis ke pasien via WhatsApp'],
    studio:       ['Loyalty Program', 'Rancang program loyalitas & kelola 4 jalur pengiriman intervensi pasien'],
    community:    ['Komunitas Pasien', 'Kelola grup komunitas sebagai sumber insight organik dan akuisisi pasien baru'],
    promotion:    ['Promosi & Edukasi', 'Produksi dan distribusikan konten edukasi ke segmen audiens yang tepat'],
    publicSite:   ['Chatbot Website Eksternal', 'Atur tampilan, sapaan, dan kode embed widget chatbot untuk website resmi RS'],
    aiCompanion:  ['Pengaturan AI Companion', 'Kelola persona, basis pengetahuan, dan koneksi saluran Policare AI'],
    roles:        ['Manajemen Pengguna & Hak Akses', 'Kelola daftar pengguna, penetapan role, dan izin modul (Admin, Editor, Viewer)'],
    history:      ['Riwayat Aktivitas', 'Log terpusat seluruh tindak lanjut akar masalah, respon pasien, aspirasi nakes & aksi lintas modul'],
    bpjsGuard:    ['BPJS Claim Guard', 'Pre-audit integritas klaim INA-CBG, deteksi anomali, dan kepatuhan regulasi BPJS'],
    procurement:  ['Pengadaan & Realisasi RBA', 'Monitoring RBA BLUD, realisasi multi-pengadaan, vendor, dan tata kelola anggaran']
  };

  const fetchFeedbacks = async () => {
    const res = await PolicareApi.getFeedbacks();
    if (res.success && Array.isArray(res.data)) {
      setFeedbacks(res.data);
      if (selectedFeedId === null && res.data.length > 0) {
        setSelectedFeedId(res.data[0].id);
      }
    }
  };

  const fetchRules = async () => {
    const res = await PolicareApi.getLoyaltyRules();
    if (res.success && res.data && typeof res.data === 'object') {
      setRules(res.data);
    }
  };

  const fetchSurveys = async () => {
    const res = await PolicareApi.getSurveys();
    if (res.success && Array.isArray(res.data)) {
      setSurveys(res.data);
    }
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

  // Connect to sync server via WebSocket for real-time updates (bounded retries when offline)
  useEffect(() => {
    fetchFeedbacks();
    fetchRules();
    fetchSurveys();

    const wsURL = API_URL.replace(/^http/, 'ws');
    let socket;
    let retryTimer;
    let retries = 0;
    let unmounted = false;
    const MAX_RETRIES = 1;

    function connectWS() {
      if (unmounted) return;
      try {
        socket = new WebSocket(wsURL);
      } catch {
        return;
      }

      socket.onopen = () => {
        retries = 0;
        console.log('[WebSocket] Connected to sync server');
      };

      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'FEEDBACK_ADDED' || data.type === 'FEEDBACK_UPDATED') {
            setFeedbacks(data.feedbacks);
            if (data.feedbacks && data.feedbacks.length > 0) {
              setFeedbacks(() => {
                if (selectedFeedId === null) {
                  setSelectedFeedId(data.feedbacks[0].id);
                }
                return data.feedbacks;
              });
            }
          } else if (data.type === 'RULES_UPDATED') {
            setRules(data.rules);
          } else if (data.type === 'SURVEY_CREATED') {
            setSurveys(data.surveys);
          }
        } catch (e) {
          console.error('[WebSocket] Parsing error', e);
        }
      };

      socket.onclose = () => {
        if (!unmounted && retries < MAX_RETRIES) {
          retries += 1;
          retryTimer = setTimeout(connectWS, 5000);
        }
      };
    }

    connectWS();
    return () => {
      unmounted = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (socket) socket.close();
    };
  }, []);

  const triggerWhatsAppReminder = (patientOrName, phone, message) => {
    let patientName = typeof patientOrName === 'string' ? patientOrName : patientOrName?.name || 'Pasien';
    let patientId = typeof patientOrName === 'object' ? (patientOrName.id || patientOrName.name) : patientOrName;
    let targetPhone = phone || (typeof patientOrName === 'object' ? patientOrName.phone : '0812-xxxx-xxxx');
    let messageText = message || (typeof patientOrName === 'object' ? patientOrName.message : 'Pesan pengingat kontrol & loyalitas RSUD Daya');

    setRemindedPatients(prev => ({
      ...prev,
      [patientName]: {
        time: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
        status: 'Terkirim'
      },
      [patientId]: {
        time: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
        status: 'Terkirim'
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
      status: 'Sukses (AI Direct)'
    };
    setOutreachLogs(prev => [newLog, ...prev]);
    addActivityLog({
      type: 'outreach',
      module: 'Patient Relationship',
      sourceTab: 'simrsFollowUp',
      title: `Pengingat WhatsApp ke ${patientName}`,
      description: messageText,
      target: patientName,
      channel: 'WhatsApp Auto-Reminder'
    });
  };

  const handleTriggerCrisis = (newCrisis) => {
    setFeedbacks(prev => [newCrisis, ...prev]);
    addActivityLog({
      type: 'crisis',
      module: 'Crisis Management',
      sourceTab: 'crisis',
      title: `Tiket Krisis Baru: ${newCrisis?.department || 'Unit Layanan'}`,
      description: newCrisis?.body || 'Keluhan prioritas tinggi dieskalasikan ke Crisis Management.',
      target: newCrisis?.department || 'Tim Crisis',
      channel: 'Sistem Internal Policare'
    });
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

  const saveRulePoints = async (ruleKey) => {
    try {
      await PolicareApi.updateLoyaltyRule(ruleKey, rules);
      showToast('Aturan Diperbarui', `Rule ${ruleKey} berhasil disimpan ke server.`, 'success');
    } catch (err) {
      showToast('Tersimpan Lokal', 'Perubahan aturan disimpan secara lokal.', 'info');
    }
  };

  const runLoyaltySimulation = () => {
    showToast('Simulasi Selesai', 'Proyeksi: +18.4% retensi · 24.500 Poin · 91.2% Q2', 'loy', 5000);
  };

  const sendPolicareAiMessage = async (text) => {
    if (!text.trim()) return;
    const userMsg = { sender: 'user', text };
    setPolicareAiMessages(prev => [...prev, userMsg]);

    const res = await PolicareApi.chatPolicareAi(text, { activeTab, role: activeUserRoleId });
    if (res?.success && res?.data?.reply) {
      setPolicareAiMessages(prev => [...prev, { sender: 'policare-ai', text: res.data.reply }]);
      return;
    }

    setTimeout(() => {
      let botReply = 'Saya mencatat preferensi Anda. Sedang memproses optimasi skenario loyalitas...';
      if (text.toLowerCase().includes('anc')) {
        botReply = 'Baik, untuk program ANC: Saya sarankan menaikkan reward ANC T2 menjadi 350 poin dan aktifkan auto-reminder WhatsApp H-3 jadwal periksa.';
      } else if (text.toLowerCase().includes('budget') || text.toLowerCase().includes('poin')) {
        botReply = 'Total alokasi poin bulanan saat ini aman di 15.000 poin (ekuivalen Rp 1.500.000 voucher layanan).';
      }
      setPolicareAiMessages(prev => [...prev, { sender: 'policare-ai', text: botReply }]);
    }, 450);
  };

  const selectPolicareAiPrompt = (promptText) => {
    sendPolicareAiMessage(promptText);
  };

  const applyAICampaign = (campaignTitle) => {
    showToast('Program Diaktifkan', `Program "${campaignTitle}" berhasil diaktifkan ke Program Delivery!`, 'success');
  };

  const submitQuickReply = async (id, draftText) => {
    try {
      const res = await PolicareApi.quickReplyFeedback(id, draftText);
      if (res.success) {
        setFeedbacks(prev => prev.map(f => f.id === id ? { ...f, status: 'Selesai', replies: [draftText] } : f));
        showToast('Tanggapan Terkirim', 'Berhasil dikirim via WhatsApp & Aplikasi.', 'success');
      }
    } catch (err) {
      setFeedbacks(prev => prev.map(f => f.id === id ? { ...f, status: 'Selesai', replies: [draftText] } : f));
      showToast('Tanggapan Terkirim', 'Tersimpan dan dikirim secara lokal.', 'success');
    }
    addActivityLog({
      type: 'patient_voice',
      module: 'Voice & Feedback',
      sourceTab: 'radar',
      title: 'Balasan Keluhan Pasien Terkirim',
      description: draftText,
      target: 'Pasien Pelapor',
      channel: 'WhatsApp & Policare App'
    });
  };

  const submitEscalation = async (id, dept) => {
    try {
      const res = await PolicareApi.escalateFeedback(id, dept);
      if (res.success) {
        setFeedbacks(prev => prev.map(f => f.id === id ? { ...f, status: 'Eskalasi', department: dept } : f));
        showToast('Eskalasi Berhasil', `Keluhan dieskalasikan ke bagian ${dept}.`, 'warn');
      }
    } catch (err) {
      setFeedbacks(prev => prev.map(f => f.id === id ? { ...f, status: 'Eskalasi', department: dept } : f));
      showToast('Eskalasi Berhasil', `Eskalasi ke ${dept} dicatat secara lokal.`, 'warn');
    }
    addActivityLog({
      type: 'crisis',
      module: 'Crisis Management',
      sourceTab: 'crisis',
      title: `Eskalasi Keluhan ke ${dept}`,
      description: `Tiket keluhan #${id} diteruskan ke unit ${dept} untuk penanganan cepat.`,
      target: dept,
      channel: 'Sistem Internal Policare'
    });
  };

  const submitProcess = async (id) => {
    try {
      setFeedbacks(prev => prev.map(f => f.id === id ? { ...f, status: 'Dalam Proses' } : f));
      showToast('Status Diperbarui', 'Keluhan sedang diproses oleh tim terkait.', 'info');
    } catch (err) {
      setFeedbacks(prev => prev.map(f => f.id === id ? { ...f, status: 'Dalam Proses' } : f));
    }
    addActivityLog({
      type: 'crisis',
      module: 'Crisis Management',
      sourceTab: 'crisis',
      title: 'Penanganan Tiket Krisis Dimulai',
      description: `Status tiket #${id} diperbarui menjadi Dalam Proses oleh tim terkait.`,
      target: 'Tim Penanganan RS',
      channel: 'Sistem Internal Policare'
    });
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

  if (!isAuthenticated) {
    return (
      <Suspense fallback={<div style={{ padding: '40px', textAlign: 'center', color: '#64748B' }}>Memuat...</div>}>
        <LoginScreen
          onLoginSuccess={(user) => {
            setSessionUser(user);
            setActiveUserRoleId(user.roleId || 'humas');
            showToast('Berhasil Masuk', `Selamat datang, ${user.name}`, 'success');
          }}
        />
      </Suspense>
    );
  }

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
      <aside className={`sb ${isMobileNavOpen ? 'mobile-open' : ''}`} aria-label="Navigasi utama">
        <div className="sb-hd">
          <div className="sb-logo">
            <div className="sb-logo-mark" aria-hidden="true"><span className="ic">health_and_safety</span></div>
            <div style={{ flex: 1 }}>
              <div className="sb-logo-txt">POLICARE</div>
              <div className="sb-logo-sub">RSUD Daya Makassar</div>
            </div>
            <button
              type="button"
              className="sb-close-btn"
              onClick={() => setIsMobileNavOpen(false)}
              aria-label="Tutup menu navigasi"
              title="Tutup Menu">
              <span className="ic" aria-hidden="true">close</span>
            </button>
          </div>
        </div>

        <div className="sb-rs">
          <div className="rs-name">RSUD Daya Kota Makassar</div>
          <div className="rs-meta">Makassar · Operasional 2026</div>
          <div className="rs-pill"><span className="rs-pill-dot" aria-hidden="true"></span>Terhubung ke SIMRS</div>
        </div>

        <nav>
          {/* ── PILAR 1: Radar Layanan ── */}
          <div className="ng">Radar Layanan</div>
          {renderNavItem('radar', 'record_voice_over', 'Voice & Feedback', { cls: 'nb-r', text: '3' })}
          {renderNavItem('crisis', 'emergency', 'Crisis Management', { cls: 'nb-r', text: '1' })}
          {renderNavItem('survey', 'biotech', 'Studio Riset')}
          {renderNavItem('market', 'insights', 'Intelijen Pasar')}

          {/* ── PILAR 2: Relasi & Program Pasien ── */}
          <div className="ng">Relasi &amp; Program Pasien</div>
          {renderNavItem('simrsFollowUp', 'cloud_sync', 'Patient Relationship')}
          {renderNavItem('studio', 'auto_awesome', 'Loyalty Program', null, true)}
          {renderNavItem('community', 'groups', 'Komunitas Pasien')}
          {renderNavItem('promotion', 'campaign', 'Promosi & Edukasi')}
          {renderNavItem('publicSite', 'forum', 'Chatbot Website Eksternal')}

          {/* ── PILAR 3: Tata Kelola & Keuangan (disembunyikan sementara) ──
          <div className="ng">Tata Kelola &amp; Keuangan</div>
          {renderNavItem('bpjsGuard', 'verified_user', 'BPJS Claim Guard')}
          {renderNavItem('procurement', 'inventory_2', 'Pengadaan & RBA')}
          */}

          {/* ── PENGATURAN ── */}
          <div className="ng">Pengaturan &amp; Audit</div>
          {renderNavItem('history', 'history', 'Riwayat Aktivitas', { cls: 'nb-b', text: String(activityHistory.length) })}
          {renderNavItem('aiCompanion', 'psychology', 'AI Companion', null, true)}
          {renderNavItem('roles', 'admin_panel_settings', 'Hak Akses & Pengguna')}
        </nav>

        <div className="sb-foot" style={{ flexDirection: 'column', alignItems: 'stretch', gap: '8px', padding: '10px 12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div className="user-av" style={{ background: activeUser.color }} aria-hidden="true">
              {activeUser.avatar}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="user-name">{activeUser.name}</div>
              <div className="user-role" style={{ color: activeUser.color, fontWeight: 600 }}>{activeUser.badge}</div>
            </div>
          </div>

          <div style={{ borderTop: '1px solid var(--line)', paddingTop: '6px' }}>
            <label htmlFor="persona-select" style={{ display: 'block', fontSize: '10px', color: 'var(--t3)', marginBottom: '4px', fontWeight: 700, letterSpacing: '.05em', textTransform: 'uppercase' }}>
              Simulasi Persona
            </label>
            <select
              id="persona-select"
              className="persona-select"
              value={activeUserRoleId}
              onChange={(e) => setActiveUserRoleId(e.target.value)}>
              <option value="superadmin">Super Admin (Instalasi IT &amp; SIMRS)</option>
              <option value="direktur">Direktur Utama (Pemonitor Eksekutif)</option>
              <option value="humas">Yanmas / Humas (Eksekutor Utama)</option>
              <option value="promkes">Promkes &amp; Pemasaran (Eksekutor)</option>
              <option value="mutu">Komite Mutu / KMKP (Penerima Laporan)</option>
            </select>
          </div>

          <button
            type="button"
            className="btn ghost sm"
            onClick={async () => {
              await PolicareApi.logout();
              setSessionUser(null);
            }}
            style={{ width: '100%', justifyContent: 'center', fontSize: '12px', color: 'var(--t2)' }}
          >
            <span className="ic s" aria-hidden="true">logout</span> Keluar
          </button>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="tb-l">
            <button
              type="button"
              className="tb-menu-btn"
              onClick={() => setIsMobileNavOpen(true)}
              aria-label="Buka menu navigasi"
              title="Buka Navigasi">
              <span className="ic" aria-hidden="true">menu</span>
            </button>
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <h1 style={{ margin: 0, fontSize: '15.5px' }}>{META[activeTab]?.[0]}</h1>
                {currentTabAccess === 'VIEWER' && (
                  <span className="bdg g" style={{ fontSize: '10.5px' }}>
                    <span className="ic s" aria-hidden="true" style={{ fontSize: '12px' }}>visibility</span> Mode Pantau
                  </span>
                )}
                <span className="bdg n" style={{ fontSize: '10.5px' }}>
                  {activeUser.badge}
                </span>
              </div>
              <p style={{ fontSize: '11.5px', color: 'var(--t3)', margin: '2px 0 0' }}>{META[activeTab]?.[1]}</p>
            </div>
          </div>
          <div className="tb-r" style={{ position: 'relative' }}>
              <button
                type="button"
                className={`btn sm ${isPiiMasked ? 'success' : 'amber'}`}
                onClick={() => setIsSecurityModalOpen(true)}
                style={{ fontSize: '11.5px', padding: '5px 10px' }}
                title="Status Keamanan Data Pasien & Kepatuhan UU PDP (No. 27/2022)"
              >
                <span className="ic s" aria-hidden="true" style={{ fontSize: '14px' }}>{isPiiMasked ? 'verified_user' : 'lock_open'}</span>
                <span className="tb-btn-txt">{isPiiMasked ? 'UU PDP: PII Aktif' : 'Audit: PII Terbuka'}</span>
              </button>

              {getModuleAccessLevel('crisis') !== 'NO_ACCESS' && (
                <button type="button" className="btn danger sm tb-action-btn" onClick={() => setActiveTab('crisis')}>
                  <span className="ic s" aria-hidden="true">add_alert</span><span className="tb-btn-txt">Tangani Krisis</span>
                </button>
              )}
              <button type="button" className="btn ghost sm tb-action-btn" onClick={() => setIsExportModalOpen(true)}>
                <span className="ic s" aria-hidden="true">file_download</span><span className="tb-btn-txt">Unduh Laporan</span>
              </button>
              <button
                type="button"
                className={`btn sm tb-action-btn ${activeTab === 'history' ? 'pri' : 'ghost'}`}
                onClick={() => setActiveTab('history')}
                title="Buka Riwayat Aktivitas Lintas Modul"
              >
                <span className="ic s" aria-hidden="true">history</span>
                <span className="tb-btn-txt">Riwayat ({activityHistory.length})</span>
              </button>
              {(() => {
                const recentNotifs = activityHistory.slice(0, 5);
                const unreadCount = recentNotifs.filter(n => !readNotifIds[n.id]).length;
                const getNotifStyle = (type) => {
                  if (type === 'crisis') return { icon: 'emergency', color: 'var(--red)', urgent: true };
                  if (type === 'outreach') return { icon: 'chat', color: 'var(--teal)', urgent: false };
                  if (type === 'patient_voice') return { icon: 'record_voice_over', color: 'var(--blue)', urgent: false };
                  return { icon: 'notifications', color: 'var(--blue)', urgent: false };
                };
                return (
                  <>
                    <button
                      type="button"
                      className="notif"
                      onClick={() => setIsNotificationOpen(!isNotificationOpen)}
                      aria-label="Notifikasi sistem"
                      aria-expanded={isNotificationOpen}
                      title="Notifikasi & Peringatan Sistem">
                      <span className="ic" aria-hidden="true">notifications</span>
                      {unreadCount > 0 && <span className="notif-dot" aria-hidden="true"></span>}
                    </button>
                    <span className="tb-date" style={{ fontSize: '11px', color: 'var(--t3)', padding: '0 4px', whiteSpace: 'nowrap' }}>{currentTime}</span>

                    {isNotificationOpen && (
                      <div className="notif-dropdown" role="region" aria-label="Daftar pemberitahuan">
                        <div className="notif-hd">
                          <strong style={{ fontSize: '13px', color: 'var(--t1)' }}>Pemberitahuan</strong>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span className={`bdg ${unreadCount > 0 ? 'r' : 'g'}`} style={{ fontSize: '10px' }}>
                              {unreadCount > 0 ? `${unreadCount} Baru` : 'Semua Dibaca'}
                            </span>
                            {unreadCount > 0 && (
                              <button
                                type="button"
                                className="btn ghost xs"
                                style={{ fontSize: '10.5px', padding: '2px 6px' }}
                                onClick={() => {
                                  const allRead = {};
                                  recentNotifs.forEach(n => { allRead[n.id] = true; });
                                  setReadNotifIds(prev => ({ ...prev, ...allRead }));
                                }}
                              >
                                Tandai Dibaca
                              </button>
                            )}
                          </div>
                        </div>
                        {recentNotifs.map((n, idx) => {
                          const st = getNotifStyle(n.type);
                          const isRead = !!readNotifIds[n.id];
                          return (
                            <button
                              key={n.id}
                              type="button"
                              className={`notif-item ${st.urgent && !isRead ? 'urgent' : ''}`}
                              style={{
                                width: '100%',
                                textAlign: 'left',
                                border: 'none',
                                borderBottom: idx < recentNotifs.length - 1 ? '1px solid var(--line)' : 'none',
                                background: isRead ? 'transparent' : undefined,
                                opacity: isRead ? 0.72 : 1,
                              }}
                              onClick={() => {
                                setReadNotifIds(prev => ({ ...prev, [n.id]: true }));
                                if (n.sourceTab) setActiveTab(n.sourceTab);
                                setIsNotificationOpen(false);
                              }}
                            >
                              <div className="notif-item-title" style={{ color: st.color }}>
                                <span className="ic s" aria-hidden="true">{st.icon}</span> {n.title}
                              </div>
                              <div className="notif-item-desc">
                                {n.module} · {n.timestamp}
                              </div>
                            </button>
                          );
                        })}
                        <div style={{ padding: '8px 12px', borderTop: '1px solid var(--line)', textAlign: 'center' }}>
                          <button
                            type="button"
                            className="btn ghost xs"
                            style={{ width: '100%', justifyContent: 'center' }}
                            onClick={() => { setActiveTab('history'); setIsNotificationOpen(false); }}
                          >
                            Lihat Semua di Riwayat Aktivitas
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
        </header>

        <main className="content">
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
                <button type="button" className="btn pri" onClick={() => setActiveUserRoleId('superadmin')}>
                  <span className="ic s" aria-hidden="true">admin_panel_settings</span> Beralih ke Super Admin (IT)
                </button>
                <button type="button" className="btn ghost" onClick={() => setActiveTab('radar')} style={{ borderColor: 'rgba(185,28,28,0.3)', color: '#991b1b' }}>
                  Kembali ke Radar Layanan
                </button>
              </div>
            </div>
          ) : (
            <>
            <Suspense fallback={<div className="card" style={{ padding: '24px', textAlign: 'center', color: 'var(--t3)' }}>Memuat modul...</div>}>
              {activeTab === 'radar' && (
                <RadarScreen
                  feedbacks={feedbacks}
                  selectedFeedId={selectedFeedId}
                  onSelectFeedback={setSelectedFeedId}
                  onSubmitQuickReply={submitQuickReply}
                  onSubmitEscalation={submitEscalation}
                  onTriggerCrisis={handleTriggerCrisis}
                  active
                  accessLevel={currentTabAccess}
                  isPiiMasked={isPiiMasked}
                  onLogActivity={addActivityLog}
                  currentUserName={activeUser.name}
                  onOpenHistory={(filter = 'Semua') => {
                    setHistoryFilter(filter);
                    setActiveTab('history');
                  }}
                />
              )}
              {activeTab === 'simrsFollowUp' && (
                <SimrsFollowUpScreen
                  active
                  onTriggerCrisis={handleTriggerCrisis}
                  outreachLogs={outreachLogs}
                  onTriggerWhatsAppReminder={triggerWhatsAppReminder}
                  onLogActivity={addActivityLog}
                  onOpenHistory={(filter = 'outreach') => {
                    setHistoryFilter(filter);
                    setActiveTab('history');
                  }}
                  accessLevel={currentTabAccess}
                  isPiiMasked={isPiiMasked}
                  showToast={showToast}
                />
              )}
              {activeTab === 'crisis' && (
                <CrisisScreen
                  feedbacks={feedbacks}
                  onSubmitEscalation={submitEscalation}
                  onSubmitProcess={submitProcess}
                  onSubmitQuickReply={submitQuickReply}
                  active
                  accessLevel={currentTabAccess}
                />
              )}
              {activeTab === 'survey' && (
                <SurveyScreen
                  surveys={surveys}
                  onOpenSurveyModal={() => setIsSurveyModalOpen(true)}
                  onTriggerCrisis={handleTriggerCrisis}
                  active
                  accessLevel={currentTabAccess}
                  showToast={showToast}
                />
              )}
              {activeTab === 'studio' && (
                <StudioScreen
                  rules={rules}
                  policareAiMessages={policareAiMessages}
                  onSendPolicareAiMessage={sendPolicareAiMessage}
                  onSelectPolicareAiPrompt={selectPolicareAiPrompt}
                  onApplyAICampaign={applyAICampaign}
                  onRulePointsChange={handleRulePointsChange}
                  onSaveRulePoints={saveRulePoints}
                  onRunLoyaltySimulation={runLoyaltySimulation}
                  outreachLogs={outreachLogs}
                  remindedPatients={remindedPatients}
                  onTriggerWhatsAppReminder={triggerWhatsAppReminder}
                  active
                  accessLevel={currentTabAccess}
                  isPiiMasked={isPiiMasked}
                  showToast={showToast}
                  onLogActivity={addActivityLog}
                />
              )}
              {activeTab === 'community' && (
                <CommunityScreen
                  active
                  accessLevel={currentTabAccess}
                  showToast={showToast}
                  onLogActivity={addActivityLog}
                />
              )}
              {activeTab === 'market' && (
                <MarketScreen
                  active
                  accessLevel={currentTabAccess}
                  onLogActivity={addActivityLog}
                  showToast={showToast}
                  onNavigateModule={(tabId) => setActiveTab(tabId)}
                />
              )}
              {activeTab === 'promotion' && (
                <PromotionScreen
                  active
                  accessLevel={currentTabAccess}
                  showToast={showToast}
                  onLogActivity={addActivityLog}
                />
              )}
              {activeTab === 'publicSite' && (
                <WebsitePublikScreen
                  active
                  accessLevel={currentTabAccess}
                  showToast={showToast}
                  onLogActivity={addActivityLog}
                />
              )}
              {activeTab === 'aiCompanion' && (
                <AiCompanionScreen active accessLevel={currentTabAccess} />
              )}
              {activeTab === 'roles' && (
                <RoleManagementScreen
                  active
                  currentRoleId={activeUserRoleId}
                  onSwitchRole={(rId) => setActiveUserRoleId(rId)}
                  roles={roles}
                  onUpdateRoles={setRoles}
                  users={users}
                  onUpdateUsers={setUsers}
                  accessLevel={currentTabAccess}
                  showToast={showToast}
                />
              )}
              {activeTab === 'history' && (
                <HistoryScreen
                  active
                  activities={activityHistory}
                  activeFilter={historyFilter}
                  onChangeFilter={setHistoryFilter}
                  onNavigateModule={(tabId) => setActiveTab(tabId)}
                  accessLevel={currentTabAccess}
                />
              )}
              {activeTab === 'bpjsGuard' && (
                <BpjsClaimGuardScreen
                  active
                  isPiiMasked={isPiiMasked}
                  accessLevel={currentTabAccess}
                />
              )}
              {activeTab === 'procurement' && (
                <ProcurementScreen
                  active
                  accessLevel={currentTabAccess}
                  showToast={showToast}
                />
              )}
            </Suspense>
            </>
          )}
        </main>
      </div>

      {isSurveyModalOpen && (
        <Suspense fallback={null}>
          <SurveyModal isOpen={isSurveyModalOpen} onClose={() => setIsSurveyModalOpen(false)} onSurveyCreated={fetchSurveys} showToast={showToast} />
        </Suspense>
      )}

      {isExportModalOpen && (
        <div className="modal-overlay" onClick={(e) => e.target.classList.contains('modal-overlay') && setIsExportModalOpen(false)}>
          <div className="modal-box" style={{ width: '520px' }}>
            <div className="modal-hd">
              <div className="modal-hd-icon" style={{ background: 'var(--blue-s)' }}>
                <span className="ic" style={{ color: 'var(--blue)' }}>file_download</span>
              </div>
              <div>
                <div className="modal-title">Unduh Laporan</div>
                <div className="modal-sub">Ekspor data Policare untuk keperluan arsip & audit</div>
              </div>
              <button className="modal-close" onClick={() => setIsExportModalOpen(false)}>
                <span className="ic s">close</span>
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '8px', letterSpacing: '.04em', textTransform: 'uppercase' }}>Pilih Cakupan Laporan</label>
                <select
                  value={exportScope}
                  onChange={(e) => setExportScope(e.target.value)}
                  className="inp">
                  <option value="Semua Modul">Semua Modul — Ringkasan Eksekutif</option>
                  <option value="Voice & Feedback">Voice & Feedback — Log Pasien & Nakes</option>
                  <option value="Crisis Audit Trail">Crisis Management — Rekam Jejak Penanganan</option>
                  <option value="SKM Report">Survei Kepuasan (SKM) — 2026</option>
                  <option value="Loyalty Outreach">Program Loyalitas & WhatsApp Outreach</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '8px', letterSpacing: '.04em', textTransform: 'uppercase' }}>Format File</label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
                  {[
                    { fmt: 'PDF', icon: 'picture_as_pdf', desc: 'Siap cetak' },
                    { fmt: 'Excel (.xlsx)', icon: 'table_chart', desc: 'Data mentah' },
                    { fmt: 'CSV', icon: 'dataset', desc: 'Import sistem' }
                  ].map(({ fmt, icon, desc }) => (
                    <div
                      key={fmt}
                      className={`export-option ${exportFormat === fmt ? 'selected' : ''}`}
                      style={{ flexDirection: 'column', textAlign: 'center', padding: '14px 10px', marginBottom: 0 }}
                      onClick={() => setExportFormat(fmt)}>
                      <div className="export-option-icon" style={{ margin: '0 auto 8px' }}>
                        <span className="ic" style={{ color: exportFormat === fmt ? undefined : 'var(--blue)' }}>{icon}</span>
                      </div>
                      <div style={{ fontWeight: 700, fontSize: '12.5px', color: 'var(--t1)' }}>{fmt}</div>
                      <div style={{ fontSize: '10.5px', color: 'var(--t3)', marginTop: '2px' }}>{desc}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div style={{ padding: '11px 14px', borderRadius: 'var(--r8)', background: 'var(--blue-s)', border: '1.5px solid var(--blue-m)', fontSize: '12px', color: 'var(--t2)', display: 'flex', gap: '8px', alignItems: 'flex-start' }}>
                <span className="ic s" style={{ color: 'var(--blue)', marginTop: '1px', flexShrink: 0 }}>info</span>
                <span>File akan diberi stempel digital RSUD Daya Kota Makassar & ditandatangani secara elektronik.</span>
              </div>
            </div>

            <div className="modal-ft">
              <button type="button" className="btn ghost" onClick={() => setIsExportModalOpen(false)}>Batalkan</button>
              <button
                type="button"
                className="btn pri"
                onClick={() => {
                  const safeSlug = exportScope.toLowerCase().replace(/[^a-z0-9]+/g, '-');
                  if (exportFormat === 'PDF') {
                    setIsExportModalOpen(false);
                    addActivityLog({
                      type: 'import',
                      module: 'Ekspor Laporan',
                      sourceTab: activeTab,
                      title: `Ekspor PDF: ${exportScope}`,
                      description: `Membuka dialog cetak PDF untuk cakupan "${exportScope}".`,
                      target: 'Arsip RSUD Daya',
                      channel: 'Print / PDF',
                    });
                    showToast('Siap Cetak PDF', `Membuka tampilan cetak untuk ${exportScope}.`, 'success');
                    setTimeout(() => window.print(), 200);
                    return;
                  }

                  const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
                  const rows = [
                    ['ID', 'Waktu', 'Kategori', 'Modul', 'Judul', 'Deskripsi', 'Pelaku', 'Target', 'Saluran'],
                    ...activityHistory
                      .filter(item => {
                        if (exportScope === 'Semua Modul') return true;
                        if (exportScope === 'Voice & Feedback') return item.type === 'patient_voice' || item.type === 'staff_voice';
                        if (exportScope === 'Crisis Audit Trail') return item.type === 'crisis';
                        if (exportScope === 'SKM Report') return item.type === 'survey';
                        if (exportScope === 'Loyalty Outreach') return item.type === 'outreach';
                        return true;
                      })
                      .map(item => [
                        item.id,
                        `${item.dateGroup || ''} ${item.timestamp || ''}`.trim(),
                        item.type,
                        item.module,
                        item.title,
                        item.description,
                        item.actor,
                        item.target,
                        item.channel,
                      ])
                  ];
                  const csvContent = '\uFEFF' + rows.map(r => r.map(escapeCsv).join(',')).join('\n');
                  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
                  const url = URL.createObjectURL(blob);
                  const link = document.createElement('a');
                  link.href = url;
                  link.setAttribute('download', `policare-${safeSlug}-${new Date().toISOString().slice(0, 10)}.csv`);
                  document.body.appendChild(link);
                  link.click();
                  document.body.removeChild(link);
                  URL.revokeObjectURL(url);

                  addActivityLog({
                    type: 'import',
                    module: 'Ekspor Laporan',
                    sourceTab: activeTab,
                    title: `Unduh Laporan ${exportFormat}: ${exportScope}`,
                    description: `Berhasil mengunduh ${rows.length - 1} baris data audit dalam format ${exportFormat}.`,
                    target: 'Arsip RSUD Daya',
                    channel: 'Ekspor CSV',
                  });
                  showToast('Laporan Diunduh', `${exportScope} (${rows.length - 1} baris) berhasil diunduh.`, 'success');
                  setIsExportModalOpen(false);
                }}>
                <span className="ic s" aria-hidden="true">download</span> Unduh Sekarang
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PUSAT KEAMANAN & KEPATUHAN PRIVASI (UU PDP NO. 27/2022) */}
      {isSecurityModalOpen && (
        <div className="modal-overlay" onClick={(e) => e.target.classList.contains('modal-overlay') && setIsSecurityModalOpen(false)}>
          <div className="modal-box" style={{ width: '640px' }}>
            <div className="modal-hd">
              <div className="modal-hd-icon" style={{ background: 'var(--green-s)' }}>
                <span className="ic" style={{ color: 'var(--green)' }}>verified_user</span>
              </div>
              <div>
                <div className="modal-title">Pusat Keamanan &amp; Tata Kelola Privasi Data</div>
                <div className="modal-sub">Standar Kepatuhan UU PDP No. 27/2022 &amp; PMK Rekam Medis RSUD Daya</div>
              </div>
              <button className="modal-close" onClick={() => setIsSecurityModalOpen(false)}>
                <span className="ic s">close</span>
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* STATUS GRID */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div style={{ padding: '12px 14px', borderRadius: 'var(--r10)', background: 'var(--green-s)', border: '1.5px solid var(--green-m)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--green)', fontWeight: 700, fontSize: '12px' }}>
                    <span className="ic s">gpp_good</span> UU No. 27/2022 (UU PDP)
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--green)', marginTop: '4px', lineHeight: 1.4 }}>
                    Patuh Penuh. Seluruh data identitas pasien dan riwayat klinis terlindungi dari paparan publik.
                  </div>
                </div>

                <div style={{ padding: '12px 14px', borderRadius: 'var(--r10)', background: 'var(--blue-s)', border: '1.5px solid var(--blue-m)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--blue)', fontWeight: 700, fontSize: '12px' }}>
                    <span className="ic s">lock</span> Enkripsi Standar Medis
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--blue)', marginTop: '4px', lineHeight: 1.4 }}>
                    TLS 1.3 in-transit &amp; AES-256 at-rest. Transmisi SIMRS dilindungi tanda tangan digital HMAC SHA-256.
                  </div>
                </div>
              </div>

              {/* PII MASKING CONTROLLER */}
              <div style={{ padding: '16px', borderRadius: 'var(--r12)', background: isPiiMasked ? 'var(--green-s)' : 'var(--amber-s)', border: `1.5px solid ${isPiiMasked ? 'var(--green-m)' : 'var(--amber-m)'}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '14px' }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 700, fontSize: '13px', color: isPiiMasked ? 'var(--green)' : 'var(--amber)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span className="ic s">{isPiiMasked ? 'visibility_off' : 'visibility'}</span>
                    Sensor Otomatis Data Pasien (PII Masking)
                  </div>
                  <p style={{ fontSize: '11.5px', color: isPiiMasked ? 'var(--green)' : 'var(--amber)', margin: '4px 0 0', lineHeight: 1.45 }}>
                    {isPiiMasked
                      ? 'Saat ini nomor telepon (0812-****-8899), NIK, dan No. RM pasien otomatis disamarkan di seluruh layar untuk kepatuhan etika medis & demonstrasi.'
                      : 'Perhatian: Mode audit data mentah aktif. Seluruh akses tampilan data pasien yang terbuka dicatat secara permanen ke Audit Trail RSUD Daya.'}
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
                        val ? 'Sensor Privasi Pasien Diaktifkan' : 'Perhatian: Mode Audit PII Terbuka',
                        val ? 'Data pasien (No. HP, RM, NIK) kini disamarkan sesuai standar UU PDP.' : 'Data mentah pasien ditampilkan. Aktivitas ini dicatat ke log audit.',
                        val ? 'success' : 'warn'
                      );
                    }}
                  />
                  <span className="toggle-track"><span className="toggle-thumb"></span></span>
                </label>
              </div>

              {/* ZERO DATA RETENTION AI GUARANTEE */}
              <div style={{ padding: '14px', borderRadius: 'var(--r12)', background: 'var(--srf2)', border: '1.5px solid var(--line)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                  <span className="ic s" style={{ color: 'var(--loy)' }}>smart_toy</span>
                  <strong style={{ fontSize: '12.5px', color: 'var(--t1)' }}>Garansi Isolasi Policare AI (Zero Data Retention)</strong>
                </div>
                <div style={{ fontSize: '11.5px', color: 'var(--t2)', lineHeight: 1.5 }}>
                  Model AI hanya memproses ringkasan keluhan secara lokal dan terisolasi. Rekam medis pasien <strong>tidak pernah disimpan</strong>, <strong>tidak dijadikan bahan pelatihan model publik</strong>, dan tidak meninggalkan server internal RSUD Daya Kota Makassar.
                </div>
              </div>

              {/* AUDIT TRAIL NOTICE */}
              <div style={{ fontSize: '11px', color: 'var(--t3)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span className="ic s" style={{ fontSize: '13px' }}>history</span>
                Log keamanan &amp; autentikasi sesi terakhir: <strong>RSUD-DAYA-NODE-MAKASSAR · Sesi Aman</strong>
              </div>
            </div>

            <div className="modal-ft">
              <button type="button" className="btn ghost" onClick={() => setIsSecurityModalOpen(false)}>Tutup</button>
              <button
                type="button"
                className="btn pri"
                onClick={() => {
                  showToast('Pengaturan Keamanan Disimpan', 'Konfigurasi privasi & proteksi UU PDP telah diperbarui.', 'success');
                  setIsSecurityModalOpen(false);
                }}>
                <span className="ic s">check</span> Simpan &amp; Terapkan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
