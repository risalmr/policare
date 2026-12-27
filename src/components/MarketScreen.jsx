import { useState, useMemo, useEffect } from 'react';

// Asal tampilan dan alur: repo risalmr/policare, commit b5560fa (1 Des 2026), karya author repo tersebut.
// SEMUA angka dan temuan di bawah ini CONTOH, bukan data nyata rumah sakit mana pun. Ganti dengan data server saat T12.

const SIGNAL_CATEGORIES = [
  { id: 'all', label: 'Semua' },
  { id: 'demand', label: 'Permintaan Layanan' },
  { id: 'competitor', label: 'Kompetitor' },
  { id: 'community', label: 'Komunitas Digital' },
  { id: 'regulation', label: 'Regulasi & BPJS' },
];

const INITIAL_SIGNALS = [
  {
    id: 'SIG-01',
    title: 'Permintaan Telemedicine ANC Naik +24% YoY',
    category: 'demand',
    categoryLabel: 'Permintaan Layanan',
    source: 'Analisis Pencarian & Antrean Poli Obgyn',
    impact: 'Tinggi',
    potential: '200+ kunjungan/bln',
    detectedAt: '2 jam lalu',
    status: 'BARU',
    summary: 'Minat konsultasi ANC trimester 1-2 secara daring meningkat 38% di wilayah Makassar Timur. Pasien menginginkan konsultasi awal sebelum kunjungan fisik.',
    targetModule: 'simrsFollowUp',
    targetModuleLabel: 'Patient Relationship',
  },
  {
    id: 'SIG-02',
    title: 'RS Bunda Luncurkan Paket Wellness Pasca-Lahir',
    category: 'competitor',
    categoryLabel: 'Kompetitor',
    source: 'Pemantauan Publik & Media Sosial RS Makassar',
    impact: 'Tinggi',
    potential: 'Rp 15-25 jt/paket',
    detectedAt: 'Hari ini, 08:15',
    status: 'DITINJAU',
    summary: 'Kompetitor menawarkan paket kunjungan laktasi, pijat bayi, dan kontrol nifas terpadu dalam satu tarif. RSUD Daya dapat mengemas layanan serupa dengan poin loyalitas.',
    targetModule: 'studio',
    targetModuleLabel: 'Loyalty Program',
  },
  {
    id: 'SIG-03',
    title: 'Pertumbuhan Grup Parenting Makassar +45%',
    category: 'community',
    categoryLabel: 'Komunitas Digital',
    source: 'Pemantauan Komunitas & Forum Ibu Hamil',
    impact: 'Sedang',
    potential: '120+ anggota baru/bln',
    detectedAt: 'Kemarin, 16:40',
    status: 'BARU',
    summary: 'Diskusi mengenai persiapan persalinan BPJS dan jadwal imunisasi anak mendominasi forum lokal. Kanal Komunitas Pasien dapat dijadikan wadah edukasi resmi.',
    targetModule: 'community',
    targetModuleLabel: 'Komunitas Pasien',
  },
  {
    id: 'SIG-04',
    title: 'Pengetatan Verifikasi Rujukan Berjenjang FKTP',
    category: 'regulation',
    categoryLabel: 'Regulasi & BPJS',
    source: 'Update Kebijakan BPJS Kesehatan Cabang Makassar',
    impact: 'Tinggi',
    potential: 'Risiko rujukan turun 12%',
    detectedAt: '2 hari lalu',
    status: 'DITINDAKLANJUTI',
    summary: 'FKTP sekitar membutuhkan kepastian jadwal poli dan estimasi waktu tunggu agar rujukan balik pasien kronis tetap terarah ke RSUD Daya.',
    targetModule: 'promotion',
    targetModuleLabel: 'Promosi & Edukasi',
  },
];

