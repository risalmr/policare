import { useState, useEffect } from 'react';
import { PiiMasker } from '../utils/security';
import { PolicareApi } from '../services/policareApi';

/* ─────────────────────────────────────────────────────────────────────────────
 *  RadarScreen.jsx — Voice & Feedback Intelligence Hub (Pilar 1)
 *
 *  Arsitektur Pemisahan Suara:
 *  1. Suara Pasien (Voice of Customer / VOC):
 *     - Kanal: WhatsApp CS, Telepon, Tatap Muka, Kotak Saran, Policare App, Google Reviews.
 *     - Mengukur sentimen pasien, skor SKM Permenpan-RB & NPS resmi rumah sakit.
 *  2. Suara Tim Medis & Staf Internal (Voice of Employee / VOE):
 *     - Kanal: Masukan Dokter DPJP, Bidan VK, Perawat, Farmasi, Admisi, Analis Lab.
 *     - Fitur: Upvoting sejawat, urgensi klinis, kendala SIMRS/alkes, tindak lanjut manajemen.
 *  3. Matriks Korelasi Layanan 360° (Cross-Voice 360° Correlation Matrix):
 *     - Mempertemukan sinyal keluhan pasien dengan kendala internal staf secara berdampingan
 *       tanpa mencampuradukkan data dasar dan skor kepuasan pasien.
 * ─────────────────────────────────────────────────────────────────────────────*/