const INITIAL_BENCHMARKS = [
  {
    id: 'RS-01',
    rank: 1,
    name: 'RSUD Daya Kota Makassar',
    segment: 'RSUD / Publik',
    isSelf: true,
    rating: 4.8,
    marketShare: 34,
    avgWaitMins: 28,
    loyaltyProgram: 'Policare Aktif',
    loyaltyStatus: 'active',
    strengths: ['Kapasitas layanan BPJS luas', 'Integrasi tindak lanjut WhatsApp SIMRS', 'Komunitas pasien ibu & anak aktif'],
    gap: 'Perlu mempercepat alur registrasi telemedicine ANC dan paket edukasi pasca-salin.',
  },
  {
    id: 'RS-02',
    rank: 2,
    name: 'RS Bunda Makassar',
    segment: 'RSIA / Swasta',
    isSelf: false,
    rating: 4.5,
    marketShare: 21,
    avgWaitMins: 22,
    loyaltyProgram: 'Membership Internal',
    loyaltyStatus: 'basic',
    strengths: ['Paket maternity & pasca-salin terstruktur', 'Waktu tunggu poli rawat jalan singkat'],
    gap: 'Jangkauan pasien rujukan FKTP BPJS lebih terbatas dibanding RSUD.',
  },
  {
    id: 'RS-03',
    rank: 3,
    name: 'RSIA Siti Fatimah',
    segment: 'RSIA / Publik',
    isSelf: false,
    rating: 4.2,
    marketShare: 16,
    avgWaitMins: 35,
    loyaltyProgram: 'Belum Ada',
    loyaltyStatus: 'none',
    strengths: ['Rujukan maternal-neonatal kuat di pusat kota'],
    gap: 'Belum memiliki kanal follow-up otomatis maupun program retensi digital.',
  },
  {
    id: 'RS-04',
    rank: 4,
    name: 'RS Awal Bros Makassar',
    segment: 'RS Umum / Swasta',
    isSelf: false,
    rating: 4.6,
    marketShare: 14,
    avgWaitMins: 20,
    loyaltyProgram: 'Aplikasi Mobile RS',
    loyaltyStatus: 'basic',
    strengths: ['Antrean digital terpadu dan layanan spesialis jantung/saraf'],
    gap: 'Segmen tarif non-BPJS lebih tinggi; peluang RSUD Daya di segmen BPJS & menengah.',
  },
  {
    id: 'RS-05',
    rank: 5,
    name: 'RS Siloam Makassar',
    segment: 'RS Umum / Swasta',
    isSelf: false,
    rating: 4.4,
    marketShare: 9,
    avgWaitMins: 24,
    loyaltyProgram: 'Poin Korporat',
    loyaltyStatus: 'basic',
    strengths: ['Layanan MCU korporat dan diagnostik cepat'],
    gap: 'Lokasi jauh dari koridor Makassar Timur & Maros.',
  },
  {
    id: 'RS-06',
    rank: 6,
    name: 'Klinik Utama Kartini',
    segment: 'Klinik / Swasta',
    isSelf: false,
    rating: 4.1,
    marketShare: 6,
    avgWaitMins: 18,
    loyaltyProgram: 'Belum Ada',
    loyaltyStatus: 'none',
    strengths: ['Akses cepat untuk pemeriksaan kehamilan rutin'],
    gap: 'Tidak memiliki layanan rawat inap dan persalinan komprehensif.',
  },
];

const INITIAL_RECOMMENDATIONS = [
  {
    id: 'REC-01',
    title: 'Aktifkan Jalur Konsultasi Pra-Kontrol ANC via WhatsApp',
    category: 'Layanan Klinis',
    impactEstimate: '+200 pasien baru/bulan',
    effort: 'Rendah',
    status: 'MENUNGGU',
    targetModule: 'simrsFollowUp',
    targetModuleLabel: 'Patient Relationship',
    rationale: 'Menjawab lonjakan +38% minat konsultasi ANC online sekaligus mengurangi antrean fisik di Poli Obgyn.',
  },
  {
    id: 'REC-02',
    title: 'Luncurkan Paket Retensi Ibu & Bayi 40 Hari (Poin Policare)',
    category: 'Loyalty Program',
    impactEstimate: '+18% retensi pasca-salin',
    effort: 'Sedang',
    status: 'DISETUJUI',
    targetModule: 'studio',
    targetModuleLabel: 'Loyalty Program',
    rationale: 'Menandingi paket wellness RS Bunda dengan insentif poin kontrol nifas & imunisasi dasar.',
  },
  {
    id: 'REC-03',
    title: 'Kampanye Edukasi Alur Rujukan FKTP Makassar Timur',
    category: 'Promosi & Edukasi',
    impactEstimate: '+120 rujukan aktif/kuartal',
    effort: 'Rendah',
    status: 'MENUNGGU',
    targetModule: 'promotion',
    targetModuleLabel: 'Promosi & Edukasi',
    rationale: 'Memberikan panduan jadwal dokter spesialis dan alur rujukan cepat kepada 18 puskesmas mitra.',
  },
];