export default function RadarScreen({
  feedbacks = [],
  selectedFeedId,
  onSelectFeedback,
  onSubmitQuickReply,
  onSubmitEscalation,
  onTriggerCrisis,
  active,
  accessLevel = 'ADMIN',
  isPiiMasked = true,
  onLogActivity,
  currentUserName,
  onOpenHistory
}) {
  const isReadOnly = accessLevel === 'VIEWER';
  const [activeSubTab, setActiveSubTab] = useState('patient'); // 'patient' | 'staff' | 'matrix' | 'analytics'

  // Patient Voice Filters
  const [patientChannelFilter, setPatientChannelFilter] = useState('Semua');
  const [patientSentimentFilter, setPatientSentimentFilter] = useState('Semua');

  // Staff Voice Filters
  const [staffRoleFilter, setStaffRoleFilter] = useState('Semua');
  const [staffCategoryFilter, setStaffCategoryFilter] = useState('Semua');
  const [staffShiftFilter, setStaffShiftFilter] = useState('Semua');

  // Selected Item States
  const [selectedPatientFeedId, setSelectedPatientFeedId] = useState(selectedFeedId || null);
  const [selectedStaffFeedId, setSelectedStaffFeedId] = useState('sf-1');

  // Modals
  const [isManualPatientModalOpen, setIsManualPatientModalOpen] = useState(false);
  const [isSpreadsheetModalOpen, setIsSpreadsheetModalOpen] = useState(false);
  const [isStaffInputModalOpen, setIsStaffInputModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);

  // Correlation 360 Follow-up & Bulk Modal State
  const [correlationModalItems, setCorrelationModalItems] = useState(null); // null | array of correlation objects
  const [selectedCorrelationIds, setSelectedCorrelationIds] = useState([]);
  const [correlationRecipient, setCorrelationRecipient] = useState('Komite Mutu (KMKP)');
  const [correlationChannel, setCorrelationChannel] = useState('system'); // 'system' | 'whatsapp_pdf' | 'print'
  const [correlationNote, setCorrelationNote] = useState('');
  const [dispatchedCorrelations, setDispatchedCorrelations] = useState({});
  const [activeStrengthInfoId, setActiveStrengthInfoId] = useState(null);

  const CORRELATION_PAIRS = [
    {
      id: 'corr-1',
      title: 'KORELASI 1: WAKTU TUNGGU FARMASI',
      unit: 'Depo Farmasi Rawat Jalan',
      strength: 'Korelasi Kuat (94%)',
      strengthReason: 'Skor 94% dihitung dari irisan waktu, kesamaan unit, dan kecocokan akar masalah antara keluhan Pasien & Publik dan laporan Internal Staf & Tim Medis.',
      strengthFactors: [
        'Kesamaan Unit: Depo Farmasi Rawat Jalan (100%)',
        'Irisan Jam Puncak: 09:00–11:30 WITA (antre cetak etiket & tunggu obat 2.5 jam)',
        'Kecocokan Topik: Keluhan waktu tunggu racikan ↔ keterbatasan 1 unit printer etiket',
        'Volume Bukti: 18% keluhan Pasien & Publik + laporan langsung Apoteker'
      ],
      accentColor: '#ef4444',
      badgeClass: 'r',
      vocBg: '#fef2f2',
      vocBorder: '#fecaca',
      vocTitleColor: '#991b1b',
      vocTextColor: '#7f1d1d',
      vocSourceColor: '#b91c1c',
      vocTitle: 'Keluhan Waktu Tunggu 2.5 Jam',
      vocBody: 'Antre obat racikan sampai 2.5 jam padahal kondisi sedang pusing setelah periksa dokter...',
      vocSource: 'Google Review & WhatsApp CS (18% responden mengeluhkan hal serupa)',
      voeTitle: 'Usulan Printer Barcode & Shift',
      voeBody: 'Apoteker lapor mesin cetak etiket resep hanya 1 unit sehingga tim racik antre cetak etiket pada jam puncak 09:00-11:30...',
      voeStatus: 'Usulan Staf Tercatat (Menunggu Disposisi Tindak Lanjut)',
      recommendation: 'Percepat instalasi printer etiket + aktifkan Layanan Antar Obat Gratis.'
    },
    {
      id: 'corr-2',
      title: 'KORELASI 2: ANTREAN USG 4D POLI KEBIDANAN',
      unit: 'Poliklinik Obgyn',
      strength: 'Korelasi Sedang (82%)',
      strengthReason: 'Skor 82% menunjukkan keterkaitan kuat antara kepadatan ruang tunggu pasien USG dan pola kedatangan serentak yang dilaporkan bidan.',
      strengthFactors: [
        'Kesamaan Unit: Poliklinik Obgyn (100%)',
        'Irisan Waktu: Jam praktik pagi pemeriksaan USG 4D',
        'Kecocokan Topik: Kursi ruang tunggu padat ↔ penumpukan pasien tanpa slot jam',
        'Volume Bukti: Laporan Tatap Muka, SKM, dan usulan Bidan Poliklinik'
      ],
      accentColor: '#3b82f6',
      badgeClass: 'b',
      vocBg: '#eff6ff',
      vocBorder: '#bfdbfe',
      vocTitleColor: '#1e40af',
      vocTextColor: '#1e3a8a',
      vocSourceColor: '#2563eb',
      vocTitle: 'Kursi Tunggu Padat saat Jam Praktik',
      voeTitle: 'Alokasi Shift Slot USG',
      vocBody: 'Antrean USG 4D agak padat dan ruang tunggu perlu tambahan kursi cadangan untuk ibu hamil...',
      vocSource: 'Tatap Muka Meja Informasi & SKM',
      voeBody: 'Bidan Poliklinik mengusulkan pembagian slot booking berbasis jam kedatangan via WhatsApp Policare agar pasien tidak menumpuk di jam yang sama...',
      voeStatus: 'Usulan Bidan Tercatat (Menunggu Tindak Lanjut Manajemen)',
      recommendation: 'Terapkan sistem booking per jam + sediakan 6 kursi tambahan.'
    }
  ];

  // Manual Patient Input Form State
  const [manualReporterType, setManualReporterType] = useState('Pasien Langsung');
  const [manualReporterName, setManualReporterName] = useState('');
  const [manualName, setManualName] = useState('');
  const [manualRm, setManualRm] = useState('');
  const [manualPhone, setManualPhone] = useState('');
  const [manualChannel, setManualChannel] = useState('Telepon Langsung ke CS / Humas');
  const [manualDept, setManualDept] = useState('Poli Obgyn (Kebidanan)');
  const [manualCustomDept, setManualCustomDept] = useState('');
  const [manualCategory, setManualCategory] = useState('Waktu Tunggu & Antrean');
  const [manualSentiment, setManualSentiment] = useState('Kritis');
  const [manualStars, setManualStars] = useState(2);
  const [manualBody, setManualBody] = useState('');
  const [manualRecorder, setManualRecorder] = useState('Bpk. Fajar Pratama (Humas PR)');

  // Spreadsheet & File Import Modal State
  const [importMode, setImportMode] = useState('link'); // 'link' | 'upload'
  const [sheetsUrl, setSheetsUrl] = useState('https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZj_RSUD_Daya_CallLogs_2026/edit');
  const [sheetsStatus, setSheetsStatus] = useState('Terkoneksi (Sinkronisasi Otomatis Tiap 15 Menit)');
  const [isSyncing, setIsSyncing] = useState(false);
  const [uploadedFile, setUploadedFile] = useState(null);
  const [uploadedParsedRows, setUploadedParsedRows] = useState([]);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  // Staff Voice Input Form State
  const [staffName, setStaffName] = useState('');
  const [staffIsAnonymous, setStaffIsAnonymous] = useState(false);
  const [staffRole, setStaffRole] = useState('Bidan');
  const [staffUnit, setStaffUnit] = useState('Kamar Bersalin (VK)');
  const [staffShift, setStaffShift] = useState('Shift Pagi (07:00-14:00)');
  const [staffCategory, setStaffCategory] = useState('Sistem SIMRS & IT');
  const [staffCustomCategory, setStaffCustomCategory] = useState('');
  const [staffUrgency, setStaffUrgency] = useState('Tinggi');
  const [staffBody, setStaffBody] = useState('');

  // Master & History Staff Name Suggestions (persisted in localStorage)
  const MASTER_STAFF_NAMES = [
    "dr. Ahmad Asy'ari",
    'Bidan Sri Wahyuni',
    'Ns. Ratna Dewi',
    'dr. Supriyadi',
    'Apt. Rahmat Hidayat',
    'Bpk. Fajar Pratama',
    'Sdri. Amanda Putri'
  ];
  const [staffNameHistory, setStaffNameHistory] = useState(() => {
    try {
      const saved = localStorage.getItem('policare_staff_name_history');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Initial Patient Feedbacks (Voice of Customer / VOC)
  const [patientFeedbacks, setPatientFeedbacks] = useState([
    {
      id: 'pf-1',
      name: 'Ny. Ratna S.',
      meta: 'Ibu Pasien Anak · RM-882103',
      phone: '0812-4455-6677',
      channel: 'Telepon CS',
      channelType: 'manual_phone',
      recorder: 'Dicatat oleh Bpk. Fajar (Humas) via Panggilan Telepon CS',
      sentiment: 'Kritis',
      stars: 1,
      time: 'Hari ini, 08:30 WITA',
      category: 'Pelayanan Medis',
      department: 'Poli Anak & Farmasi',
      status: 'Open',
      body: 'Ibu pasien menelepon ke nomor Humas mengeluhkan dugaan takaran sirup obat anak berbeda dengan arahan dokter di Poli Anak.',
      aiReplyDraft: 'Yth. Ibu Ratna, terima kasih telah menghubungi Humas RSUD Daya. Tim Manajerial Medis kami segera mengonfirmasi resep ke dokter spesialis anak penanggung jawab dan menghubungi Ibu kembali dalam 30 menit.',
      replies: []
    },
    {
      id: 'pf-2',
      name: 'Ny. Hendrawati',
      meta: 'Pasien Kebidanan · RM-883912',
      phone: '0852-9988-1122',
      channel: 'Tatap Muka / Front Desk',
      channelType: 'manual_frontdesk',
      recorder: 'Dicatat oleh Sdri. Amanda (Front Office CS Meja Informasi)',
      sentiment: 'Medium',
      stars: 3,
      time: 'Hari ini, 09:15 WITA',
      category: 'Waktu Tunggu & Antrean',
      department: 'Poli Obgyn',
      status: 'Open',
      body: 'Pasien menyampaikan langsung di meja informasi bahwa antrean USG 4D agak padat dan ruang tunggu perlu tambahan kursi cadangan.',
      aiReplyDraft: 'Terima kasih atas saran Ibu Hendrawati. Kami telah menambahkan 6 kursi tambahan di lobi Poliklinik Kebidanan.',
      replies: []
    },
    {
      id: 'pf-3',
      name: 'Bpk. Ridwan Hakim',
      meta: 'Keluarga Pasien Rawat Inap',
      phone: '0813-1122-3344',
      channel: 'Kotak Saran Fisik',
      channelType: 'manual_box',
      recorder: 'Pengambilan berkala Kotak Saran Bangsal Melati Lt. 3',
      sentiment: 'Positif',
      stars: 5,
      time: 'Kemarin, 16:45 WITA',
      category: 'Pelayanan Rawat Inap',
      department: 'Rawat Inap Melati',
      status: 'Selesai',
      body: 'Perawat Bangsal Melati sangat tanggap dan ramah saat membantu proses ganti infus anak saya di malam hari. Luar biasa!',
      aiReplyDraft: 'Terima kasih banyak atas apresiasi Bpk. Ridwan Hakim. Ucapan terima kasih telah kami teruskan ke tim perawat Bangsal Melati.',
      replies: ['Telah dibacakan pada Morning Briefing Keperawatan']
    },
    {
      id: 'pf-4',
      name: 'Ibu Maya Lestari',
      meta: 'Pasien Umum · Google Review',
      phone: '0878-3344-5566',
      channel: 'Google Reviews',
      channelType: 'digital_google',
      recorder: 'Sinkronisasi Otomatis Google Business Profile',
      sentiment: 'Kritis',
      stars: 1,
      time: 'Hari ini, 07:10 WITA',
      category: 'Waktu Tunggu & Antrean',
      department: 'Depo Farmasi',
      status: 'Open',
      body: 'Antre obat racikan sampai 2.5 jam padahal kondisi sedang pusing setelah periksa dokter. Tolong ditambah petugas raciknya.',
      aiReplyDraft: 'Halo Ibu Maya, mohon maaf atas waktu tunggu farmasi yang kurang nyaman. Kami sedang melakukan penambahan asisten apoteker di jam sibuk pagi ini.',
      replies: []
    },
    {
      id: 'pf-5',
      name: 'Ibu Dian Safitri',
      meta: 'Pasien Member · Policare App',
      phone: '0821-5566-7788',
      channel: 'Policare App',
      channelType: 'digital_app',
      recorder: 'Rating Pasca Konsultasi Aplikasi Mobile',
      sentiment: 'Positif',
      stars: 5,
      time: 'Kemarin, 19:20 WITA',
      category: 'Fasilitas & Layanan',
      department: 'Klinik Laktasi',
      status: 'Selesai',
      body: 'Konsultasi laktasi dengan Bidan Sri sangat mencerahkan! Teknik menyusuinya langsung cocok untuk bayi saya yang baru 1 minggu.',
      aiReplyDraft: 'Senang mendengar kabar baik ini Ibu Dian! Jangan ragu untuk bergabung di Komunitas Alumni Persalinan RSUD Daya.',
      replies: ['Poin reward +50 telah dikirimkan']
    }
  ]);

  // Initial Internal Staff Feedbacks (Voice of Employee / VOE)
  const [staffFeedbacks, setStaffFeedbacks] = useState([
    {
      id: 'sf-1',
      name: 'dr. Supriyadi, Sp.B',
      role: 'Dokter Spesialis Bedah',
      unit: 'Kamar Operasi (OK)',
      shift: 'Shift Pagi (07:00-14:00)',
      category: 'Ketersediaan Obat & Alkes',
      urgency: 'Tinggi',
      title: 'Stok benang bedah Vicryl 3-0 sering terlambat dikirim dari Gudang Farmasi ke OK',
      body: 'Beberapa kali jadwal tindakan operasi tergeser 15-20 menit karena menunggu pengiriman benang bedah dari gudang utama. Mohon disiapkan buffer stock tetap di depo OK.',
      time: 'Hari ini, 08:15 WITA',
      status: 'Dalam Tindak Lanjut',
      upvotes: 19,
      hasUpvoted: false,
      managementResponse: 'Telah disetujui bersama Kepala Farmasi: Buffer stock di depo OK ditambah 5 box per shift per hari ini.'
    },
    {
      id: 'sf-2',
      name: 'Bidan Sri Wahyuni, S.ST',
      role: 'Bidan Koordinator VK',
      unit: 'Kamar Bersalin (VK)',
      shift: 'Shift Siang (14:00-21:00)',
      category: 'Sistem SIMRS & IT',
      urgency: 'Tinggi',
      title: 'Fitur input partograf digital di SIMRS sering lag saat jam pergantian shift',
      body: 'Saat jam 14:00 WITA sistem SIMRS lambat memuat data riwayat persalinan. Mohon tim IT melakukan optimasi server dan alokasi bandwidth khusus ruang bersalin.',
      time: 'Kemarin, 15:30 WITA',
      status: 'Ditangani Tim IT',
      upvotes: 26,
      hasUpvoted: true,
      managementResponse: 'Tim IT RS telah mengalokasikan dedicated memory cache untuk modul persalinan SIMRS Ruang VK.'
    },
    {
      id: 'sf-3',
      name: 'Apt. Hendra Kurniawan, S.Farm',
      role: 'Apoteker Penanggung Jawab',
      unit: 'Depo Farmasi Rawat Jalan',
      shift: 'Shift Pagi (07:00-14:00)',
      category: 'Fasilitas & Alur Kerja',
      urgency: 'Tinggi',
      title: 'Usulan penambahan printer barcode etiket resep kedua & staf racik cadangan jam sibuk',
      body: 'Untuk memangkas waktu tunggu farmasi dari 28 menit menjadi < 15 menit, kami membutuhkan 1 unit printer thermal etiket tambahan agar petugas racik tidak mengantre mesin cetak pada jam puncak 09:00-11:30.',
      time: '2 Hari lalu',
      status: 'Disetujui Pengadaan',
      upvotes: 34,
      hasUpvoted: false,
      managementResponse: 'Pengajuan 1 unit printer etiket telah disetujui Direktur dan diteruskan ke Bagian Pengadaan (Procurement).'
    },
    {
      id: 'sf-4',
      name: 'Ns. Ratna Dewi, S.Kep',
      role: 'Perawat Bangsal',
      unit: 'Rawat Inap Bangsal Melati',
      shift: 'Shift Malam (21:00-07:00)',
      category: 'Inovasi Pelayanan',
      urgency: 'Inovasi',
      title: 'Ide: Pasang QR Code Panggil Perawat Tambahan di Dekat Tempat Tidur Pasien',
      body: 'Selain tombol bel kabel, keluarga pasien sering menanyakan jadwal obat/infus. Jika ada QR Call terhubung ke station perawat, respon keluhan di kamar bisa lebih cepat teratasi sebelum jadi komplain.',
      time: '3 Hari lalu',
      status: 'Review Komite Mutu',
      upvotes: 17,
      hasUpvoted: false,
      managementResponse: 'Ide sangat inovatif! Sedang diuji coba (pilot project) di 5 kamar VIP Bangsal Melati.'
    },
    {
      id: 'sf-5',
      name: 'Anonim (Staf Admisi / Kasir)',
      role: 'Staf Admisi & Billing',
      unit: 'Kasir Rawat Jalan',
      shift: 'Shift Pagi (07:00-14:00)',
      category: 'Komunikasi Antar-Unit',
      urgency: 'Sedang',
      title: 'Pembaruan tarif paket persalinan belum seragam di brosur cetak vs SIMRS',
      body: 'Ada selisih informasi antara lembar brosur promosi lama dengan tarif paket SC terkini di sistem. Mohon Humas memperbarui banner & brosur fisik di lobi.',
      time: '4 Hari lalu',
      status: 'Selesai',
      upvotes: 12,
      hasUpvoted: false,
      managementResponse: 'Brosur lama telah ditarik seluruhnya dan diganti dengan cetakan versi Agustus 2026.'
    }
  ]);

  // Sync external feedbacks if passed
  useEffect(() => {
    if (feedbacks && feedbacks.length > 0) {
      setPatientFeedbacks(prev => {
        const existingIds = new Set(prev.map(p => p.id));
        const newFromProps = feedbacks.filter(f => !existingIds.has(f.id)).map(f => ({
          ...f,
          channelType: f.channel?.toLowerCase().includes('telepon') ? 'manual_phone' : 'digital_app',
          recorder: f.recorder || 'Sistem Terintegrasi'
        }));
        return [...newFromProps, ...prev];
      });
    }
  }, [feedbacks]);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Submit Manual Patient Feedback
  const handleSaveManualPatientFeedback = (e) => {
    e.preventDefault();
    if (!manualName.trim() || !manualBody.trim()) {
      showToast('⚠️ Nama Pasien dan Isi Keluhan wajib diisi!');
      return;
    }

    const finalDept = manualDept === 'Lainnya' ? manualCustomDept.trim() : manualDept;
    if (manualDept === 'Lainnya' && !finalDept) {
      showToast('⚠️ Silakan tuliskan nama Poli / Unit Layanan lainnya!');
      return;
    }

    const reporterLabel =
      manualReporterType !== 'Pasien Langsung' && manualReporterName.trim()
        ? `${manualReporterType} (${manualReporterName.trim()})`
        : manualReporterType;

    const computedStars = manualSentiment === 'Positif' ? 5 : manualSentiment === 'Medium' ? 3 : manualStars;

    const newId = `pf-manual-${Date.now()}`;
    const newFeedback = {
      id: newId,
      name: manualName,
      meta: manualRm ? `${reporterLabel} · ${manualRm}` : `${reporterLabel} (Non-RM)`,
      phone: manualPhone || '0812-xxxx-xxxx',
      channel: manualChannel,
      channelType: manualChannel.includes('Telepon') ? 'manual_phone' : manualChannel.includes('Tatap Muka') ? 'manual_frontdesk' : 'manual_box',
      recorder: `Dicatat oleh ${manualRecorder}`,
      sentiment: manualSentiment,
      stars: computedStars,
      time: 'Baru saja',
      category: manualCategory,
      department: finalDept,
      status: 'Open',
      body: manualBody,
      aiReplyDraft: `Yth. ${manualReporterType !== 'Pasien Langsung' && manualReporterName.trim() ? manualReporterName.trim() : manualName}, terima kasih atas masukan yang disampaikan kepada tim Humas RSUD Daya mengenai ${manualCategory}. Kami sedang menindaklanjutinya ke bagian ${finalDept}.`,
      replies: []
    };

    setPatientFeedbacks([newFeedback, ...patientFeedbacks]);
    setSelectedPatientFeedId(newId);
    setIsManualPatientModalOpen(false);
    PolicareApi.createManualFeedback({
      name: manualName,
      channel: manualChannel,
      body: manualBody,
      department: finalDept,
      sentiment: manualSentiment
    });
    showToast(`✅ Suara ${manualReporterType === 'Pasien Langsung' ? 'Pasien' : 'Pendamping'} "${manualName}" berhasil dicatat oleh Humas ke Voice & Feedback!`);
    onLogActivity?.({
      type: 'patient_voice',
      module: 'Voice & Feedback (Pasien & Publik)',
      sourceTab: 'radar',
      title: `Input Suara ${manualReporterType === 'Pasien Langsung' ? 'Pasien' : 'Pendamping'}: ${manualName}`,
      description: `${finalDept} (${manualSentiment}) — "${manualBody.slice(0, 100)}${manualBody.length > 100 ? '...' : ''}"`,
      actor: manualRecorder || currentUserName,
      target: finalDept,
      channel: manualChannel
    });

    // Reset
    setManualReporterType('Pasien Langsung');
    setManualReporterName('');
    setManualName('');
    setManualRm('');
    setManualPhone('');
    setManualDept('Poli Obgyn (Kebidanan)');
    setManualCustomDept('');
    setManualBody('');
  };

  // Sync / Import Spreadsheet
  const handleSyncSpreadsheet = () => {
    setIsSyncing(true);
    setTimeout(() => {
      setIsSyncing(false);
      const importedData = [
        {
          id: `pf-sheet-${Date.now()}-1`,
          name: 'Ny. Desy Anggraini',
          meta: 'Pasien Kebidanan · RM-884012',
          phone: '0812-7788-9900',
          channel: 'Telepon CS',
          channelType: 'manual_phone',
          recorder: 'Diimpor otomatis dari Google Sheets "Log_Telepon_CS_Agustus"',
          sentiment: 'Medium',
          stars: 3,
          time: 'Hari ini, 10:00 WITA',
          category: 'Jadwal Dokter',
          department: 'Poli Obgyn',
          status: 'Open',
          body: 'Menanyakan kepastian jam praktik dokter Sp.OG yang bergeser 30 menit karena operasi darurat.',
          aiReplyDraft: 'Halo Ibu Desy, jadwal praktik dokter hari ini dimulai pukul 10.30 WITA setelah operasi selesai.',
          replies: []
        }
      ];

      setPatientFeedbacks(prev => [...importedData, ...prev]);
      setIsSpreadsheetModalOpen(false);
      showToast(`📊 Berhasil mengimpor data telepon pasien dari Google Sheets!`);
      onLogActivity?.({
        type: 'import',
        module: 'Voice & Feedback (Impor)',
        sourceTab: 'radar',
        title: `Sinkronisasi Google Sheets (${importedData.length} Data)`,
        description: 'Data log telepon CS & formulir pasien offline diimpor ke Voice & Feedback.',
        actor: currentUserName,
        target: 'Database Suara Pasien',
        channel: 'Google Sheets Connector'
      });
    }, 1000);
  };

  // Parse CSV text into feedback objects
  const parseCsvRows = (text) => {
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    if (lines.length < 2) return [];
    const delimiter = lines[0].includes(';') ? ';' : ',';
    const splitLine = (line) => {
      const result = [];
      let current = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          inQuotes = !inQuotes;
        } else if (ch === delimiter && !inQuotes) {
          result.push(current.trim());
          current = '';
        } else {
          current += ch;
        }
      }
      result.push(current.trim());
      return result;
    };

    const headers = splitLine(lines[0]).map(h => h.toLowerCase());
    return lines.slice(1).map((line, idx) => {
      const cols = splitLine(line);
      const getCol = (keywords, fallbackIdx) => {
        const i = headers.findIndex(h => keywords.some(k => h.includes(k)));
        return (i >= 0 ? cols[i] : cols[fallbackIdx]) || '';
      };
      const name = getCol(['nama pasien', 'nama', 'pasien'], 0) || `Pasien Impor #${idx + 1}`;
      const reporter = getCol(['pelapor', 'sumber', 'pendamping'], 1) || 'Pasien Langsung';
      const rm = getCol(['rm', 'rekam medis'], 2);
      const phone = getCol(['kontak', 'hp', 'wa', 'telepon'], 3) || '0812-xxxx-xxxx';
      const channel = getCol(['saluran', 'kanal', 'channel'], 4) || 'Impor CSV';
      const dept = getCol(['poli', 'unit', 'departemen'], 5) || 'Poli Umum';
      const rawSentiment = getCol(['sentimen', 'tingkat'], 6) || 'Medium';
      const sentiment = /kritis|negatif|berat/i.test(rawSentiment)
        ? 'Kritis'
        : /positif|baik|puas/i.test(rawSentiment)
          ? 'Positif'
          : 'Medium';
      const body = getCol(['keluhan', 'isi', 'saran', 'pesan'], 7) || cols[cols.length - 1] || '-';

      return {
        id: `pf-upload-${Date.now()}-${idx}`,
        name,
        meta: rm ? `${reporter} · ${rm}` : `${reporter} (Impor File)`,
        phone,
        channel,
        channelType: 'manual_box',
        recorder: `Diimpor dari file CSV`,
        sentiment,
        stars: sentiment === 'Positif' ? 5 : sentiment === 'Medium' ? 3 : 1,
        time: 'Baru saja',
        category: 'Impor Batch',
        department: dept,
        status: 'Open',
        body,
        aiReplyDraft: `Yth. ${name}, terima kasih atas masukan yang disampaikan kepada tim Humas RSUD Daya terkait ${dept}. Kami sedang menindaklanjutinya.`,
        replies: []
      };
    });
  };

  // Handle .xlsx / .csv file selection
  const handleFileSelect = (file) => {
    if (!file) return;
    const ext = file.name.split('.').pop().toLowerCase();
    if (!['xlsx', 'xls', 'csv'].includes(ext)) {
      showToast('⚠️ Format file tidak didukung. Harap unggah file .xlsx, .xls, atau .csv');
      return;
    }
    setUploadedFile(file);
    if (ext === 'csv') {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const parsed = parseCsvRows(ev.target?.result || '');
        setUploadedParsedRows(parsed);
      };
      reader.readAsText(file);
    } else {
      setUploadedParsedRows([]);
    }
  };

  // Import uploaded file into feedbacks
  const handleImportUploadedFile = () => {
    if (!uploadedFile) return;
    setIsSyncing(true);
    setTimeout(() => {
      setIsSyncing(false);
      const ext = uploadedFile.name.split('.').pop().toLowerCase();
      let importedData = [];

      if (ext === 'csv' && uploadedParsedRows.length > 0) {
        importedData = uploadedParsedRows.map(r => ({
          ...r,
          recorder: `Diimpor dari file "${uploadedFile.name}"`
        }));
      } else {
        importedData = [
          {
            id: `pf-xlsx-${Date.now()}-1`,
            name: 'Tn. Arifin Hakim',
            meta: `Pasien Langsung · RM-885201`,
            phone: '0813-4411-2233',
            channel: `Impor ${ext.toUpperCase()}`,
            channelType: 'manual_box',
            recorder: `Diimpor dari file "${uploadedFile.name}"`,
            sentiment: 'Kritis',
            stars: 2,
            time: 'Baru saja',
            category: 'Waktu Tunggu & Antrean',
            department: 'Depo Farmasi / Apotek',
            status: 'Open',
            body: 'Antrean pengambilan obat racikan di loket farmasi siang hari mencapai lebih dari 50 menit tanpa informasi estimasi.',
            aiReplyDraft: 'Yth. Bapak Arifin, mohon maaf atas keterlambatan layanan farmasi. Tim kami telah melakukan evaluasi alur antrean obat racikan.',
            replies: []
          },
          {
            id: `pf-xlsx-${Date.now()}-2`,
            name: 'Ny. Kartika Dewi',
            meta: `Pendamping / Keluarga Pasien · RM-885204`,
            phone: '0852-7766-5544',
            channel: `Impor ${ext.toUpperCase()}`,
            channelType: 'manual_frontdesk',
            recorder: `Diimpor dari file "${uploadedFile.name}"`,
            sentiment: 'Positif',
            stars: 5,
            time: 'Baru saja',
            category: 'Pelayanan Medis',
            department: 'Poli Kebidanan (Obgyn)',
            status: 'Selesai',
            body: 'Pelayanan perawat dan dokter Poli Obgyn sangat ramah dan informatif menjelaskan hasil USG.',
            aiReplyDraft: 'Terima kasih atas apresiasi Ibu Kartika. Kami akan terus menjaga mutu pelayanan Poli Obgyn RSUD Daya.',
            replies: []
          }
        ];
      }

      setPatientFeedbacks(prev => [...importedData, ...prev]);
      setIsSpreadsheetModalOpen(false);
      setUploadedFile(null);
      setUploadedParsedRows([]);
      showToast(`📤 Berhasil mengimpor ${importedData.length} data suara pasien dari "${uploadedFile.name}"!`);
      onLogActivity?.({
        type: 'import',
        module: 'Voice & Feedback (Impor)',
        sourceTab: 'radar',
        title: `Impor File "${uploadedFile.name}" (${importedData.length} Baris)`,
        description: `Berhasil mengimpor ${importedData.length} entri suara pasien dari berkas ${ext.toUpperCase()}.`,
        actor: currentUserName,
        target: 'Database Suara Pasien',
        channel: `Upload ${ext.toUpperCase()}`
      });
    }, 800);
  };

  // Download CSV Template
  const handleDownloadCsvTemplate = () => {
    const csvContent =
      'Nama Pasien,Sumber Pelapor,No RM,No Kontak,Saluran,Unit Layanan,Sentimen,Isi Keluhan\n' +
      'Ny. Siti Aminah,Pasien Langsung,RM-882401,0812-3344-5566,Kotak Saran Fisik,Poli Kebidanan (Obgyn),Medium,Ruang tunggu poli nyaman namun pendingin ruangan kurang terasa.\n' +
      'An. Bagas Pratama,Pendamping / Keluarga Pasien (Ibu Kandung),RM-882409,0853-1122-3344,Telepon CS,Depo Farmasi / Apotek,Kritis,Waktu tunggu obat sirup anak lebih dari 45 menit.\n';
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'template_suara_pasien_policare.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  // Submit Staff Voice Input
  const handleSaveStaffFeedback = (e) => {
    e.preventDefault();
    if (!staffBody.trim()) {
      showToast('⚠️ Uraian Detail & Usulan Solusi wajib diisi!');
      return;
    }

    const finalCategory = staffCategory === 'Lainnya' ? staffCustomCategory.trim() : staffCategory;
    if (staffCategory === 'Lainnya' && !finalCategory) {
      showToast('⚠️ Silakan tuliskan Kategori Masukan lainnya!');
      return;
    }

    const trimmedName = staffName.trim();
    const isAnon = staffIsAnonymous || !trimmedName;
    const finalName = isAnon ? 'Anonim (Tenaga Medis / Staf)' : trimmedName;

    // Save non-anonymous name to history
    if (!isAnon) {
      setStaffNameHistory(prev => {
        const updated = [trimmedName, ...prev.filter(n => n !== trimmedName)].slice(0, 12);
        try {
          localStorage.setItem('policare_staff_name_history', JSON.stringify(updated));
        } catch {}
        return updated;
      });
    }

    const bodyText = staffBody.trim();
    const autoTitle = bodyText.length > 72 ? `${bodyText.slice(0, 72)}...` : bodyText;

    const newStaffItem = {
      id: `sf-${Date.now()}`,
      name: finalName,
      role: staffRole,
      unit: staffUnit,
      shift: staffShift,
      category: finalCategory,
      urgency: staffUrgency,
      title: autoTitle,
      body: bodyText,
      time: 'Baru saja',
      status: 'Review Komite Mutu',
      upvotes: 1,
      hasUpvoted: true,
      managementResponse: 'Aspirasi telah masuk ke Radar Suara Internal Nakes & diteruskan ke pimpinan unit.'
    };

    setStaffFeedbacks([newStaffItem, ...staffFeedbacks]);
    setSelectedStaffFeedId(newStaffItem.id);
    setIsStaffInputModalOpen(false);
    PolicareApi.createInternalStaffFeedback({
      role: finalName,
      category: finalCategory,
      body: bodyText,
      unit: staffUnit,
      urgency: staffUrgency
    });
    showToast(`🩺 Masukan internal dari unit ${staffUnit} berhasil disampaikan!`);
    onLogActivity?.({
      type: 'staff_voice',
      module: 'Voice & Feedback (Internal Staf & Tim Medis)',
      sourceTab: 'radar',
      title: `Aspirasi Internal ${staffUnit}: ${autoTitle}`,
      description: bodyText,
      actor: finalName,
      target: staffUnit,
      channel: `Form Aspirasi Nakes (${finalCategory})`
    });

    // Reset
    setStaffBody('');
    setStaffName('');
    setStaffIsAnonymous(false);
    setStaffCategory('Sistem SIMRS & IT');
    setStaffCustomCategory('');
  };

  // Upvote staff issue (kept for internal compatibility)
  const handleUpvoteStaffIssue = (issueId) => {
    PolicareApi.upvoteStaffFeedback(issueId);
    setStaffFeedbacks(prev => prev.map(item => {
      if (item.id === issueId) {
        const isUpvoted = item.hasUpvoted;
        return {
          ...item,
          upvotes: isUpvoted ? item.upvotes - 1 : item.upvotes + 1,
          hasUpvoted: !isUpvoted
        };
      }
      return item;
    }));
  };

  // Toggle correlation checkbox selection
  const toggleCorrelationSelection = (id) => {
    setSelectedCorrelationIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAllCorrelations = () => {
    const pendingIds = CORRELATION_PAIRS.filter(c => !dispatchedCorrelations[c.id]).map(c => c.id);
    if (pendingIds.length === 0) return;
    if (selectedCorrelationIds.length === pendingIds.length) {
      setSelectedCorrelationIds([]);
    } else {
      setSelectedCorrelationIds(pendingIds);
    }
  };

  // Open Correlation 360 Follow-up Modal (supports single item or array of items)
  const handleOpenCorrelationModal = (itemsOrItem) => {
    const items = Array.isArray(itemsOrItem) ? itemsOrItem : [itemsOrItem];
    setCorrelationModalItems(items);
    setCorrelationRecipient('Komite Mutu (KMKP)');
    setCorrelationChannel('system');
    setCorrelationNote('');
  };

  // Generate Print / PDF Window for Single or Bulk Correlation Report
  const openPrintableCorrelationReport = (items, recipient, note, mode = 'print') => {
    const win = window.open('', '_blank', 'width=860,height=920');
    if (!win) {
      showToast('⚠️ Pop-up diblokir oleh browser. Izinkan pop-up untuk mencetak atau menyimpan PDF.');
      return;
    }
    const todayStr = new Date().toLocaleDateString('id-ID', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
    });
    const isBulk = items.length > 1;
    const reportTitle = isBulk
      ? `Laporan Terpadu Analisis Korelasi & Sentimen (${items.length} Tema)`
      : `Laporan Korelasi 360 - ${items[0].title}`;

    const itemsHtml = items.map((item, idx) => `
      <div class="topic-block">
        <div class="topic-head">
          <div>
            <h2>${isBulk ? `${idx + 1}. ` : ''}${item.title}</h2>
            <div class="meta"><strong>Unit Terkait:</strong> ${item.unit}</div>
          </div>
          <div class="badge">${item.strength}</div>
        </div>
        <div class="grid">
          <div class="voc">
            <h4 style="color:#991b1b;">Sisi Pasien &amp; Publik — ${item.vocTitle}</h4>
            <p style="font-size:12px; margin:0 0 6px;">"${item.vocBody}"</p>
            <div style="font-size:11px; color:#b91c1c;"><strong>Sumber:</strong> ${item.vocSource}</div>
          </div>
          <div class="voe">
            <h4 style="color:#166534;">Sisi Internal Staf &amp; Tim Medis — ${item.voeTitle}</h4>
            <p style="font-size:12px; margin:0 0 6px;">"${item.voeBody}"</p>
            <div style="font-size:11px; color:#15803d;"><strong>Status:</strong> ${item.voeStatus}</div>
          </div>
        </div>
        <div class="rec">
          <h4 style="color:#1D4ED8;">Rekomendasi Solusi Terpadu</h4>
          <p style="font-size:12px; margin:0;">${item.recommendation}</p>
        </div>
      </div>
    `).join('');

    win.document.write(`
      <!DOCTYPE html>
      <html lang="id">
      <head>
        <meta charset="utf-8" />
        <title>${reportTitle}</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0f172a; padding: 30px; line-height: 1.5; }
          .header { border-bottom: 2px solid #1D4ED8; padding-bottom: 12px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: flex-end; }
          .brand { font-size: 18px; font-weight: 800; color: #1D4ED8; }
          .sub { font-size: 12px; color: #475569; }
          .doc-meta { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 14px; font-size: 12px; margin-bottom: 16px; display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
          .sentiment-box { background: #eef2ff; border: 1px solid #c7d2fe; border-radius: 8px; padding: 12px 14px; margin-bottom: 18px; font-size: 12px; }
          .topic-block { border: 1px solid #cbd5e1; border-radius: 10px; padding: 16px; margin-bottom: 16px; page-break-inside: avoid; }
          .topic-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; margin-bottom: 10px; border-bottom: 1px solid #e2e8f0; padding-bottom: 8px; }
          .badge { display: inline-block; padding: 4px 10px; border-radius: 6px; font-size: 11px; font-weight: 700; background: #DBEAFE; color: #1D4ED8; white-space: nowrap; }
          .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 10px; }
          .voc { background: #fef2f2; border: 1px solid #fecaca; border-radius: 8px; padding: 10px 12px; }
          .voe { background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; padding: 10px 12px; }
          .rec { background: #f8fafc; border-left: 4px solid #1D4ED8; padding: 10px 12px; border-radius: 6px; }
          .card-box { border: 1px solid #cbd5e1; border-radius: 10px; padding: 12px 14px; margin-bottom: 14px; }
          h2 { font-size: 14.5px; margin: 0 0 2px; color: #1e1b4b; }
          h4 { font-size: 11.5px; margin: 0 0 5px; text-transform: uppercase; letter-spacing: .04em; }
          .meta { font-size: 11.5px; color: #475569; }
          .footer { margin-top: 24px; display: flex; justify-content: space-between; font-size: 11px; color: #64748b; border-top: 1px dashed #cbd5e1; padding-top: 10px; }
          @media print { body { padding: 14px; } }
        </style>
      </head>
      <body>
        <div class="header">
          <div>
            <div class="brand">POLICARE · ANALISIS KORELASI &amp; SENTIMEN 360°</div>
            <div class="sub">RSUD Daya Kota Makassar — Laporan Tindak Lanjut Akar Masalah</div>
          </div>
          <div class="badge">${isBulk ? `LAPORAN LENGKAP (${items.length} TEMA)` : items[0].strength}</div>
        </div>
        <div class="doc-meta">
          <div><strong>Ditujukan Kepada:</strong> ${recipient}</div>
          <div><strong>Tanggal:</strong> ${todayStr}</div>
          <div><strong>Cakupan:</strong> ${items.length} Topik Korelasi</div>
        </div>
        ${isBulk ? `
          <div class="sentiment-box">
            <strong>Ringkasan Sentimen Layanan:</strong> Indeks SKM Pasien &amp; Publik: <strong>86.4%</strong> (78% Positif, 14% Netral, 8% Kritis) &nbsp;|&nbsp; Indeks Suara Internal Staf &amp; Tim Medis: <strong>84% Terkendali</strong> (74% Kondusif, 16% Sedang, 10% Urgen).
          </div>
        ` : ''}
        ${itemsHtml}
        ${note ? `<div class="card-box"><h4>Catatan Disposisi Tambahan</h4><p style="font-size:12px; margin:0;">${note}</p></div>` : ''}
        <div class="footer">
          <div>Dokumen ini dihasilkan otomatis oleh Policare Intelligence Layer</div>
          <div>${mode === 'pdf' ? 'Simpan sebagai PDF untuk dikirim via WhatsApp' : 'Arsip Cetak Resmi'}</div>
        </div>
        <script>
          window.onload = function() { setTimeout(function() { window.print(); }, 250); };
        </script>
      </body>
      </html>
    `);
    win.document.close();
  };

  // Dispatch Correlation Report (Single or Bulk)
  const handleDispatchCorrelation = (e) => {
    e.preventDefault();
    if (!correlationModalItems || correlationModalItems.length === 0) return;

    const items = correlationModalItems;
    const isBulk = items.length > 1;
    const channelLabel =
      correlationChannel === 'system'
        ? 'Sistem Internal Policare'
        : correlationChannel === 'whatsapp_pdf'
          ? 'PDF via WhatsApp'
          : 'Cetak / Print';

    if (correlationChannel === 'whatsapp_pdf') {
      openPrintableCorrelationReport(items, correlationRecipient, correlationNote, 'pdf');
      const topicsSummary = items
        .map((item, idx) =>
          `${idx + 1}. *${item.title}* (${item.unit} · ${item.strength})\n` +
          `   • Pasien & Publik: ${item.vocBody}\n` +
          `   • Internal Staf & Tim Medis: ${item.voeBody}\n` +
          `   • Solusi: ${item.recommendation}`
        )
        .join('\n\n');

      const waText = encodeURIComponent(
        `*LAPORAN TINDAK LANJUT AKAR MASALAH (POLICARE 360°)*\n` +
        `Kepada Yth: *${correlationRecipient}*\n` +
        `Cakupan: *${isBulk ? `Laporan Lengkap (${items.length} Tema)` : items[0].title}*\n\n` +
        `${topicsSummary}` +
        (correlationNote ? `\n\n📝 *Catatan:* ${correlationNote}` : '') +
        `\n\n_(Lampiran dokumen PDF lengkap terlampir)_`
      );
      window.open(`https://wa.me/?text=${waText}`, '_blank');
    } else if (correlationChannel === 'print') {
      openPrintableCorrelationReport(items, correlationRecipient, correlationNote, 'print');
    }

    setDispatchedCorrelations(prev => {
      const next = { ...prev };
      items.forEach(item => {
        next[item.id] = {
          recipient: correlationRecipient,
          channel: channelLabel,
          note: correlationNote,
          time: 'Baru saja'
        };
      });
      return next;
    });

    setCorrelationModalItems(null);
    setSelectedCorrelationIds([]);
    showToast(
      isBulk
        ? `✅ ${items.length} tema korelasi berhasil diteruskan sekaligus ke ${correlationRecipient} (${channelLabel}).`
        : `✅ Laporan korelasi "${items[0].title}" diteruskan ke ${correlationRecipient} (${channelLabel}).`
    );
    onLogActivity?.({
      type: 'correlation',
      module: 'Analisis Korelasi & Sentimen',
      sourceTab: 'radar',
      title: isBulk
        ? `Disposisi Bulk ${items.length} Tema Korelasi ke ${correlationRecipient}`
        : `Disposisi Akar Masalah: ${items[0].title}`,
      description:
        (isBulk
          ? `Tema diteruskan: ${items.map(i => i.title).join(', ')}.`
          : `${items[0].unit} — ${items[0].recommendation}`) +
        (correlationNote ? ` Catatan: "${correlationNote}"` : ''),
      actor: currentUserName,
      target: correlationRecipient,
      channel: channelLabel
    });
  };

  // Filtered Patient Feedbacks
  const filteredPatients = patientFeedbacks.filter(feed => {
    if (patientChannelFilter === 'Telepon CS' && !feed.channel.includes('Telepon')) return false;
    if (patientChannelFilter === 'Tatap Muka' && !feed.channel.includes('Tatap Muka') && !feed.channel.includes('Front Desk')) return false;
    if (patientChannelFilter === 'Kotak Saran' && !feed.channel.includes('Kotak Saran')) return false;
    if (patientChannelFilter === 'WhatsApp' && !feed.channel.includes('WA') && !feed.channel.includes('WhatsApp')) return false;
    if (patientChannelFilter === 'Aplikasi' && !feed.channel.includes('Aplikasi') && !feed.channel.includes('Policare App')) return false;
    if (patientChannelFilter === 'Google' && !feed.channel.includes('Google')) return false;

    if (patientSentimentFilter !== 'Semua' && feed.sentiment !== patientSentimentFilter) return false;
    return true;
  });

  // Filtered Staff Feedbacks
  const filteredStaff = staffFeedbacks.filter(item => {
    if (staffRoleFilter !== 'Semua' && !item.role.includes(staffRoleFilter)) return false;
    if (staffCategoryFilter !== 'Semua' && item.category !== staffCategoryFilter) return false;
    if (staffShiftFilter !== 'Semua' && !item.shift?.includes(staffShiftFilter)) return false;
    return true;
  });

  const selectedPatient = patientFeedbacks.find(f => f.id === selectedPatientFeedId) || patientFeedbacks[0];
  const selectedStaff = staffFeedbacks.find(s => s.id === selectedStaffFeedId) || staffFeedbacks[0];

  const totalPatientCritical = patientFeedbacks.filter(p => p.sentiment === 'Kritis' && p.status === 'Open').length;
  const totalStaffUrgent = staffFeedbacks.filter(s => s.urgency === 'Tinggi').length;

  if (!active) return null;

  return (
    <div className="screen on" id="s-radar">
      {/* Toast Notification */}
      {toastMessage && (
        <div style={{
          position: 'fixed',
          top: '20px',
          right: '24px',
          zIndex: 9999,
          background: 'var(--t1)',
          color: '#ffffff',
          padding: '12px 20px',
          borderRadius: 'var(--r12)',
          boxShadow: 'var(--sh2)',
          fontSize: '13px',
          fontWeight: 600,
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          animation: 'fadeup-demo .2s ease'
        }}>
          <span>{toastMessage}</span>
          <button style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', opacity: 0.8 }} onClick={() => setToastMessage(null)}>✕</button>
        </div>
      )}

      {/* KPI STRIP SUMMARY (CLEAN DUAL METRIC METADATA) */}
      <div className="kstrip k4">
        <div className="kcard kr">
          <div className="kcard-ic"><span className="ic">emergency</span></div>
          <div className="kcard-lbl">Keluhan Kritis Pasien &amp; Publik</div>
          <div className="kcard-v">{totalPatientCritical}</div>
          <div className="kcard-d dn">Kanal Pasien Eksternal</div>
        </div>
        <div className="kcard ka">
          <div className="kcard-ic"><span className="ic">clinical_notes</span></div>
          <div className="kcard-lbl">Masukan Urgen Internal Staf &amp; Tim Medis</div>
          <div className="kcard-v">{totalStaffUrgent}</div>
          <div className="kcard-d fl">Aspirasi Lapangan Internal</div>
        </div>
        <div className="kcard kl">
          <div className="kcard-ic"><span className="ic">hub</span></div>
          <div className="kcard-lbl">Korelasi Layanan 360°</div>
          <div className="kcard-v">4 <small>Titik</small></div>
          <div className="kcard-d up">Keluhan ↔ Akar Masalah Staf</div>
        </div>
        <div className="kcard kg">
          <div className="kcard-ic"><span className="ic">sentiment_satisfied</span></div>
          <div className="kcard-lbl">Indeks SKM Resmi Pasien</div>
          <div className="kcard-v">86.4<small>/100</small></div>
          <div className="kcard-d up"><span className="ic s">verified</span>Kemenpan-RB Murni Pasien</div>
        </div>
      </div>

      {/* READ-ONLY BANNER IF VIEWER */}
      {isReadOnly && (
        <div style={{
          background: '#ecfdf5',
          border: '1.5px solid #a7f3d0',
          color: '#065f46',
          padding: '10px 16px',
          borderRadius: 'var(--r12)',
          fontSize: '12.5px',
          marginBottom: '14px',
          display: 'flex',
          alignItems: 'center',
          gap: '10px'
        }}>
          <span className="ic s" style={{ color: '#059669', fontSize: '18px' }}>visibility</span>
          <div>
            <strong>Mode Pantau (Read-Only) Aktif:</strong> Anda memiliki izin untuk meninjau data suara pasien dan aspirasi internal staf. Tombol input manual dan balasan keluhan dinonaktifkan untuk role ini.
          </div>
        </div>
      )}

      {/* MAIN TOP-LEVEL NAVIGATION SUB-TABS (CLEAR TAXONOMY) */}
      <div style={{
        background: 'var(--srf)',
        padding: '8px 12px',
        borderRadius: 'var(--r12)',
        border: '1px solid var(--line)',
        marginBottom: '16px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '10px'
      }}>
        {/* SUB-TABS SELECTOR */}
        <div className="tabs" style={{ margin: 0 }}>
          <button
            className={`tab ${activeSubTab === 'patient' ? 'on' : ''}`}
            onClick={() => setActiveSubTab('patient')}
            style={{ fontWeight: 700, fontSize: '13px', padding: '6px 14px' }}>
            <span className="ic s">people</span> 1. Pasien &amp; Publik
            <span style={{
              background: 'var(--blue)',
              color: '#fff',
              padding: '1px 7px',
              borderRadius: 'var(--rf)',
              fontSize: '11px',
              fontWeight: 700,
              marginLeft: '4px'
            }}>
              {patientFeedbacks.length}
            </span>
          </button>

          <button
            className={`tab ${activeSubTab === 'staff' ? 'on' : ''}`}
            onClick={() => setActiveSubTab('staff')}
            style={{ fontWeight: 700, fontSize: '13px', padding: '6px 14px' }}>
            <span className="ic s">badge</span> 2. Internal Staf &amp; Tim Medis
            <span style={{
              background: 'var(--green)',
              color: '#fff',
              padding: '1px 7px',
              borderRadius: 'var(--rf)',
              fontSize: '11px',
              fontWeight: 700,
              marginLeft: '4px'
            }}>
              {staffFeedbacks.length}
            </span>
          </button>

          <button
            className={`tab ${activeSubTab === 'matrix' ? 'on' : ''}`}
            onClick={() => setActiveSubTab('matrix')}
            style={{ fontWeight: 700, fontSize: '13px', padding: '6px 14px', background: activeSubTab === 'matrix' ? '#1D4ED8' : undefined, color: activeSubTab === 'matrix' ? '#fff' : undefined }}>
            <span className="ic s">hub</span> 3. Analisis Korelasi &amp; Sentimen
          </button>
        </div>

        {/* HEADER ACTION BUTTONS (HIDDEN / DISABLED IF READ-ONLY) */}
        {!isReadOnly ? (
          <div style={{ display: 'flex', gap: '8px' }}>
            {activeSubTab === 'patient' && (
              <>
                <button
                  className="btn ghost sm"
                  onClick={() => setIsSpreadsheetModalOpen(true)}
                  title="Sinkronkan Google Sheets atau impor CSV">
                  <span className="ic s" style={{ color: '#10b981' }}>table_view</span> Impor Spreadsheet
                </button>
                <button
                  className="btn pri sm"
                  onClick={() => setIsManualPatientModalOpen(true)}
                  title="Catat feedback dari telepon, tatap muka, atau kotak saran">
                  <span className="ic s">add_call</span> + Catat Suara Pasien
                </button>
              </>
            )}

            {activeSubTab === 'staff' && (
              <button
                className="btn pri sm"
                onClick={() => setIsStaffInputModalOpen(true)}
                style={{ background: 'var(--green)' }}>
                <span className="ic s">post_add</span> + Tulis Masukan Internal Nakes
              </button>
            )}
          </div>
        ) : (
          <div style={{ fontSize: '11px', color: 'var(--t3)', fontWeight: 600, padding: '4px 8px', background: 'var(--srf2)', borderRadius: '6px' }}>
            🔒 Mode Pantau (Read-Only)
          </div>
        )}
      </div>

      {/* ══════════════════════════════════════════════════════════════════════════ */}
      {/* ── TAB 1: SUARA PASIEN (PATIENT FEEDBACK / VOC) ── */}
      {/* ══════════════════════════════════════════════════════════════════════════ */}
      {activeSubTab === 'patient' && (
        <div className="g21">
          {/* LEFT: PATIENT FEEDBACK LIST */}
          <div className="card">
            <div className="card-hd">
              <div className="card-hd-l">
                <div className="card-title">Kanal Suara Pasien (Voice of Customer)</div>
                <div className="card-sub">Ulasan murni dari pasien via WhatsApp, Telepon CS, Tatap Muka, Kotak Saran, App &amp; Google Reviews.</div>
              </div>
              <div className="card-hd-r">
                <span className="bdg g"><span className="pdot"></span>Live Sync Pasien</span>
              </div>
            </div>

            {/* CHANNEL FILTERS */}
            <div className="tabs" style={{ flexWrap: 'wrap', gap: '4px', marginBottom: '10px' }}>
              {['Semua', 'Telepon CS', 'Tatap Muka', 'Kotak Saran', 'WhatsApp', 'Aplikasi', 'Google'].map(ch => (
                <button
                  key={ch}
                  className={`tab ${patientChannelFilter === ch ? 'on' : ''}`}
                  onClick={() => setPatientChannelFilter(ch)}
                  style={{ fontSize: '11.5px', padding: '4px 10px' }}>
                  {ch === 'Telepon CS' && <span className="ic s" style={{ fontSize: '13px' }}>call</span>}
                  {ch === 'Tatap Muka' && <span className="ic s" style={{ fontSize: '13px' }}>person</span>}
                  {ch === 'Kotak Saran' && <span className="ic s" style={{ fontSize: '13px' }}>mail</span>}
                  {ch}
                </button>
              ))}
            </div>

            {/* FEED ITEMS LIST */}
            <div className="feedbox" id="feedbox-list" style={{ maxHeight: '580px', overflowY: 'auto' }}>
              {filteredPatients.length === 0 ? (
                <div style={{ padding: '30px', textAlign: 'center', color: 'var(--t3)' }}>
                  Tidak ada feedback pasien untuk filter ini.
                </div>
              ) : (
                filteredPatients.map(feed => {
                  const isSelected = feed.id === selectedPatient?.id;
                  const sentimentClass = feed.sentiment === 'Kritis' ? 'r' : feed.sentiment === 'Medium' ? 'a' : 'g';

                  return (
                    <div
                      key={feed.id}
                      onClick={() => {
                        setSelectedPatientFeedId(feed.id);
                        if (onSelectFeedback) onSelectFeedback(feed.id);
                      }}
                      className={`feed ${isSelected ? 'selected-feed' : ''}`}
                      style={{
                        cursor: 'pointer',
                        borderLeft: `4px solid ${feed.sentiment === 'Kritis' ? 'var(--red)' : feed.sentiment === 'Medium' ? 'var(--amber)' : 'var(--green)'}`,
                        borderColor: isSelected ? 'var(--blue)' : undefined,
                        background: isSelected ? 'var(--blue-s)' : undefined,
                        padding: '12px'
                      }}>
                      
                      <div className="f-hd" style={{ flexWrap: 'wrap', gap: '6px' }}>
                        <span className={`bdg ${sentimentClass}`}>
                          {feed.sentiment === 'Kritis' && <span className="pdot"></span>}
                          {feed.sentiment}
                        </span>

                        <span className="bdg b" style={{ fontSize: '11px', fontWeight: 600 }}>
                          {feed.channel}
                        </span>

                        <span className="f-name" style={{ fontWeight: 700 }}>
                          {isPiiMasked ? PiiMasker.maskName(feed.name) : feed.name}
                        </span>
                        {isPiiMasked && (
                          <span className="bdg g" style={{ fontSize: '9px', padding: '1px 5px' }}>PDP</span>
                        )}
                        <span className="f-src" style={{ marginLeft: 'auto', fontSize: '11px' }}>{feed.time}</span>
                      </div>

                      <div style={{ marginTop: '4px', fontSize: '11.5px', color: 'var(--t3)' }}>
                        {feed.meta} · {feed.department || feed.category}
                      </div>

                      <div className="f-body" style={{ marginTop: '6px', fontSize: '12.5px', color: 'var(--t1)' }}>
                        "{feed.body}"
                      </div>

                      {feed.recorder && (
                        <div style={{ marginTop: '6px', fontSize: '10.5px', color: 'var(--t3)', fontStyle: 'italic' }}>
                          ℹ️ {feed.recorder}
                        </div>
                      )}

                      <div className="f-act" style={{ marginTop: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span className="bdg n" style={{ fontSize: '10.5px' }}>Status: {feed.status || 'Open'}</span>
                        <span style={{ fontSize: '11.5px', color: 'var(--amber)', fontWeight: 700 }}>
                          {'★'.repeat(feed.stars || 4)}{'☆'.repeat(5 - (feed.stars || 4))}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* RIGHT: PATIENT FEEDBACK DETAIL & RESOLUTION */}
          <div className="col">
            {selectedPatient ? (
              <div className="card" style={{ border: '2px solid var(--blue-m)' }}>
                <div className="card-hd">
                  <div className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span className="ic s" style={{ color: 'var(--blue)' }}>contact_page</span> Detail Suara Pasien
                  </div>
                  <span className={`bdg ${selectedPatient.sentiment === 'Kritis' ? 'r' : 'g'}`}>
                    {selectedPatient.sentiment}
                  </span>
                </div>

                <div style={{ marginBottom: '14px' }}>
                  <h4 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--t1)', marginBottom: '2px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span>{isPiiMasked ? PiiMasker.maskName(selectedPatient.name) : selectedPatient.name}</span>
                    {isPiiMasked && <span className="bdg g" style={{ fontSize: '10px' }}>🛡️ UU PDP Protected</span>}
                  </h4>
                  <div style={{ fontSize: '12px', color: 'var(--t2)', marginBottom: '6px' }}>
                    {selectedPatient.meta} · Kontak: <strong>{isPiiMasked ? PiiMasker.maskPhone(selectedPatient.phone || '0812-4455-8899') : (selectedPatient.phone || '0812-4455-8899')}</strong>
                  </div>
                  <div style={{ fontSize: '11.5px', color: 'var(--t3)', marginBottom: '10px' }}>
                    Kanal: <strong>{selectedPatient.channel}</strong> · Departemen: <strong>{selectedPatient.department}</strong>
                  </div>

                  <div style={{ fontSize: '13px', color: 'var(--t1)', lineHeight: '1.5', background: 'var(--srf2)', padding: '12px', borderRadius: 'var(--r8)', border: '1px solid var(--line)' }}>
                    "{selectedPatient.body}"
                  </div>
                </div>

                {/* AI RESPONSE DRAFT */}
                <div style={{ background: 'var(--blue-s)', border: '1px solid var(--blue-m)', borderRadius: 'var(--r8)', padding: '12px', marginBottom: '14px' }}>
                  <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--blue)', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span className="ic s">auto_awesome</span> Draf Rekomendasi Balasan Humas (Policare AI)
                  </div>
                  <textarea
                    id="patient-reply-input"
                    defaultValue={selectedPatient.aiReplyDraft}
                    rows="3"
                    disabled={isReadOnly}
                    style={{ width: '100%', padding: '8px', borderRadius: 'var(--r6)', border: '1px solid var(--blue-m)', fontSize: '12px', background: isReadOnly ? 'var(--srf2)' : '#fff', cursor: isReadOnly ? 'not-allowed' : 'text' }}
                  />
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px' }}>
                    {isReadOnly ? (
                      <span style={{ fontSize: '11px', color: '#059669', fontWeight: 600 }}>👁️ Mode Pantau: Pengiriman respon dinonaktifkan</span>
                    ) : <span />}
                    <button
                      className="btn pri sm"
                      disabled={isReadOnly}
                      onClick={() => {
                        if (isReadOnly) return;
                        const val = document.getElementById('patient-reply-input')?.value;
                        if (onSubmitQuickReply) onSubmitQuickReply(selectedPatient.id, val || 'Tanggapan terkirim.');
                        setPatientFeedbacks(prev => prev.map(p => p.id === selectedPatient.id ? { ...p, status: 'Selesai', replies: [val || 'Respon terkirim'] } : p));
                        showToast(`📲 Tanggapan berhasil dikirimkan ke ${selectedPatient.name}!`);
                      }}
                      style={{ opacity: isReadOnly ? 0.6 : 1, cursor: isReadOnly ? 'not-allowed' : 'pointer' }}>
                      <span className="ic s">send</span> Kirim Respon ke Pasien
                    </button>
                  </div>
                </div>

                {/* ESKALASI KE CRISIS / UNIT */}
                <div style={{ borderTop: '1px solid var(--line)', paddingTop: '10px' }}>
                  <div style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--t3)', marginBottom: '4px' }}>
                    ESKALASI TINDAK LANJUT
                  </div>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <select
                      id="patient-escalate-select"
                      disabled={isReadOnly}
                      style={{ flex: 1, padding: '6px', border: '1px solid var(--line2)', borderRadius: '6px', fontSize: '12px', background: 'var(--srf)', opacity: isReadOnly ? 0.7 : 1 }}>
                      <option value="Poli Obgyn">Poli Kebidanan (Obgyn)</option>
                      <option value="Instalasi Farmasi">Instalasi Farmasi RS</option>
                      <option value="Admisi & Pendaftaran">Admisi &amp; Pendaftaran</option>
                      <option value="Manajemen Pelayanan Medis">Manajemen Pelayanan Medis</option>
                      <option value="Rawat Inap">Rawat Inap &amp; Keperawatan</option>
                      <option value="Crisis Management">🚨 Alihkan ke Crisis Center</option>
                    </select>
                    <button
                      className="btn danger sm"
                      disabled={isReadOnly}
                      onClick={() => {
                        if (isReadOnly) return;
                        const dept = document.getElementById('patient-escalate-select')?.value || 'Departemen';
                        if (onSubmitEscalation) onSubmitEscalation(selectedPatient.id, dept);
                        if (dept === 'Crisis Management' || selectedPatient.sentiment === 'Kritis') {
                          if (onTriggerCrisis) {
                            onTriggerCrisis({
                              id: `cr-radar-${selectedPatient.id}-${Date.now()}`,
                              title: `Eskalasi Keluhan: ${selectedPatient.name} (${selectedPatient.category})`,
                              sourceType: 'RADAR',
                              sourceName: `📡 Radar Layanan Pasien (${selectedPatient.channel})`,
                              reporter: `${selectedPatient.name} (${selectedPatient.meta})`,
                              department: selectedPatient.department || selectedPatient.category,
                              severity: 'Kritis',
                              timeReceived: 'Baru saja',
                              status: 'Open',
                              body: selectedPatient.body,
                              riskImpact: 'Keluhan dieskalasikan ke Crisis Center',
                              aiRecommendation: {
                                riskAnalysis: 'Memerlukan koordinasi Humas dan DPJP.',
                                actionPlan: `1. Hubungi pasien di nomor ${selectedPatient.phone || 'SIMRS'}.\n2. Verifikasi tindak lanjut bagian ${selectedPatient.department}.\n3. Siapkan draf klarifikasi.`,
                                pressRelease: selectedPatient.aiReplyDraft,
                                compensation: 'Voucher Layanan RS'
                              }
                            });
                          }
                        }
                        setPatientFeedbacks(prev => prev.map(p => p.id === selectedPatient.id ? { ...p, status: 'Eskalasi' } : p));
                        showToast(`🚨 Keluhan diteruskan ke ${dept}!`);
                      }}
                      style={{ opacity: isReadOnly ? 0.6 : 1, cursor: isReadOnly ? 'not-allowed' : 'pointer' }}>
                      Eskalasi
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="card" style={{ padding: '30px', textAlign: 'center', color: 'var(--t3)' }}>
                Pilih feedback untuk detail &amp; aksi.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════════ */}
      {/* ── TAB 2: SUARA TIM MEDIS & STAF INTERNAL (VOICE OF EMPLOYEE / VOE) ── */}
      {/* ══════════════════════════════════════════════════════════════════════════ */}
      {activeSubTab === 'staff' && (
        <div className="g21">
          {/* LEFT: STAFF VOICE FEED */}
          <div className="card">
            <div className="card-hd">
              <div className="card-hd-l">
                <div className="card-title">Kanal Internal Staf &amp; Tim Medis</div>
                <div className="card-sub">Aspirasi klinis, kendala alkes/obat, bug SIMRS, beban shift &amp; usulan inovasi nakes.</div>
              </div>
              <div className="card-hd-r">
                <button className="btn pri sm" onClick={() => setIsStaffInputModalOpen(true)} style={{ background: 'var(--green)' }}>
                  <span className="ic s">post_add</span> Tulis Masukan Nakes
                </button>
              </div>
            </div>

            {/* STAFF FILTERS */}
            <div className="tabs" style={{ flexWrap: 'wrap', gap: '4px', marginBottom: '10px' }}>
              {['Semua', 'Dokter', 'Bidan', 'Perawat', 'Apoteker', 'Admisi'].map(r => (
                <button
                  key={r}
                  className={`tab ${staffRoleFilter === r ? 'on' : ''}`}
                  onClick={() => setStaffRoleFilter(r)}
                  style={{ fontSize: '11.5px', padding: '4px 10px' }}>
                  {r}
                </button>
              ))}
            </div>

            {/* STAFF ITEMS LIST */}
            <div className="feedbox" style={{ maxHeight: '580px', overflowY: 'auto' }}>
              {filteredStaff.length === 0 ? (
                <div style={{ padding: '30px', textAlign: 'center', color: 'var(--t3)' }}>
                  Tidak ada aspirasi staf pada kategori ini.
                </div>
              ) : (
                filteredStaff.map(staff => {
                  const isSelected = staff.id === selectedStaff?.id;
                  const urgencyClass = staff.urgency === 'Tinggi' ? 'r' : staff.urgency === 'Sedang' ? 'a' : 'g';

                  return (
                    <div
                      key={staff.id}
                      onClick={() => setSelectedStaffFeedId(staff.id)}
                      className={`feed ${isSelected ? 'selected-feed' : ''}`}
                      style={{
                        cursor: 'pointer',
                        borderLeft: `4px solid ${staff.urgency === 'Tinggi' ? 'var(--red)' : staff.urgency === 'Sedang' ? 'var(--amber)' : 'var(--green)'}`,
                        borderColor: isSelected ? 'var(--green)' : undefined,
                        background: isSelected ? 'var(--green-s)' : undefined,
                        padding: '12px'
                      }}>
                      
                      <div className="f-hd" style={{ flexWrap: 'wrap', gap: '6px' }}>
                        <span className={`bdg ${urgencyClass}`}>
                          {staff.urgency === 'Tinggi' && <span className="pdot"></span>}
                          {staff.urgency}
                        </span>

                        <span className="bdg g" style={{ fontWeight: 600 }}>
                          {staff.role} · {staff.unit}
                        </span>

                        <span className="f-name" style={{ fontWeight: 700 }}>{staff.name}</span>
                        <span className="f-src" style={{ marginLeft: 'auto', fontSize: '11px' }}>{staff.time}</span>
                      </div>

                      <div style={{ marginTop: '6px', fontSize: '13px', fontWeight: 700, color: 'var(--t1)' }}>
                        {staff.title}
                      </div>

                      <div className="f-body" style={{ marginTop: '4px', fontSize: '12px', color: 'var(--t2)' }}>
                        "{staff.body}"
                      </div>

                      {/* MANAGEMENT RESPONSE PREVIEW */}
                      {staff.managementResponse && (
                        <div style={{ marginTop: '8px', background: 'var(--srf2)', border: '1px solid var(--line)', padding: '6px 10px', borderRadius: 'var(--r6)', fontSize: '11px', color: 'var(--t2)' }}>
                          <span style={{ fontWeight: 700, color: 'var(--green)' }}>✓ Tindak Lanjut:</span> {staff.managementResponse}
                        </div>
                      )}

                      <div className="f-act" style={{ marginTop: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span className="bdg n" style={{ fontSize: '10.5px' }}>{staff.category} · {staff.shift || 'Shift Terjadwal'}</span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* RIGHT: STAFF VOICE DETAIL & RESOLUTION */}
          <div className="col">
            {selectedStaff ? (
              <div className="card" style={{ border: '2px solid var(--green-m)' }}>
                <div className="card-hd">
                  <div className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span className="ic s" style={{ color: 'var(--green)' }}>medical_services</span> Detail Masukan Nakes
                  </div>
                  <span className={`bdg ${selectedStaff.urgency === 'Tinggi' ? 'r' : 'g'}`}>
                    {selectedStaff.urgency}
                  </span>
                </div>

                <div style={{ marginBottom: '14px' }}>
                  <h4 style={{ fontSize: '14px', fontWeight: 700, color: 'var(--t1)', marginBottom: '4px' }}>
                    {selectedStaff.title}
                  </h4>
                  <div style={{ fontSize: '11.5px', color: 'var(--t3)', marginBottom: '8px' }}>
                    Oleh: <strong>{selectedStaff.name}</strong> ({selectedStaff.role}) · Unit: <strong>{selectedStaff.unit}</strong> ({selectedStaff.shift})
                  </div>

                  <div style={{ fontSize: '12.5px', color: 'var(--t2)', lineHeight: '1.5', background: 'var(--srf2)', padding: '10px 12px', borderRadius: 'var(--r8)', border: '1px solid var(--line)' }}>
                    "{selectedStaff.body}"
                  </div>
                </div>

                {/* DISPOSISI MANAJEMEN */}
                <div style={{ background: 'var(--green-s)', border: '1px solid var(--green-m)', borderRadius: 'var(--r8)', padding: '12px' }}>
                  <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--green)', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span className="ic s">task_alt</span> Status Tindak Lanjut Manajemen &amp; Komite
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--t1)', lineHeight: '1.4' }}>
                    {selectedStaff.managementResponse || 'Dalam proses koordinasi komite terkait.'}
                  </div>
                </div>
              </div>
            ) : (
              <div className="card" style={{ padding: '30px', textAlign: 'center', color: 'var(--t3)' }}>
                Pilih aspirasi untuk detail &amp; tindak lanjut.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════════ */}
      {/* ── TAB 3: ANALISIS KORELASI & SENTIMEN (UNIFIED DUAL-LENS HUB) ── */}
      {/* ══════════════════════════════════════════════════════════════════════════ */}
      {activeSubTab === 'matrix' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* BANNER EXPLANATION */}
          <div className="card" style={{ background: 'linear-gradient(135deg, #1e1b4b 0%, #0f172a 100%)', color: '#fff', padding: '18px 22px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '14px', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, minWidth: '280px' }}>
                <span className="ic" style={{ color: '#a855f7', fontSize: '30px' }}>hub</span>
                <div>
                  <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: '#fff' }}>
                    Analisis Korelasi &amp; Sentimen 360°
                  </h3>
                  <div style={{ fontSize: '12px', color: '#cbd5e1', marginTop: '3px', lineHeight: '1.5' }}>
                    Memadukan <strong>proporsi sentimen pasien &amp; staf</strong> dengan <strong>peta korelasi akar masalah (Pasien &amp; Publik ↔ Internal Staf &amp; Tim Medis)</strong> secara terukur tanpa mencampuradukkan indeks kepuasan resmi rumah sakit.
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.18)', padding: '5px 10px', borderRadius: '999px', fontSize: '11px', fontWeight: 600 }}>
                  📊 SKM Pasien: 86.4%
                </span>
                <span style={{ background: 'rgba(168,85,247,0.22)', border: '1px solid rgba(192,132,252,0.4)', padding: '5px 10px', borderRadius: '999px', fontSize: '11px', fontWeight: 600 }}>
                  🔗 2 Korelasi Aktif
                </span>
              </div>
            </div>
          </div>

          {/* SECTION 1: SENTIMENT OVERVIEW & TRENDING TOPICS */}
          <div className="g21">
            <div className="card">
              <div className="card-hd">
                <div className="card-hd-l">
                  <div className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span className="ic s" style={{ color: '#1D4ED8' }}>insights</span> Ringkasan Sentimen Layanan
                  </div>
                  <div className="card-sub">Perbandingan proporsi sentimen pasien (eksternal) &amp; staf medis (internal) secara independen</div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '14px' }}>
                {/* PASIEN */}
                <div style={{ background: 'var(--srf2)', border: '1px solid var(--line)', borderRadius: 'var(--r12)', padding: '14px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--blue)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span className="ic s">people</span> Pasien &amp; Publik
                    </div>
                    <span className="bdg b" style={{ fontSize: '11px', fontWeight: 700 }}>SKM 86.4%</span>
                  </div>
                  <div className="sbar" style={{ marginBottom: '8px' }}>
                    <div className="sg" style={{ width: '78%' }} title="Positif 78%"></div>
                    <div className="sn" style={{ width: '14%' }} title="Netral 14%"></div>
                    <div className="sr" style={{ width: '8%' }} title="Kritis 8%"></div>
                  </div>
                  <div style={{ display: 'flex', gap: '10px', fontSize: '10.5px', color: 'var(--t3)', marginBottom: '8px' }}>
                    <span>🟢 Positif 78%</span>
                    <span>🟡 Netral 14%</span>
                    <span>🔴 Kritis 8%</span>
                  </div>
                  <div style={{ fontSize: '11.5px', color: 'var(--t2)', lineHeight: '1.6' }}>
                    • <strong>Apresiasi Tertinggi:</strong> Keramahan Bidan VK (94%)<br />
                    • <strong>Keluhan Utama:</strong> Antrean Depo Farmasi (18%)
                  </div>
                </div>

                {/* NAKES */}
                <div style={{ background: 'var(--srf2)', border: '1px solid var(--line)', borderRadius: 'var(--r12)', padding: '14px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--green)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span className="ic s">medical_services</span> Internal Staf &amp; Tim Medis
                    </div>
                    <span className="bdg g" style={{ fontSize: '11px', fontWeight: 700 }}>84% Terkendali</span>
                  </div>
                  <div className="sbar" style={{ marginBottom: '8px' }}>
                    <div className="sg" style={{ width: '74%', background: 'var(--green)' }} title="Kondusif 74%"></div>
                    <div className="sn" style={{ width: '16%' }} title="Perlu Perbaikan 16%"></div>
                    <div className="sr" style={{ width: '10%' }} title="Urgen 10%"></div>
                  </div>
                  <div style={{ display: 'flex', gap: '10px', fontSize: '10.5px', color: 'var(--t3)', marginBottom: '8px' }}>
                    <span>🟢 Kondusif 74%</span>
                    <span>🟡 Sedang 16%</span>
                    <span>🔴 Urgen 10%</span>
                  </div>
                  <div style={{ fontSize: '11.5px', color: 'var(--t2)', lineHeight: '1.6' }}>
                    • <strong>Prioritas Utama:</strong> Printer etiket farmasi (Depo Farmasi)<br />
                    • <strong>Kebutuhan Logistik:</strong> Buffer stock benang OK
                  </div>
                </div>
              </div>

              {/* SINTESIS AI */}
              <div style={{ background: 'var(--loy-s)', border: '1px solid var(--loy-m)', borderRadius: 'var(--r8)', padding: '12px' }}>
                <div style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--loy)', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                  <span className="ic s">smart_toy</span> Sintesis AI Cross-Insight
                </div>
                <p style={{ fontSize: '12px', color: 'var(--t2)', lineHeight: '1.5', margin: 0 }}>
                  Data menunjukkan pemisahan yang bersih: Skor SKM Pasien tetap objektif <strong>86.4%</strong> tanpa distorsi suara internal, sementara temuan nakes di lapangan memvalidasi akar masalah keluhan pasien (khususnya antrean farmasi &amp; alur USG Obgyn) untuk ditindaklanjuti ke Pimpinan atau Komite Mutu.
                </p>
              </div>
            </div>

            <div className="col">
              <div className="card" style={{ height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '12px' }}>
                <div>
                  <div className="card-hd">
                    <div className="card-hd-l">
                      <div className="card-title">Topik Tren Minggu Ini</div>
                      <div className="card-sub">Isu paling sering muncul di kanal Pasien &amp; Publik maupun Internal Staf &amp; Tim Medis</div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    <span style={{ background: '#FFF7ED', border: '1px solid #FED7AA', color: '#C2410C', padding: '5px 10px', borderRadius: 'var(--rf)', fontSize: '12px', fontWeight: '700' }}>🔥 #FarmasiAntrean</span>
                    <span style={{ background: 'var(--green-s)', border: '1px solid var(--green-m)', color: 'var(--green)', padding: '5px 10px', borderRadius: 'var(--rf)', fontSize: '12px', fontWeight: '600' }}>#BidanSriRamah</span>
                    <span style={{ background: '#FFF7ED', border: '1px solid #FED7AA', color: '#C2410C', padding: '5px 10px', borderRadius: 'var(--rf)', fontSize: '12px', fontWeight: '700' }}>🔥 #StokBenangOK</span>
                    <span style={{ background: 'var(--srf2)', border: '1px solid var(--line)', color: 'var(--t2)', padding: '5px 10px', borderRadius: 'var(--rf)', fontSize: '12px' }}>#SIMRSPartograf</span>
                    <span style={{ background: '#EFF6FF', border: '1px solid #BFDBFE', color: '#1D4ED8', padding: '5px 10px', borderRadius: 'var(--rf)', fontSize: '12px', fontWeight: '600' }}>#SlotUSG4D</span>
                  </div>
                </div>

                <div style={{ background: 'var(--srf2)', border: '1px solid var(--line)', borderRadius: 'var(--r8)', padding: '10px 12px' }}>
                  <div style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--t1)', marginBottom: '4px' }}>Ringkasan Disposisi Akar Masalah</div>
                  <div style={{ fontSize: '11px', color: 'var(--t3)', lineHeight: '1.5' }}>
                    • Total Korelasi Terdeteksi: <strong>2 Kasus Utama</strong><br />
                    • Sudah Diteruskan: <strong>{Object.keys(dispatchedCorrelations).length} / 2</strong><br />
                    • Kanal Tersedia: Sistem Internal, PDF WhatsApp, Print
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* SECTION 2: CORRELATION CARDS WITH SINGLE & BULK FOLLOW-UP */}
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginTop: '4px',
            flexWrap: 'wrap',
            gap: '10px',
            background: 'var(--srf)',
            border: '1px solid var(--line)',
            borderRadius: 'var(--r12)',
            padding: '12px 16px'
          }}>
            <div>
              <h4 style={{ margin: 0, fontSize: '14.5px', fontWeight: 700, color: 'var(--t1)' }}>
                Peta Korelasi Akar Masalah (Pasien &amp; Publik ↔ Internal Staf &amp; Tim Medis)
              </h4>
              <div style={{ fontSize: '11.5px', color: 'var(--t3)' }}>
                Tindak lanjuti <strong>per card/tema</strong> atau centang beberapa tema untuk diteruskan sekaligus (<strong>Bulk / Laporan Lengkap</strong>)
              </div>
            </div>

            {!isReadOnly && (() => {
              const pendingPairs = CORRELATION_PAIRS.filter(c => !dispatchedCorrelations[c.id]);
              const allDispatched = pendingPairs.length === 0;
              return (
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <label style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    fontSize: '12px',
                    fontWeight: 600,
                    color: allDispatched ? 'var(--t3)' : 'var(--t2)',
                    cursor: allDispatched ? 'not-allowed' : 'pointer',
                    padding: '6px 10px',
                    borderRadius: 'var(--r8)',
                    background: 'var(--srf2)',
                    border: '1px solid var(--line)',
                    opacity: allDispatched ? 0.6 : 1
                  }}>
                    <input
                      type="checkbox"
                      disabled={allDispatched}
                      checked={!allDispatched && selectedCorrelationIds.length === pendingPairs.length}
                      onChange={toggleSelectAllCorrelations}
                    />
                    Pilih Semua ({pendingPairs.length})
                  </label>

                  <button
                    type="button"
                    className="btn pri sm"
                    disabled={allDispatched}
                    onClick={() => {
                      const targetItems = selectedCorrelationIds.length > 0
                        ? pendingPairs.filter(c => selectedCorrelationIds.includes(c.id))
                        : pendingPairs;
                      if (targetItems.length > 0) handleOpenCorrelationModal(targetItems);
                    }}
                    style={{
                      background: allDispatched ? '#94a3b8' : '#059669',
                      cursor: allDispatched ? 'not-allowed' : 'pointer'
                    }}>
                    <span className="ic s">{allDispatched ? 'check_circle' : 'library_books'}</span>
                    {allDispatched
                      ? 'Semua Tema Telah Diteruskan'
                      : selectedCorrelationIds.length > 0
                        ? `Teruskan Terpilih (${selectedCorrelationIds.length} Tema)`
                        : `Teruskan Semua Laporan (Bulk · ${pendingPairs.length})`}
                  </button>
                </div>
              );
            })()}
          </div>

          {/* DUAL-LENS CARDS */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {CORRELATION_PAIRS.map((pair) => {
              const isSelected = selectedCorrelationIds.includes(pair.id);
              const dispatched = dispatchedCorrelations[pair.id];
              const isStrengthOpen = activeStrengthInfoId === pair.id;
              return (
                <div
                  key={pair.id}
                  className="card"
                  style={{
                    borderColor: isSelected ? 'var(--blue)' : dispatched ? 'var(--green-m)' : 'var(--line)',
                    boxShadow: isSelected ? '0 0 0 1px var(--blue)' : undefined,
                    transition: 'border-color .15s ease',
                    overflow: 'visible'
                  }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', borderBottom: '1px solid var(--line)', paddingBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      {!isReadOnly && (
                        <input
                          type="checkbox"
                          disabled={!!dispatched}
                          checked={!!dispatched || isSelected}
                          onChange={() => !dispatched && toggleCorrelationSelection(pair.id)}
                          title={dispatched ? 'Tema ini sudah diteruskan' : 'Pilih tema ini untuk dikirim sekaligus (Bulk)'}
                          style={{ width: '15px', height: '15px', cursor: dispatched ? 'not-allowed' : 'pointer', opacity: dispatched ? 0.55 : 1 }}
                        />
                      )}
                      <span className={`bdg ${pair.badgeClass}`} style={{ fontWeight: 700 }}>{pair.title}</span>
                      <span style={{ fontSize: '12px', color: 'var(--t3)' }}>Unit: {pair.unit}</span>
                    </div>

                    {/* Interactive Correlation Strength Badge with Handy Popover */}
                    <div
                      style={{ position: 'relative', display: 'inline-block' }}
                      onMouseEnter={() => setActiveStrengthInfoId(pair.id)}
                      onMouseLeave={() => setActiveStrengthInfoId(prev => (prev === pair.id ? null : prev))}
                    >
                      <button
                        type="button"
                        onClick={() => setActiveStrengthInfoId(prev => (prev === pair.id ? null : pair.id))}
                        className="bdg g"
                        style={{
                          cursor: 'pointer',
                          border: '1px solid #86efac',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          fontWeight: 700
                        }}
                        title="Sorot atau klik untuk lihat alasan skor korelasi"
                      >
                        {pair.strength}
                        <span className="ic s" style={{ fontSize: '13px', opacity: 0.8 }}>info</span>
                      </button>

                      {isStrengthOpen && (
                        <div
                          style={{
                            position: 'absolute',
                            right: 0,
                            top: 'calc(100% + 6px)',
                            width: '320px',
                            maxWidth: '85vw',
                            background: '#0f172a',
                            color: '#f8fafc',
                            borderRadius: '10px',
                            padding: '12px 14px',
                            boxShadow: '0 12px 28px rgba(15,23,42,0.28)',
                            zIndex: 60,
                            fontSize: '11.5px',
                            lineHeight: 1.45,
                            textAlign: 'left'
                          }}
                        >
                          <div style={{ fontWeight: 700, color: '#6ee7b7', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                            <span className="ic s" style={{ fontSize: '14px' }}>analytics</span>
                            Mengapa {pair.strength}?
                          </div>
                          <div style={{ color: '#e2e8f0', marginBottom: '8px' }}>
                            {pair.strengthReason}
                          </div>
                          <ul style={{ margin: 0, paddingLeft: '16px', display: 'flex', flexDirection: 'column', gap: '3px', color: '#cbd5e1' }}>
                            {pair.strengthFactors.map((factor, idx) => (
                              <li key={idx}>{factor}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="g2" style={{ marginBottom: '12px' }}>
                    {/* SISI PASIEN */}
                    <div style={{ background: pair.vocBg, border: `1px solid ${pair.vocBorder}`, borderRadius: '10px', padding: '12px' }}>
                      <div style={{ fontSize: '12px', fontWeight: 700, color: pair.vocTitleColor, marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <span className="ic s">people</span> Sisi Pasien &amp; Publik: {pair.vocTitle}
                      </div>
                      <p style={{ fontSize: '12px', color: pair.vocTextColor, margin: 0 }}>
                        "{pair.vocBody}"
                      </p>
                      <div style={{ fontSize: '11px', color: pair.vocSourceColor, marginTop: '6px', fontWeight: 600 }}>
                        Sumber: {pair.vocSource}
                      </div>
                    </div>

                    {/* SISI STAF */}
                    <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '10px', padding: '12px' }}>
                      <div style={{ fontSize: '12px', fontWeight: 700, color: '#166534', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <span className="ic s">medical_services</span> Sisi Internal Staf &amp; Tim Medis: {pair.voeTitle}
                      </div>
                      <p style={{ fontSize: '12px', color: '#14532d', margin: 0 }}>
                        "{pair.voeBody}"
                      </p>
                      <div style={{ fontSize: '11px', color: dispatched ? '#059669' : '#b45309', marginTop: '6px', fontWeight: 600 }}>
                        Status: {dispatched ? `Diteruskan ke ${dispatched.recipient} (${dispatched.channel})` : pair.voeStatus}
                      </div>
                    </div>
                  </div>

                  <div style={{ marginTop: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--srf2)', padding: '8px 12px', borderRadius: '8px', gap: '10px', flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: '1 1 280px' }}>
                      <span style={{ fontSize: '11.5px', color: 'var(--t2)' }}>💡 <strong>Rekomendasi Solusi Terpadu:</strong> {pair.recommendation}</span>
                      {dispatched && (
                        <span style={{ fontSize: '11px', color: '#059669', fontWeight: 700 }}>
                          ✓ Diteruskan ke {dispatched.recipient} via {dispatched.channel} ({dispatched.time})
                        </span>
                      )}
                    </div>
                    {!isReadOnly ? (
                      dispatched ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            disabled
                            className="btn sm"
                            style={{
                              background: '#dcfce7',
                              color: '#166534',
                              border: '1px solid #86efac',
                              cursor: 'not-allowed',
                              fontWeight: 700
                            }}>
                            <span className="ic s">check_circle</span> Telah Diteruskan
                          </button>
                          {onOpenHistory && (
                            <button
                              type="button"
                              className="btn ghost sm"
                              onClick={() => onOpenHistory('correlation')}
                              style={{ color: '#1D4ED8', borderColor: '#c7d2fe', fontWeight: 600 }}>
                              <span className="ic s">history</span> Lihat di Riwayat →
                            </button>
                          )}
                        </div>
                      ) : (
                        <button
                          className="btn pri sm"
                          onClick={() => handleOpenCorrelationModal(pair)}
                          style={{ background: '#1D4ED8' }}>
                          <span className="ic s">forward_to_inbox</span> Tindak Lanjuti Akar Masalah
                        </button>
                      )
                    ) : (
                      <span className="bdg n" style={{ fontSize: '11px' }}>👁️ Mode Pantau Eksekutif</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════════ */}
      {/* ── MODAL 1: INPUT SUARA PASIEN MANUAL OLEH HUMAS ── */}
      {/* ══════════════════════════════════════════════════════════════════════════ */}
      {isManualPatientModalOpen && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(15,23,42,0.6)',
          backdropFilter: 'blur(4px)',
          zIndex: 1000,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '20px'
        }}>
          <div style={{
            background: 'var(--srf)',
            borderRadius: 'var(--r16)',
            width: '100%',
            maxWidth: '580px',
            boxShadow: 'var(--sh2)',
            border: '1px solid var(--line)',
            overflow: 'hidden',
            animation: 'fadeup-demo .2s ease'
          }}>
            <div style={{ padding: '16px 20px', background: 'var(--blue-s)', borderBottom: '1px solid var(--blue-m)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span className="ic l" style={{ color: 'var(--blue)' }}>add_call</span>
                <div>
                  <h3 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--blue)' }}>Input Suara Pasien Manual</h3>
                  <div style={{ fontSize: '11.5px', color: 'var(--t2)' }}>Untuk data offline (telepon CS, tatap muka front desk, kotak saran)</div>
                </div>
              </div>
              <button className="btn ghost xs ico" onClick={() => setIsManualPatientModalOpen(false)}>✕</button>
            </div>

            <form onSubmit={handleSaveManualPatientFeedback} style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px', maxHeight: '80vh', overflowY: 'auto' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>Sumber Suara / Pelapor</label>
                  <select
                    value={manualReporterType}
                    onChange={(e) => setManualReporterType(e.target.value)}
                    style={{ width: '100%', padding: '7px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12.5px', background: 'var(--srf)' }}>
                    <option value="Pasien Langsung">👤 Pasien Langsung</option>
                    <option value="Pendamping / Keluarga Pasien">👥 Pendamping / Keluarga Pasien</option>
                    <option value="Wali / Penanggung Jawab">🛡️ Wali / Penanggung Jawab</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>Saluran Penerimaan</label>
                  <select
                    value={manualChannel}
                    onChange={(e) => setManualChannel(e.target.value)}
                    style={{ width: '100%', padding: '7px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12.5px', background: 'var(--srf)' }}>
                    <option value="Telepon Langsung ke CS / Humas">📞 Telepon Langsung ke CS</option>
                    <option value="Tatap Muka di Meja Informasi / CS">🏢 Tatap Muka Front Desk</option>
                    <option value="Kotak Saran Fisik Ruangan">📬 Kotak Saran Fisik</option>
                    <option value="WhatsApp Personal Humas">💬 WhatsApp CS</option>
                  </select>
                </div>
              </div>

              {manualReporterType !== 'Pasien Langsung' && (
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>Nama Pendamping / Hubungan dengan Pasien</label>
                  <input
                    type="text"
                    placeholder="Contoh: Bpk. Andi (Suami Pasien) / Ibu Siska (Orang Tua)"
                    value={manualReporterName}
                    onChange={(e) => setManualReporterName(e.target.value)}
                    style={{ width: '100%', padding: '7px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12.5px' }}
                  />
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>Nama Pasien *</label>
                  <input
                    type="text"
                    required
                    placeholder="Nama lengkap pasien"
                    value={manualName}
                    onChange={(e) => setManualName(e.target.value)}
                    style={{ width: '100%', padding: '7px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12.5px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>Nomor Rekam Medis (RM)</label>
                  <input
                    type="text"
                    placeholder="No. RM"
                    value={manualRm}
                    onChange={(e) => setManualRm(e.target.value)}
                    style={{ width: '100%', padding: '7px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12.5px' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>Nomor Kontak {manualReporterType === 'Pasien Langsung' ? 'Pasien' : 'Pasien / Pendamping'}</label>
                  <input
                    type="text"
                    placeholder="WhatsApp/Telepon"
                    value={manualPhone}
                    onChange={(e) => setManualPhone(e.target.value)}
                    style={{ width: '100%', padding: '7px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12.5px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>Unit Layanan / Poli Terkait</label>
                  <select
                    value={manualDept}
                    onChange={(e) => setManualDept(e.target.value)}
                    style={{ width: '100%', padding: '7px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12.5px', background: 'var(--srf)' }}>
                    <option value="Poli Obgyn (Kebidanan)">Poli Kebidanan (Obgyn)</option>
                    <option value="Poli Spesialis Anak">Poli Spesialis Anak</option>
                    <option value="Depo Farmasi / Apotek">Depo Farmasi / Apotek</option>
                    <option value="Rawat Inap & Keperawatan">Rawat Inap &amp; Keperawatan</option>
                    <option value="Kasir & Admisi">Kasir &amp; Admisi</option>
                    <option value="UGD / Gawat Darurat">UGD / Gawat Darurat</option>
                    <option value="Lainnya">Lainnya (Tuliskan unit/poli...)</option>
                  </select>
                </div>
              </div>

              {manualDept === 'Lainnya' && (
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>Tuliskan Poli / Unit Layanan Lainnya *</label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: Poli Gigi & Mulut, Laboratorium, Radiologi, Parkir, dll."
                    value={manualCustomDept}
                    onChange={(e) => setManualCustomDept(e.target.value)}
                    style={{ width: '100%', padding: '7px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12.5px' }}
                  />
                </div>
              )}

              <div>
                <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>Isi Keluhan Pasien *</label>
                <textarea
                  rows="3"
                  required
                  placeholder="Tuliskan isi keluhan atau saran pasien..."
                  value={manualBody}
                  onChange={(e) => setManualBody(e.target.value)}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12.5px' }}
                ></textarea>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>Tingkat Sentimen Pasien</label>
                <select
                  value={manualSentiment}
                  onChange={(e) => setManualSentiment(e.target.value)}
                  style={{ width: '100%', padding: '7px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12.5px', background: 'var(--srf)' }}>
                  <option value="Kritis">🔴 Kritis (Potensi Krisis / Komplain Berat)</option>
                  <option value="Medium">🟡 Medium / Netral (Pertanyaan & Saran)</option>
                  <option value="Positif">🟢 Positif (Apresiasi / Pujian Layanan)</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>Dicatat oleh</label>
                <input
                  type="text"
                  value={manualRecorder}
                  onChange={(e) => setManualRecorder(e.target.value)}
                  style={{ width: '100%', padding: '7px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12px' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', paddingTop: '10px', borderTop: '1px solid var(--line)' }}>
                <button type="button" className="btn ghost" onClick={() => setIsManualPatientModalOpen(false)}>Batal</button>
                <button type="submit" className="btn pri">
                  <span className="ic s">save</span> Simpan ke Suara Pasien
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════════ */}
      {/* ── MODAL 2: INTEGRASI & TARIK SPREADSHEET ── */}
      {/* ══════════════════════════════════════════════════════════════════════════ */}
      {isSpreadsheetModalOpen && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(15,23,42,0.6)',
          backdropFilter: 'blur(4px)',
          zIndex: 1000,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '20px'
        }}>
          <div style={{
            background: 'var(--srf)',
            borderRadius: 'var(--r16)',
            width: '100%',
            maxWidth: '620px',
            boxShadow: 'var(--sh2)',
            border: '1px solid var(--line)',
            overflow: 'hidden',
            animation: 'fadeup-demo .2s ease'
          }}>
            <div style={{ padding: '16px 20px', background: '#ECFDF5', borderBottom: '1px solid #A7F3D0', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span className="ic l" style={{ color: '#059669' }}>table_view</span>
                <div>
                  <h3 style={{ fontSize: '15px', fontWeight: 700, color: '#065F46' }}>Impor &amp; Integrasi Spreadsheet Log Pasien</h3>
                  <div style={{ fontSize: '11px', color: '#047857' }}>Tautkan link Google Sheets atau unggah file Excel (.xlsx) / CSV secara langsung</div>
                </div>
              </div>
              <button className="btn ghost xs ico" onClick={() => setIsSpreadsheetModalOpen(false)}>✕</button>
            </div>

            <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px', maxHeight: '80vh', overflowY: 'auto' }}>
              {/* Mode Switcher: Link Spreadsheet vs Upload File */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', background: 'var(--bg)', padding: '4px', borderRadius: 'var(--r10)', border: '1px solid var(--line)' }}>
                <button
                  type="button"
                  onClick={() => setImportMode('link')}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    padding: '8px 12px',
                    borderRadius: 'var(--r8)',
                    border: 'none',
                    cursor: 'pointer',
                    fontSize: '12px',
                    fontWeight: 700,
                    background: importMode === 'link' ? '#fff' : 'transparent',
                    color: importMode === 'link' ? '#065F46' : 'var(--t2)',
                    boxShadow: importMode === 'link' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                    transition: 'all .15s ease'
                  }}>
                  <span className="ic s" style={{ color: importMode === 'link' ? '#059669' : 'var(--t3)' }}>link</span>
                  Tautkan Link Spreadsheet
                </button>
                <button
                  type="button"
                  onClick={() => setImportMode('upload')}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    padding: '8px 12px',
                    borderRadius: 'var(--r8)',
                    border: 'none',
                    cursor: 'pointer',
                    fontSize: '12px',
                    fontWeight: 700,
                    background: importMode === 'upload' ? '#fff' : 'transparent',
                    color: importMode === 'upload' ? '#065F46' : 'var(--t2)',
                    boxShadow: importMode === 'upload' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                    transition: 'all .15s ease'
                  }}>
                  <span className="ic s" style={{ color: importMode === 'upload' ? '#059669' : 'var(--t3)' }}>upload_file</span>
                  Upload File (.xlsx / .csv)
                </button>
              </div>

              {importMode === 'link' ? (
                <div style={{ border: '1.5px solid #A7F3D0', background: '#F0FDF4', borderRadius: 'var(--r10)', padding: '14px' }}>
                  <div style={{ fontSize: '13px', fontWeight: 700, color: '#065F46', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span className="ic s">sync</span> Google Sheets Real-time Connector
                  </div>
                  <div style={{ marginBottom: '10px' }}>
                    <label style={{ display: 'block', fontSize: '11px', color: 'var(--t3)', marginBottom: '3px' }}>URL Spreadsheet:</label>
                    <input
                      type="text"
                      placeholder="https://docs.google.com/spreadsheets/d/..."
                      value={sheetsUrl}
                      onChange={(e) => setSheetsUrl(e.target.value)}
                      style={{ width: '100%', padding: '7px 10px', borderRadius: 'var(--r6)', border: '1px solid #A7F3D0', fontSize: '12px', background: '#fff' }}
                    />
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '11px', color: '#047857', fontWeight: 600 }}>Status: 🟢 {sheetsStatus}</span>
                    <button
                      type="button"
                      className="btn pri sm"
                      disabled={isSyncing}
                      onClick={handleSyncSpreadsheet}
                      style={{ background: '#059669' }}>
                      <span className="ic s">cloud_download</span> {isSyncing ? 'Menyinkronkan...' : 'Sinkronkan & Impor Data'}
                    </button>
                  </div>
                </div>
              ) : (
                <div style={{ border: '1.5px solid #A7F3D0', background: '#F0FDF4', borderRadius: 'var(--r10)', padding: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <div style={{ fontSize: '13px', fontWeight: 700, color: '#065F46', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span className="ic s">upload_file</span> Unggah File Excel / CSV
                    </div>
                    <button
                      type="button"
                      className="btn ghost xs"
                      onClick={handleDownloadCsvTemplate}
                      style={{ color: '#047857', borderColor: '#A7F3D0', background: '#fff', fontSize: '11px' }}>
                      <span className="ic s">download</span> Unduh Template (.csv)
                    </button>
                  </div>

                  <label
                    onDragOver={(e) => { e.preventDefault(); setIsDraggingFile(true); }}
                    onDragLeave={() => setIsDraggingFile(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDraggingFile(false);
                      const file = e.dataTransfer.files?.[0];
                      handleFileSelect(file);
                    }}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      padding: '22px 16px',
                      borderRadius: 'var(--r8)',
                      border: `2px dashed ${isDraggingFile ? '#059669' : '#6EE7B7'}`,
                      background: isDraggingFile ? '#DCFCE7' : '#fff',
                      cursor: 'pointer',
                      textAlign: 'center',
                      transition: 'all .15s ease'
                    }}>
                    <input
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      style={{ display: 'none' }}
                      onChange={(e) => handleFileSelect(e.target.files?.[0])}
                    />
                    <span className="ic xl" style={{ color: '#059669', fontSize: '28px' }}>
                      {uploadedFile ? 'task' : 'cloud_upload'}
                    </span>
                    {uploadedFile ? (
                      <>
                        <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#065F46' }}>
                          {uploadedFile.name}
                        </div>
                        <div style={{ fontSize: '11px', color: '#047857' }}>
                          {(uploadedFile.size / 1024).toFixed(1)} KB
                          {uploadedParsedRows.length > 0 ? ` · ${uploadedParsedRows.length} baris data terdeteksi siap diimpor` : ' · Siap diimpor'}
                        </div>
                        <span style={{ fontSize: '10.5px', color: 'var(--t3)', textDecoration: 'underline' }}>Klik untuk ganti file</span>
                      </>
                    ) : (
                      <>
                        <div style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--t1)' }}>
                          Klik untuk pilih file atau seret &amp; lepas ke area ini
                        </div>
                        <div style={{ fontSize: '11px', color: 'var(--t3)' }}>
                          Mendukung format <strong>.xlsx</strong>, <strong>.xls</strong>, dan <strong>.csv</strong>
                        </div>
                      </>
                    )}
                  </label>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '11px', color: '#047857' }}>
                      Kolom: Nama Pasien, Pelapor, No RM, Kontak, Poli, Sentimen, Keluhan
                    </span>
                    <button
                      type="button"
                      className="btn pri sm"
                      disabled={!uploadedFile || isSyncing}
                      onClick={handleImportUploadedFile}
                      style={{ background: '#059669', opacity: !uploadedFile ? 0.5 : 1 }}>
                      <span className="ic s">file_upload</span> {isSyncing ? 'Mengimpor...' : 'Impor Data File'}
                    </button>
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: '10px', borderTop: '1px solid var(--line)' }}>
                <button type="button" className="btn ghost" onClick={() => setIsSpreadsheetModalOpen(false)}>Tutup</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════════ */}
      {/* ── MODAL 3: TULIS MASUKAN INTERNAL NAKES / STAF ── */}
      {/* ══════════════════════════════════════════════════════════════════════════ */}
      {isStaffInputModalOpen && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(15,23,42,0.6)',
          backdropFilter: 'blur(4px)',
          zIndex: 1000,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '20px'
        }}>
          <div style={{
            background: 'var(--srf)',
            borderRadius: 'var(--r16)',
            width: '100%',
            maxWidth: '580px',
            boxShadow: 'var(--sh2)',
            border: '1px solid var(--line)',
            overflow: 'hidden',
            animation: 'fadeup-demo .2s ease'
          }}>
            <div style={{ padding: '16px 20px', background: 'var(--green-s)', borderBottom: '1px solid var(--green-m)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span className="ic l" style={{ color: 'var(--green)' }}>post_add</span>
                <div>
                  <h3 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--green)' }}>Sampaikan Aspirasi &amp; Masukan Internal Nakes</h3>
                  <div style={{ fontSize: '11px', color: 'var(--t2)' }}>Wadah aspirasi Dokter, Bidan, Perawat &amp; Staf untuk perbaikan alur kerja &amp; sarana RS</div>
                </div>
              </div>
              <button className="btn ghost xs ico" onClick={() => setIsStaffInputModalOpen(false)}>✕</button>
            </div>

            <form onSubmit={handleSaveStaffFeedback} style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px', maxHeight: '80vh', overflowY: 'auto' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 12px', borderRadius: 'var(--r8)', background: 'var(--srf2)', border: '1px solid var(--line)' }}>
                <input
                  type="checkbox"
                  id="staff-anon-check"
                  checked={staffIsAnonymous}
                  onChange={(e) => setStaffIsAnonymous(e.target.checked)}
                />
                <label htmlFor="staff-anon-check" style={{ fontSize: '12px', fontWeight: 600, color: 'var(--t1)', cursor: 'pointer' }}>
                  🔒 Kirim Masukan Secara Anonim (Identitas dirahasiakan)
                </label>
              </div>

              {!staffIsAnonymous && (
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>
                    Nama Pemberi Masukan <span style={{ fontWeight: 400, color: 'var(--t3)' }}>(Opsional — kosongkan jika anonim)</span>
                  </label>
                  <input
                    type="text"
                    list="staff-name-suggestions"
                    placeholder="Pilih dari daftar/riwayat atau ketik nama langsung..."
                    value={staffName}
                    onChange={(e) => setStaffName(e.target.value)}
                    style={{ width: '100%', padding: '7px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12.5px' }}
                  />
                  <datalist id="staff-name-suggestions">
                    {Array.from(new Set([...staffNameHistory, ...MASTER_STAFF_NAMES])).map((n) => (
                      <option key={n} value={n} />
                    ))}
                  </datalist>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap', marginTop: '6px' }}>
                    <span style={{ fontSize: '10.5px', color: 'var(--t3)', fontWeight: 600 }}>Riwayat &amp; Daftar:</span>
                    {Array.from(new Set([...staffNameHistory, ...MASTER_STAFF_NAMES])).slice(0, 5).map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setStaffName(n)}
                        style={{
                          padding: '2px 8px',
                          borderRadius: '999px',
                          fontSize: '10.5px',
                          border: `1px solid ${staffName === n ? 'var(--green)' : 'var(--line)'}`,
                          background: staffName === n ? 'var(--green-s)' : 'var(--srf2)',
                          color: staffName === n ? 'var(--green)' : 'var(--t2)',
                          cursor: 'pointer'
                        }}>
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>Profesi / Role</label>
                  <select
                    value={staffRole}
                    onChange={(e) => setStaffRole(e.target.value)}
                    style={{ width: '100%', padding: '7px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12px', background: 'var(--srf)' }}>
                    <option value="Dokter Spesialis">Dokter Spesialis</option>
                    <option value="Dokter Umum">Dokter Umum</option>
                    <option value="Bidan">Bidan</option>
                    <option value="Perawat">Perawat</option>
                    <option value="Apoteker / Farmasi">Apoteker / Farmasi</option>
                    <option value="Staf Admisi & Billing">Staf Admisi &amp; Billing</option>
                    <option value="Laboratorium & Penunjang">Laboratorium &amp; Penunjang</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>Unit / Ruangan</label>
                  <select
                    value={staffUnit}
                    onChange={(e) => setStaffUnit(e.target.value)}
                    style={{ width: '100%', padding: '7px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12px', background: 'var(--srf)' }}>
                    <option value="Kamar Bersalin (VK)">Kamar Bersalin (VK)</option>
                    <option value="Kamar Operasi (OK)">Kamar Operasi (OK)</option>
                    <option value="Poliklinik Rawat Jalan">Poliklinik Rawat Jalan</option>
                    <option value="Rawat Inap Bangsal">Rawat Inap Bangsal</option>
                    <option value="Depo Farmasi">Depo Farmasi</option>
                    <option value="UGD / IGD">UGD / IGD</option>
                    <option value="Admisi & Pendaftaran">Admisi &amp; Pendaftaran</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>Shift Kerja</label>
                  <select
                    value={staffShift}
                    onChange={(e) => setStaffShift(e.target.value)}
                    style={{ width: '100%', padding: '7px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12px', background: 'var(--srf)' }}>
                    <option value="Shift Pagi (07:00-14:00)">Shift Pagi</option>
                    <option value="Shift Siang (14:00-21:00)">Shift Siang</option>
                    <option value="Shift Malam (21:00-07:00)">Shift Malam</option>
                  </select>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>Kategori Masukan</label>
                <select
                  value={staffCategory}
                  onChange={(e) => setStaffCategory(e.target.value)}
                  style={{ width: '100%', padding: '7px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12.5px', background: 'var(--srf)' }}>
                  <option value="Ketersediaan Obat & Alkes">Ketersediaan Obat &amp; Alkes</option>
                  <option value="Sistem SIMRS & IT">Sistem SIMRS &amp; IT</option>
                  <option value="Fasilitas & Alur Kerja">Fasilitas &amp; Alur Kerja</option>
                  <option value="Komunikasi Antar-Unit">Komunikasi Antar-Unit</option>
                  <option value="Inovasi Pelayanan">Ide Inovasi Pelayanan</option>
                  <option value="Lainnya">Lainnya (Tuliskan kategori...)</option>
                </select>
              </div>

              {staffCategory === 'Lainnya' && (
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>Tuliskan Kategori Masukan Lainnya *</label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: Keamanan & Parkir, Kebersihan Ruangan, Pengaturan Jadwal, dll."
                    value={staffCustomCategory}
                    onChange={(e) => setStaffCustomCategory(e.target.value)}
                    style={{ width: '100%', padding: '7px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12.5px' }}
                  />
                </div>
              )}

              <div>
                <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>Uraian Detail &amp; Usulan Solusi *</label>
                <textarea
                  rows="3"
                  required
                  placeholder="Jelaskan kendala di lapangan dan saran solusi yang diharapkan dari manajemen..."
                  value={staffBody}
                  onChange={(e) => setStaffBody(e.target.value)}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12.5px' }}
                ></textarea>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>Tingkat Urgensi / Sentimen</label>
                <select
                  value={staffUrgency}
                  onChange={(e) => setStaffUrgency(e.target.value)}
                  style={{ width: '100%', padding: '7px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12.5px', background: 'var(--srf)' }}>
                  <option value="Tinggi">🔴 Tinggi (Menghambat Alur Pasien / Urgent)</option>
                  <option value="Sedang">🟡 Sedang (Perlu Perbaikan Bertahap)</option>
                  <option value="Inovasi">🟢 Inovasi / Usulan Peningkatan Mutu</option>
                </select>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', paddingTop: '10px', borderTop: '1px solid var(--line)' }}>
                <button type="button" className="btn ghost" onClick={() => setIsStaffInputModalOpen(false)}>Batal</button>
                <button type="submit" className="btn pri" style={{ background: 'var(--green)' }}>
                  <span className="ic s">send</span> Kirim Masukan Nakes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════════ */}
      {/* ── MODAL 4: DISPOSISI LAPORAN AKAR MASALAH (SINGLE / BULK) ── */}
      {/* ══════════════════════════════════════════════════════════════════════════ */}
      {correlationModalItems && correlationModalItems.length > 0 && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(15,23,42,0.6)',
          backdropFilter: 'blur(4px)',
          zIndex: 1000,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '20px'
        }}>
          <div style={{
            background: 'var(--srf)',
            borderRadius: 'var(--r16)',
            width: '100%',
            maxWidth: '640px',
            boxShadow: 'var(--sh2)',
            border: '1px solid var(--line)',
            overflow: 'hidden',
            animation: 'fadeup-demo .2s ease'
          }}>
            <div style={{ padding: '16px 20px', background: '#EEF2FF', borderBottom: '1px solid #C7D2FE', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span className="ic l" style={{ color: '#1D4ED8' }}>assignment_turned_in</span>
                <div>
                  <h3 style={{ fontSize: '15px', fontWeight: 700, color: '#3730A3' }}>
                    {correlationModalItems.length > 1
                      ? `Disposisi Laporan Terpadu (Bulk · ${correlationModalItems.length} Tema)`
                      : 'Tindak Lanjuti Akar Masalah (Laporan / Card)'}
                  </h3>
                  <div style={{ fontSize: '11px', color: '#4338CA' }}>
                    {correlationModalItems.length > 1
                      ? 'Seluruh tema terpilih digabungkan menjadi 1 dokumen laporan / PDF lengkap'
                      : 'Teruskan temuan korelasi 360° ke Pimpinan atau Komite Mutu'}
                  </div>
                </div>
              </div>
              <button className="btn ghost xs ico" onClick={() => setCorrelationModalItems(null)}>✕</button>
            </div>

            <form onSubmit={handleDispatchCorrelation} style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px', maxHeight: '82vh', overflowY: 'auto' }}>
              {/* PREVIEW SINGLE OR BULK */}
              {correlationModalItems.length === 1 ? (
                <div style={{ background: 'var(--srf2)', border: '1px solid var(--line)', borderRadius: 'var(--r10)', padding: '12px 14px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', gap: '8px', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#1D4ED8' }}>{correlationModalItems[0].title}</span>
                    <span className="bdg g" style={{ fontSize: '10.5px' }}>{correlationModalItems[0].strength}</span>
                  </div>
                  <div style={{ fontSize: '11.5px', color: 'var(--t3)', marginBottom: '8px' }}>
                    Unit: <strong>{correlationModalItems[0].unit}</strong>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '11px' }}>
                    <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '6px', padding: '8px', color: '#7f1d1d' }}>
                      <strong>Pasien &amp; Publik:</strong> {correlationModalItems[0].vocBody}
                    </div>
                    <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '6px', padding: '8px', color: '#14532d' }}>
                      <strong>Internal Staf &amp; Tim Medis:</strong> {correlationModalItems[0].voeBody}
                    </div>
                  </div>
                  <div style={{ marginTop: '8px', fontSize: '11.5px', color: 'var(--t1)' }}>
                    💡 <strong>Solusi Terpadu:</strong> {correlationModalItems[0].recommendation}
                  </div>
                </div>
              ) : (
                <div style={{ background: 'var(--srf2)', border: '1px solid var(--line)', borderRadius: 'var(--r10)', padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#1D4ED8' }}>
                      📦 Daftar Tema dalam Laporan Lengkap ({correlationModalItems.length} Item)
                    </span>
                    <span className="bdg b" style={{ fontSize: '10.5px' }}>Termasuk Ringkasan Sentimen SKM</span>
                  </div>
                  {correlationModalItems.map((item, idx) => (
                    <div key={item.id} style={{ background: '#fff', border: '1px solid var(--line)', borderRadius: '8px', padding: '8px 10px', fontSize: '11.5px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontWeight: 700, color: 'var(--t1)' }}>
                        <span>{idx + 1}. {item.title}</span>
                        <span style={{ fontSize: '10.5px', color: '#059669' }}>{item.strength}</span>
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--t3)', marginTop: '2px' }}>
                        Unit: {item.unit} · Solusi: {item.recommendation}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* PENERIMA DISPOSISI */}
              <div>
                <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '6px' }}>Tujuan Tindak Lanjut</label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                  {[
                    { value: 'Komite Mutu (KMKP)', icon: 'verified_user', desc: 'Audit mutu & keselamatan pasien' },
                    { value: 'Direktur Utama / Pimpinan RS', icon: 'account_balance', desc: 'Keputusan strategis & anggaran' }
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setCorrelationRecipient(opt.value)}
                      style={{
                        textAlign: 'left',
                        padding: '10px 12px',
                        borderRadius: 'var(--r8)',
                        border: `1.5px solid ${correlationRecipient === opt.value ? '#1D4ED8' : 'var(--line)'}`,
                        background: correlationRecipient === opt.value ? '#EEF2FF' : 'var(--srf)',
                        cursor: 'pointer'
                      }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 700, color: correlationRecipient === opt.value ? '#3730A3' : 'var(--t1)' }}>
                        <span className="ic s">{opt.icon}</span> {opt.value}
                      </div>
                      <div style={{ fontSize: '10.5px', color: 'var(--t3)', marginTop: '2px' }}>{opt.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* KANAL PENGIRIMAN */}
              <div>
                <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '6px' }}>Kanal Pengiriman Laporan</label>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <label style={{
                    display: 'flex', alignItems: 'flex-start', gap: '10px', padding: '10px 12px',
                    borderRadius: 'var(--r8)', border: `1.5px solid ${correlationChannel === 'system' ? '#1D4ED8' : 'var(--line)'}`,
                    background: correlationChannel === 'system' ? '#F5F3FF' : 'var(--srf)', cursor: 'pointer'
                  }}>
                    <input
                      type="radio"
                      name="corr-channel"
                      checked={correlationChannel === 'system'}
                      onChange={() => setCorrelationChannel('system')}
                      style={{ marginTop: '3px' }}
                    />
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--t1)' }}>
                        🖥️ Kirim via Sistem Internal Policare
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--t3)' }}>
                        Otomatis masuk sebagai card laporan di dashboard akun {correlationRecipient} (jika sudah memiliki user aktif).
                      </div>
                    </div>
                  </label>

                  <label style={{
                    display: 'flex', alignItems: 'flex-start', gap: '10px', padding: '10px 12px',
                    borderRadius: 'var(--r8)', border: `1.5px solid ${correlationChannel === 'whatsapp_pdf' ? '#059669' : 'var(--line)'}`,
                    background: correlationChannel === 'whatsapp_pdf' ? '#ECFDF5' : 'var(--srf)', cursor: 'pointer'
                  }}>
                    <input
                      type="radio"
                      name="corr-channel"
                      checked={correlationChannel === 'whatsapp_pdf'}
                      onChange={() => setCorrelationChannel('whatsapp_pdf')}
                      style={{ marginTop: '3px' }}
                    />
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--t1)' }}>
                        📄 Kirim PDF via WhatsApp
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--t3)' }}>
                        Cocok jika {correlationRecipient} belum memiliki user sistem: cetak/simpan {correlationModalItems.length > 1 ? `1 PDF lengkap berisi ${correlationModalItems.length} tema` : 'laporan PDF'} lalu kirim ringkasan ke WhatsApp.
                      </div>
                    </div>
                  </label>

                  <label style={{
                    display: 'flex', alignItems: 'flex-start', gap: '10px', padding: '10px 12px',
                    borderRadius: 'var(--r8)', border: `1.5px solid ${correlationChannel === 'print' ? '#0284c7' : 'var(--line)'}`,
                    background: correlationChannel === 'print' ? '#F0F9FF' : 'var(--srf)', cursor: 'pointer'
                  }}>
                    <input
                      type="radio"
                      name="corr-channel"
                      checked={correlationChannel === 'print'}
                      onChange={() => setCorrelationChannel('print')}
                      style={{ marginTop: '3px' }}
                    />
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--t1)' }}>
                        🖨️ Print / Cetak Card Laporan Fisik
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--t3)' }}>
                        Membuka format cetak resmi siap tanda tangan untuk diserahkan sebagai berkas fisik.
                      </div>
                    </div>
                  </label>
                </div>
              </div>

              {/* CATATAN TAMBAHAN */}
              <div>
                <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>Catatan Tambahan (Opsional)</label>
                <textarea
                  rows="2"
                  placeholder="Tambahkan arahan atau konteks khusus untuk pimpinan / komite mutu..."
                  value={correlationNote}
                  onChange={(e) => setCorrelationNote(e.target.value)}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12px' }}
                ></textarea>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', paddingTop: '10px', borderTop: '1px solid var(--line)' }}>
                <button type="button" className="btn ghost" onClick={() => setCorrelationModalItems(null)}>Batal</button>
                <button type="submit" className="btn pri" style={{ background: correlationChannel === 'whatsapp_pdf' ? '#059669' : '#1D4ED8' }}>
                  <span className="ic s">
                    {correlationChannel === 'print' ? 'print' : correlationChannel === 'whatsapp_pdf' ? 'picture_as_pdf' : 'send'}
                  </span>
                  {correlationChannel === 'print'
                    ? (correlationModalItems.length > 1 ? `Cetak Laporan Lengkap (${correlationModalItems.length} Tema)` : 'Cetak Laporan Sekarang')
                    : correlationChannel === 'whatsapp_pdf'
                      ? (correlationModalItems.length > 1 ? `Simpan PDF Lengkap & Buka WA` : 'Simpan PDF & Buka WhatsApp')
                      : `Kirim ke ${correlationRecipient}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