const STATUS_BADGE = {
  BARU: { label: 'Sinyal Baru', cls: 'b' },
  DITINJAU: { label: 'Sedang Ditinjau', cls: 'a' },
  DITINDAKLANJUTI: { label: 'Ditindaklanjuti', cls: 'g' },
  MENUNGGU: { label: 'Menunggu Persetujuan', cls: 'a' },
  DISETUJUI: { label: 'Disetujui', cls: 'g' },
  DITOLAK: { label: 'Ditolak', cls: 'n' },
};

export default function MarketScreen({
  active,
  accessLevel = 'ADMIN',
  onLogActivity,
  showToast,
  onNavigateModule,
}) {
  const isReadOnly = accessLevel === 'VIEWER';

  const [subTab, setSubTab] = useState('signals'); // 'signals' | 'benchmarking' | 'actions'
  const [signals, setSignals] = useState(INITIAL_SIGNALS);
  const [signalCat, setSignalCat] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastUpdated] = useState('data contoh');

  const [segmentFilter, setSegmentFilter] = useState('all');
  const [sortBy, setSortBy] = useState('marketShare'); // 'marketShare' | 'rating' | 'avgWaitMins'
  const [selectedBenchmarkId, setSelectedBenchmarkId] = useState('RS-01');

  const [recommendations, setRecommendations] = useState(INITIAL_RECOMMENDATIONS);

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState('competitor');
  const [newSource, setNewSource] = useState('');
  const [newPotential, setNewPotential] = useState('');
  const [newSummary, setNewSummary] = useState('');

  useEffect(() => {
    if (!isAddModalOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setIsAddModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isAddModalOpen]);

  const filteredSignals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return signals.filter(s => {
      if (signalCat !== 'all' && s.category !== signalCat) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.summary.toLowerCase().includes(q) ||
        s.source.toLowerCase().includes(q)
      );
    });
  }, [signals, signalCat, searchQuery]);

  const filteredBenchmarks = useMemo(() => {
    const list = INITIAL_BENCHMARKS.filter(b => {
      if (segmentFilter === 'all') return true;
      if (segmentFilter === 'publik') return b.segment.includes('Publik');
      return b.segment.includes('Swasta');
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'avgWaitMins') return a.avgWaitMins - b.avgWaitMins;
      return b[sortBy] - a[sortBy];
    });
  }, [segmentFilter, sortBy]);

  const selectedBenchmark = useMemo(
    () => INITIAL_BENCHMARKS.find(b => b.id === selectedBenchmarkId) || INITIAL_BENCHMARKS[0],
    [selectedBenchmarkId]
  );

  const pendingSignalsCount = signals.filter(s => s.status !== 'DITINDAKLANJUTI').length;
  const pendingRecsCount = recommendations.filter(r => r.status === 'MENUNGGU').length;

  if (!active) return null;

  const handleRefreshInsights = () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    setTimeout(() => {
            setIsRefreshing(false);
      showToast?.('Belum ada sumber data', 'Isi layar ini masih data contoh, jadi tidak ada yang diperbarui.', 'info');
    }, 450);
  };

  const handleSignalStatus = (sig, nextStatus) => {
    setSignals(prev => prev.map(item => item.id === sig.id ? { ...item, status: nextStatus } : item));
    const statusLabel = STATUS_BADGE[nextStatus]?.label || nextStatus;
    onLogActivity?.({
      isSample: true,
      type: 'survey',
      module: 'Intelijen Pasar',
      sourceTab: 'market',
      title: `Sinyal Pasar (${statusLabel}): ${sig.title}`,
      description: `Status sinyal pasar dari "${sig.source}" diperbarui menjadi ${statusLabel}.`,
      target: sig.targetModuleLabel || 'Tim Pemasaran',
      channel: 'Intelijen Pasar',
    });
    showToast?.('Status Diperbarui', `"${sig.title}" ditandai ${statusLabel}.`, 'success');
  };

  const handleRecommendationDecision = (rec, nextStatus) => {
    setRecommendations(prev => prev.map(r => r.id === rec.id ? { ...r, status: nextStatus } : r));
    const isApproved = nextStatus === 'DISETUJUI';
    onLogActivity?.({
      isSample: true,
      type: 'survey',
      module: 'Intelijen Pasar',
      sourceTab: 'market',
      title: `${isApproved ? 'Rekomendasi Disetujui' : 'Rekomendasi Ditolak'}: ${rec.title}`,
      description: `${rec.rationale} (Estimasi: ${rec.impactEstimate}).`,
      target: rec.targetModuleLabel,
      channel: 'Keputusan Strategis',
    });
    showToast?.(
      isApproved ? 'Rekomendasi Disetujui' : 'Rekomendasi Ditolak',
      isApproved ? `Siap ditindaklanjuti di modul ${rec.targetModuleLabel}.` : `"${rec.title}" ditandai ditolak.`,
      isApproved ? 'success' : 'info'
    );
  };

  const handleAddSignalSubmit = (e) => {
    e.preventDefault();
    if (!newTitle.trim() || !newSummary.trim()) return;
    const catLabel = SIGNAL_CATEGORIES.find(c => c.id === newCategory)?.label || 'Kompetitor';
    const created = {
      id: 'SIG-' + Date.now().toString().slice(-4),
      title: newTitle.trim(),
      category: newCategory,
      categoryLabel: catLabel,
      source: newSource.trim() || 'Laporan Lapangan Internal',
      impact: 'Sedang',
      potential: newPotential.trim() || 'Perlu estimasi lanjut',
      detectedAt: 'Baru saja',
      status: 'BARU',
      summary: newSummary.trim(),
      targetModule: newCategory === 'community' ? 'community' : newCategory === 'demand' ? 'simrsFollowUp' : 'promotion',
      targetModuleLabel: newCategory === 'community' ? 'Komunitas Pasien' : newCategory === 'demand' ? 'Patient Relationship' : 'Promosi & Edukasi',
    };
    setSignals(prev => [created, ...prev]);
    onLogActivity?.({
      isSample: true,
      type: 'survey',
      module: 'Intelijen Pasar',
      sourceTab: 'market',
      title: `Sinyal Pasar Baru: ${created.title}`,
      description: created.summary,
      target: created.targetModuleLabel,
      channel: 'Input Manual',
    });
    showToast?.('Sinyal Dicatat', `"${created.title}" ditambahkan di layar ini, belum tersimpan ke server.`, 'success');
    setNewTitle('');
    setNewSource('');
    setNewPotential('');
    setNewSummary('');
    setIsAddModalOpen(false);
  };

  const SUB_TABS = [
    { id: 'signals', icon: 'newspaper', label: 'Sinyal & Tren Pasar', badge: pendingSignalsCount },
    { id: 'benchmarking', icon: 'leaderboard', label: 'Benchmarking Kompetitor', badge: INITIAL_BENCHMARKS.length },
    { id: 'actions', icon: 'fact_check', label: 'Rekomendasi Strategis', badge: pendingRecsCount },
  ];

  return (
    <div className="screen on" id="s-market">
      {/* Header */}
      <div className="ph">
        <div className="ph-text">
          <h2>Intelijen Pasar</h2>
          <p>Pemantauan sinyal pasar, posisi kompetitor Makassar, dan rekomendasi strategis layanan RSUD Daya · Pembaruan: {lastUpdated}</p>
        </div>
        <div className="ph-act" style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {!isReadOnly && (
            <button type="button" className="btn ghost" onClick={() => setIsAddModalOpen(true)}>
              <span className="ic s" aria-hidden="true">add</span> Catat Sinyal
            </button>
          )}
          <button type="button" className="btn pri" onClick={handleRefreshInsights} disabled={isRefreshing}>
            <span className="ic s" aria-hidden="true">{isRefreshing ? 'hourglass_empty' : 'refresh'}</span>
            {isRefreshing ? 'Memperbarui...' : 'Perbarui Insight'}
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="kstrip k4">
        <div className="kcard kg">
          <div className="kcard-ic"><span className="ic" aria-hidden="true">pie_chart</span></div>
          <div className="kcard-lbl">Pangsa Segmen</div>
          <div className="kcard-v">34<small>%</small></div>
          <div className="kcard-d up">Peringkat #1 di wilayah layanan</div>
        </div>
        <div className="kcard kb">
          <div className="kcard-ic"><span className="ic" aria-hidden="true">star</span></div>
          <div className="kcard-lbl">Skor Reputasi</div>
          <div className="kcard-v">4.8<small>/5</small></div>
          <div className="kcard-d up">Tertinggi dari {INITIAL_BENCHMARKS.length} faskes</div>
        </div>
        <div className="kcard">
          <div className="kcard-ic"><span className="ic" aria-hidden="true">business</span></div>
          <div className="kcard-lbl">Faskes Dipantau</div>
          <div className="kcard-v">{INITIAL_BENCHMARKS.length}</div>
          <div className="kcard-d fl">RSUD, RSIA, Swasta &amp; Klinik</div>
        </div>
        <div className="kcard ka">
          <div className="kcard-ic"><span className="ic" aria-hidden="true">bolt</span></div>
          <div className="kcard-lbl">Perlu Tindak Lanjut</div>
          <div className="kcard-v">{pendingSignalsCount + pendingRecsCount}</div>
          <div className="kcard-d fl">{pendingSignalsCount} sinyal · {pendingRecsCount} rekomendasi</div>
        </div>
      </div>

      {/* Sub-tab bar */}
      <div className="card" style={{ padding: '0 8px', marginBottom: '16px', display: 'flex', gap: '4px', overflowX: 'auto' }}>
        {SUB_TABS.map(tab => {
          const isOn = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '12px 14px',
                fontSize: '12.5px',
                fontWeight: isOn ? 600 : 500,
                color: isOn ? 'var(--blue)' : 'var(--t3)',
                background: 'none',
                border: 'none',
                borderBottom: isOn ? '2px solid var(--blue)' : '2px solid transparent',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              <span className="ic s" aria-hidden="true" style={{ fontSize: '15px' }}>{tab.icon}</span>
              {tab.label}
              {tab.badge > 0 && (
                <span className={`bdg ${isOn ? 'b' : 'n'}`} style={{ fontSize: '10.5px' }}>{tab.badge}</span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: SINYAL & TREN PASAR */}
      {subTab === 'signals' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div className="card" style={{ padding: '12px 16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {SIGNAL_CATEGORIES.map(cat => (
                  <button
                    key={cat.id}
                    type="button"
                    className={`btn sm ${signalCat === cat.id ? 'pri' : 'ghost'}`}
                    onClick={() => setSignalCat(cat.id)}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
              <div style={{ position: 'relative', minWidth: '220px', flex: '0 1 280px' }}>
                <span className="ic s" aria-hidden="true" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--t3)', fontSize: '16px' }}>search</span>
                <input
                  type="text"
                  className="inp"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Cari sinyal, sumber, layanan..."
                  style={{ paddingLeft: '32px', fontSize: '12px' }}
                />
              </div>
            </div>
          </div>

          {filteredSignals.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-icon"><span className="ic" aria-hidden="true">search_off</span></div>
              <h4>Tidak ada sinyal pasar yang cocok</h4>
              <p>Ubah filter kategori atau kata kunci pencarian.</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {filteredSignals.map(sig => {
                const st = STATUS_BADGE[sig.status] || STATUS_BADGE.BARU;
                return (
                  <div key={sig.id} className="card" style={{ display: 'flex', gap: '14px', alignItems: 'flex-start', flexWrap: 'wrap' }}>
                    <div style={{ flex: 1, minWidth: '240px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '4px' }}>
                        <span style={{ fontSize: '14px', fontWeight: 700, color: 'var(--t1)' }}>{sig.title}</span>
                        <span className="bdg n">{sig.categoryLabel}</span>
                        <span className={`bdg ${st.cls}`}>{st.label}</span>
                      </div>
                      <div style={{ fontSize: '12.5px', color: 'var(--t2)', lineHeight: 1.55, marginBottom: '8px' }}>
                        {sig.summary}
                      </div>
                      <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', fontSize: '11.5px', color: 'var(--t3)' }}>
                        <span><strong>Sumber:</strong> {sig.source}</span>
                        <span><strong>Estimasi:</strong> {sig.potential}</span>
                        <span><strong>Terdeteksi:</strong> {sig.detectedAt}</span>
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', alignItems: 'flex-end', flexShrink: 0 }}>
                      {!isReadOnly && sig.status !== 'DITINDAKLANJUTI' && (
                        <button
                          type="button"
                          className="btn pri sm"
                          onClick={() => handleSignalStatus(sig, 'DITINDAKLANJUTI')}
                        >
                          <span className="ic s" aria-hidden="true">check_circle</span> Tandai Ditindaklanjuti
                        </button>
                      )}
                      {!isReadOnly && sig.status === 'BARU' && (
                        <button
                          type="button"
                          className="btn ghost sm"
                          onClick={() => handleSignalStatus(sig, 'DITINJAU')}
                        >
                          Tinjau
                        </button>
                      )}
                      {sig.targetModule && onNavigateModule && (
                        <button
                          type="button"
                          className="btn ghost sm"
                          onClick={() => onNavigateModule(sig.targetModule)}
                        >
                          Buka {sig.targetModuleLabel} <span className="ic s" aria-hidden="true">arrow_forward</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: BENCHMARKING KOMPETITOR */}
      {subTab === 'benchmarking' && (
        <div className="g21">
          <div className="card">
            <div className="card-hd" style={{ flexWrap: 'wrap', gap: '10px' }}>
              <div className="card-hd-l">
                <div className="card-title">Perbandingan Faskes Makassar</div>
                <div className="card-sub">Klik baris untuk melihat detail kekuatan &amp; celah peluang</div>
              </div>
              <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                <select
                  className="inp"
                  aria-label="Filter segmen faskes"
                  value={segmentFilter}
                  onChange={e => setSegmentFilter(e.target.value)}
                  style={{ fontSize: '12px', padding: '5px 10px', width: 'auto' }}
                >
                  <option value="all">Semua Segmen</option>
                  <option value="publik">RSUD / Publik</option>
                  <option value="swasta">RSIA / Swasta</option>
                </select>
                <select
                  className="inp"
                  aria-label="Urutkan benchmarking"
                  value={sortBy}
                  onChange={e => setSortBy(e.target.value)}
                  style={{ fontSize: '12px', padding: '5px 10px', width: 'auto' }}
                >
                  <option value="marketShare">Urutkan: Pangsa Pasar</option>
                  <option value="rating">Urutkan: Rating</option>
                  <option value="avgWaitMins">Urutkan: Waktu Tunggu Tercepat</option>
                </select>
              </div>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Faskes</th>
                    <th>Segmen</th>
                    <th>Rating</th>
                    <th>Pangsa</th>
                    <th>Waktu Tunggu</th>
                    <th>Program Loyalitas</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredBenchmarks.map(b => {
                    const isSel = selectedBenchmark.id === b.id;
                    return (
                      <tr
                        key={b.id}
                        onClick={() => setSelectedBenchmarkId(b.id)}
                        style={{
                          cursor: 'pointer',
                          background: isSel ? 'var(--blue-s)' : undefined,
                        }}
                      >
                        <td>
                          <div className="td1" style={{ color: b.isSelf ? 'var(--blue)' : 'var(--t1)' }}>
                            {b.isSelf ? '★ ' : ''}{b.name}
                          </div>
                        </td>
                        <td style={{ fontSize: '12px', color: 'var(--t3)' }}>{b.segment}</td>
                        <td style={{ fontWeight: 700, color: b.rating >= 4.5 ? 'var(--green)' : 'var(--amber)' }}>
                          {b.rating.toFixed(1)}
                        </td>
                        <td style={{ fontWeight: 600 }}>{b.marketShare}%</td>
                        <td style={{ fontSize: '12px', color: 'var(--t2)' }}>{b.avgWaitMins} mnt</td>
                        <td>
                          <span className={`bdg ${b.loyaltyStatus === 'active' ? 'b' : b.loyaltyStatus === 'basic' ? 'a' : 'n'}`}>
                            {b.loyaltyProgram}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Detail Panel */}
          <div className="card">
            <div className="card-hd">
              <div className="card-hd-l">
                <div className="card-title">{selectedBenchmark.name}</div>
                <div className="card-sub">{selectedBenchmark.segment} · Rating {selectedBenchmark.rating}/5</div>
              </div>
              {selectedBenchmark.isSelf && <span className="bdg b">RS Kami</span>}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <div style={{ padding: '10px 12px', borderRadius: 'var(--r8)', background: 'var(--srf2)', border: '1px solid var(--line)' }}>
                  <div style={{ fontSize: '11px', color: 'var(--t3)', fontWeight: 600 }}>Pangsa Segmen</div>
                  <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--t1)' }}>{selectedBenchmark.marketShare}%</div>
                </div>
                <div style={{ padding: '10px 12px', borderRadius: 'var(--r8)', background: 'var(--srf2)', border: '1px solid var(--line)' }}>
                  <div style={{ fontSize: '11px', color: 'var(--t3)', fontWeight: 600 }}>Rata-rata Tunggu</div>
                  <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--t1)' }}>{selectedBenchmark.avgWaitMins} mnt</div>
                </div>
              </div>

              <div>
                <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--t1)', marginBottom: '6px' }}>Keunggulan Utama</div>
                <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '12.5px', color: 'var(--t2)', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  {selectedBenchmark.strengths.map((s, idx) => <li key={idx}>{s}</li>)}
                </ul>
              </div>

              <div style={{ padding: '10px 12px', borderRadius: 'var(--r8)', background: 'var(--amber-s)', border: '1px solid var(--amber-m)' }}>
                <div style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--amber)', marginBottom: '3px' }}>
                  {selectedBenchmark.isSelf ? 'Prioritas Perbaikan Internal' : 'Celah Peluang bagi RSUD Daya'}
                </div>
                <div style={{ fontSize: '12px', color: 'var(--t2)', lineHeight: 1.5 }}>{selectedBenchmark.gap}</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: REKOMENDASI STRATEGIS */}
      {subTab === 'actions' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {recommendations.map(rec => {
            const st = STATUS_BADGE[rec.status] || STATUS_BADGE.MENUNGGU;
            return (
              <div key={rec.id} className="card" style={{ display: 'flex', gap: '14px', alignItems: 'flex-start', flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: '240px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '4px' }}>
                    <span style={{ fontSize: '14px', fontWeight: 700, color: 'var(--t1)' }}>{rec.title}</span>
                    <span className="bdg n">{rec.category}</span>
                    <span className={`bdg ${st.cls}`}>{st.label}</span>
                  </div>
                  <div style={{ fontSize: '12.5px', color: 'var(--t2)', lineHeight: 1.55, marginBottom: '8px' }}>
                    {rec.rationale}
                  </div>
                  <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', fontSize: '11.5px', color: 'var(--t3)' }}>
                    <span><strong>Estimasi Dampak:</strong> {rec.impactEstimate}</span>
                    <span><strong>Upaya:</strong> {rec.effort}</span>
                    <span><strong>Modul Eksekusi:</strong> {rec.targetModuleLabel}</span>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', flexShrink: 0 }}>
                  {!isReadOnly && rec.status === 'MENUNGGU' && (
                    <>
                      <button
                        type="button"
                        className="btn ghost sm"
                        onClick={() => handleRecommendationDecision(rec, 'DITOLAK')}
                      >
                        Tolak
                      </button>
                      <button
                        type="button"
                        className="btn pri sm"
                        onClick={() => handleRecommendationDecision(rec, 'DISETUJUI')}
                      >
                        <span className="ic s" aria-hidden="true">check</span> Setujui
                      </button>
                    </>
                  )}
                  {onNavigateModule && (
                    <button
                      type="button"
                      className="btn ghost sm"
                      onClick={() => onNavigateModule(rec.targetModule)}
                    >
                      Buka {rec.targetModuleLabel} <span className="ic s" aria-hidden="true">arrow_forward</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* MODAL CATAT SINYAL BARU */}
      {isAddModalOpen && (
        <div className="modal-overlay" onClick={e => e.target.classList.contains('modal-overlay') && setIsAddModalOpen(false)}>
          <div className="modal-box" style={{ width: '520px' }}>
            <div className="modal-hd">
              <div className="modal-hd-icon" style={{ background: 'var(--blue-s)' }}>
                <span className="ic" aria-hidden="true" style={{ color: 'var(--blue)' }}>insights</span>
              </div>
              <div>
                <div className="modal-title">Catat Sinyal Pasar Baru</div>
                <div className="modal-sub">Tambahkan temuan lapangan, kompetitor, atau regulasi</div>
              </div>
              <button type="button" className="modal-close" onClick={() => setIsAddModalOpen(false)} aria-label="Tutup modal">
                <span className="ic s" aria-hidden="true">close</span>
              </button>
            </div>
            <form onSubmit={handleAddSignalSubmit} style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label htmlFor="sig-title" style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '4px' }}>Judul Temuan</label>
                <input id="sig-title" type="text" className="inp" required value={newTitle} onChange={e => setNewTitle(e.target.value)} placeholder="Contoh: Klinik X buka layanan poli sore" />
              </div>
              <div className="g2" style={{ marginBottom: 0 }}>
                <div>
                  <label htmlFor="sig-cat" style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '4px' }}>Kategori</label>
                  <select id="sig-cat" className="inp" value={newCategory} onChange={e => setNewCategory(e.target.value)}>
                    {SIGNAL_CATEGORIES.filter(c => c.id !== 'all').map(c => (
                      <option key={c.id} value={c.id}>{c.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="sig-pot" style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '4px' }}>Estimasi Dampak</label>
                  <input id="sig-pot" type="text" className="inp" value={newPotential} onChange={e => setNewPotential(e.target.value)} placeholder="Contoh: +80 pasien/bln" />
                </div>
              </div>
              <div>
                <label htmlFor="sig-src" style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '4px' }}>Sumber Informasi</label>
                <input id="sig-src" type="text" className="inp" value={newSource} onChange={e => setNewSource(e.target.value)} placeholder="Contoh: Survei FKTP / Media Sosial" />
              </div>
              <div>
                <label htmlFor="sig-sum" style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '4px' }}>Ringkasan &amp; Catatan</label>
                <textarea id="sig-sum" className="inp" rows={3} required value={newSummary} onChange={e => setNewSummary(e.target.value)} placeholder="Jelaskan konteks temuan dan peluang bagi RSUD Daya..." />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
                <button type="button" className="btn ghost" onClick={() => setIsAddModalOpen(false)}>Batal</button>
                <button type="submit" className="btn pri">Simpan Sinyal</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
