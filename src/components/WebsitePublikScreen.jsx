import { useState } from 'react';

/**
 * Chatbot Website Eksternal: rancangan widget chatbot untuk website resmi RS.
 * Asal: versi author di GitHub (commit e8c34fc). MASIH CONTOH TAMPILAN: belum ada server yang menyimpan
 * pengaturan, menjawab pertanyaan, atau menyediakan berkas widget. Karena itu layar ini sengaja tidak
 * memanggil server, supaya tidak ada pesan "tersimpan" yang tidak benar. Disambungkan saat T15.
 */

const DEFAULT_WIDGET_CONFIG = {
  botName: 'Sinteta AI',
  subtitle: 'RSUD Daya Kota Makassar',
  greeting: 'Halo! Ada yang bisa kami bantu seputar jadwal dokter, tarif layanan, atau antrean?',
  buttonLabel: 'Tanya Sinteta AI',
  accentColor: '#1D4ED8',
  position: 'right', // 'right' | 'left'
  quickPrompts: [
    'Jadwal dokter spesialis hari ini?',
    'Berapa tarif konsultasi & lab darah?',
    'Bagaimana alur rujukan BPJS?',
  ],
};

const ACCENT_PRESETS = [
  { label: 'Biru Medis', hex: '#1D4ED8' },
  { label: 'Teal Klinis', hex: '#0F766E' },
  { label: 'Hijau RS', hex: '#059669' },
  { label: 'Biru Langit', hex: '#0284C7' },
];

// Jawaban pratinjau. Tidak memuat tarif atau jadwal, supaya tidak dikira informasi resmi rumah sakit.
const PREVIEW_REPLY = '[Contoh jawaban] AI belum tersambung. Nanti jawaban di sini diambil dari dokumen publik yang sudah disetujui rumah sakit.';

// Contoh bentuk kode pemasangan; berkasnya belum tersedia, jadi belum bisa disalin.
const EMBED_CODE = '<script src="https://ALAMAT-SERVER-POLICARE/embed/policare-chat.js" defer></script>';

export default function WebsitePublikScreen({ active, accessLevel = 'VIEWER', showToast, onLogActivity }) {
  const isReadOnly = accessLevel === 'VIEWER';
  const [config, setConfig] = useState(DEFAULT_WIDGET_CONFIG);
  const [previewOpen, setPreviewOpen] = useState(true);
  const [previewInput, setPreviewInput] = useState('');
  const [previewMessages, setPreviewMessages] = useState([]);

  if (!active) return null;

  // Baris kosong baru dibuang di sini, supaya Enter tetap bisa menambah baris di kotak isian.
  const quickPrompts = config.quickPrompts.map((line) => line.trim()).filter(Boolean);

  // Belum ada tempat menyimpan di server: katakan apa adanya, dan beri label Contoh di Riwayat.
  const handleSave = () => {
    if (isReadOnly) return;
    showToast?.('Contoh, belum tersimpan', 'Pengaturan widget hanya berlaku di halaman ini sampai dimuat ulang.', 'info');
    onLogActivity?.({
      isSample: true,
      type: 'outreach',
      module: 'Chatbot Website Eksternal',
      sourceTab: 'publicSite',
      title: 'Mencoba pengaturan widget chatbot (belum tersimpan)',
      description: `Bot "${config.botName}", posisi ${config.position === 'right' ? 'Kanan Bawah' : 'Kiri Bawah'}, warna ${config.accentColor}.`,
      target: 'Belum terpasang di website',
      channel: 'Contoh tampilan',
    });
  };

  const handlePreviewSend = (textToSend) => {
    const q = (textToSend ?? previewInput).trim();
    if (!q) return;
    if (!textToSend) setPreviewInput('');
    setPreviewMessages((prev) => [...prev, { sender: 'user', text: q }, { sender: 'bot', text: PREVIEW_REPLY }]);
  };

  return (
    <div className="screen on" id="s-public-site">
      <div className="ph">
        <div className="ph-text">
          <h2>Chatbot Website Eksternal</h2>
          <p>Atur tampilan, sapaan, pertanyaan cepat, dan kode embed widget chatbot untuk dipasang di website resmi rumah sakit.</p>
        </div>
        <div className="ph-act">
          <button
            type="button"
            className="btn ghost sm"
            disabled={isReadOnly}
            onClick={() => {
              setConfig(DEFAULT_WIDGET_CONFIG);
              showToast?.('Reset Selesai', 'Pengaturan widget dikembalikan ke awal.', 'info');
            }}
          >
            <span className="ic s" aria-hidden="true">restart_alt</span> Reset Default
          </button>
          <button type="button" className="btn pri sm" onClick={handleSave} disabled={isReadOnly}>
            <span className="ic s" aria-hidden="true">save</span> Simpan Pengaturan
          </button>
        </div>
      </div>

      <div className="g21">
        {/* KIRI: PENGATURAN WIDGET */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div className="card">
            <div className="card-hd">
              <div className="card-hd-l">
                <div className="card-title">1. Identitas &amp; Sapaan Bot</div>
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Nama Bot</label>
                  <input
                    className="inp"
                    value={config.botName}
                    disabled={isReadOnly}
                    onChange={(e) => setConfig((prev) => ({ ...prev, botName: e.target.value }))}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Subjudul / Nama RS</label>
                  <input
                    className="inp"
                    value={config.subtitle}
                    disabled={isReadOnly}
                    onChange={(e) => setConfig((prev) => ({ ...prev, subtitle: e.target.value }))}
                  />
                </div>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Pesan Sambutan Awal</label>
                <textarea
                  className="inp"
                  rows={2}
                  value={config.greeting}
                  disabled={isReadOnly}
                  onChange={(e) => setConfig((prev) => ({ ...prev, greeting: e.target.value }))}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Label Tombol Mengambang</label>
                <input
                  className="inp"
                  value={config.buttonLabel}
                  disabled={isReadOnly}
                  onChange={(e) => setConfig((prev) => ({ ...prev, buttonLabel: e.target.value }))}
                />
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-hd">
              <div className="card-hd-l">
                <div className="card-title">2. Tampilan &amp; Posisi Widget</div>
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--t2)', marginBottom: '6px' }}>Warna Aksen</div>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  {ACCENT_PRESETS.map((p) => (
                    <button
                      key={p.hex}
                      type="button"
                      disabled={isReadOnly}
                      onClick={() => setConfig((prev) => ({ ...prev, accentColor: p.hex }))}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '5px 10px',
                        borderRadius: '6px',
                        fontSize: '11.5px',
                        fontWeight: 600,
                        border: config.accentColor === p.hex ? `2px solid ${p.hex}` : '1px solid var(--line)',
                        background: '#FFFFFF',
                        cursor: 'pointer',
                      }}
                    >
                      <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: p.hex }} />
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>Posisi di Website</label>
                <select
                  className="inp"
                  value={config.position}
                  disabled={isReadOnly}
                  onChange={(e) => setConfig((prev) => ({ ...prev, position: e.target.value }))}
                >
                  <option value="right">Kanan Bawah</option>
                  <option value="left">Kiri Bawah</option>
                </select>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-hd">
              <div className="card-hd-l">
                <div className="card-title">3. Pertanyaan Cepat (Quick Prompts)</div>
                <div className="card-sub">Satu pertanyaan per baris, tampil sebagai tombol cepat di widget</div>
              </div>
            </div>
            <textarea
              className="inp"
              rows={3}
              disabled={isReadOnly}
              value={(config.quickPrompts || []).join('\n')}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  quickPrompts: e.target.value.split('\n'),
                }))
              }
            />
          </div>

          <div className="card">
            <div className="card-hd">
              <div className="card-hd-l">
                <div className="card-title">4. Kode Embed Website Eksternal</div>
                <div className="card-sub">Belum bisa dipasang: berkas widget belum tersedia di server</div>
              </div>
              <button type="button" className="btn ghost xs" disabled title="Kode belum bisa dipakai">
                <span className="ic s" aria-hidden="true">content_copy</span> Belum tersedia
              </button>
            </div>
            <pre style={{ margin: 0, padding: '10px 12px', background: '#0F172A', color: '#E2E8F0', borderRadius: '8px', fontSize: '11.5px', overflowX: 'auto' }}>
              {EMBED_CODE}
            </pre>
          </div>
        </div>

        {/* KANAN: LIVE PREVIEW WIDGET */}
        <div className="card" style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--t1)' }}>Pratinjau Widget di Website RS</div>
            <button type="button" className="btn ghost xs" onClick={() => setPreviewOpen((v) => !v)}>
              {previewOpen ? 'Tutup Jendela' : 'Buka Jendela'}
            </button>
          </div>

          <div style={{
            position: 'relative',
            minHeight: '460px',
            background: '#F1F5F9',
            border: '1px solid var(--line)',
            borderRadius: '10px',
            padding: '16px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'flex-end',
            alignItems: config.position === 'left' ? 'flex-start' : 'flex-end',
            gap: '10px',
          }}>
            <div style={{ position: 'absolute', top: '14px', left: '14px', fontSize: '11px', color: '#94A3B8', fontWeight: 600 }}>
              Simulasi Halaman Website Eksternal RS
            </div>

            {previewOpen && (
              <div style={{
                width: '100%',
                maxWidth: '330px',
                background: '#FFFFFF',
                border: '1px solid #E2E8F0',
                borderRadius: '12px',
                boxShadow: '0 8px 24px rgba(15, 23, 42, 0.12)',
                overflow: 'hidden',
              }}>
                <div style={{ background: config.accentColor, color: '#FFFFFF', padding: '12px 14px' }}>
                  <div style={{ fontSize: '13.5px', fontWeight: 700 }}>{config.botName}</div>
                  <div style={{ fontSize: '11px', opacity: 0.9 }}>{config.subtitle}</div>
                </div>

                <div style={{ padding: '12px', height: '210px', overflowY: 'auto', background: '#F8FAFC', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ alignSelf: 'flex-start', background: '#FFFFFF', border: '1px solid #E2E8F0', color: '#0F172A', padding: '8px 10px', borderRadius: '8px', fontSize: '12px', maxWidth: '88%' }}>
                    {config.greeting}
                  </div>
                  {quickPrompts.length > 0 && previewMessages.length === 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                      {quickPrompts.map((q, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => handlePreviewSend(q)}
                          style={{ fontSize: '11px', padding: '4px 8px', borderRadius: '999px', border: `1px solid ${config.accentColor}`, background: '#FFFFFF', color: config.accentColor, cursor: 'pointer' }}
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  )}
                  {previewMessages.map((m, i) => (
                    <div
                      key={i}
                      style={{
                        alignSelf: m.sender === 'user' ? 'flex-end' : 'flex-start',
                        background: m.sender === 'user' ? config.accentColor : '#FFFFFF',
                        color: m.sender === 'user' ? '#FFFFFF' : '#0F172A',
                        border: m.sender === 'user' ? 'none' : '1px solid #E2E8F0',
                        padding: '8px 10px',
                        borderRadius: '8px',
                        fontSize: '12px',
                        maxWidth: '88%',
                      }}
                    >
                      {m.text}
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handlePreviewSend();
                  }}
                  style={{ display: 'flex', gap: '6px', padding: '8px', borderTop: '1px solid #E2E8F0', background: '#FFFFFF' }}
                >
                  <input
                    value={previewInput}
                    onChange={(e) => setPreviewInput(e.target.value)}
                    placeholder="Ketik pertanyaan..."
                    style={{ flex: 1, border: '1px solid #CBD5E1', borderRadius: '6px', padding: '6px 10px', fontSize: '12px', outline: 'none' }}
                  />
                  <button
                    type="submit"
                    style={{ background: config.accentColor, color: '#FFFFFF', border: 'none', borderRadius: '6px', padding: '6px 12px', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}
                  >
                    Kirim
                  </button>
                </form>
              </div>
            )}

            <button
              type="button"
              onClick={() => setPreviewOpen((v) => !v)}
              style={{
                background: config.accentColor,
                color: '#FFFFFF',
                border: 'none',
                borderRadius: '999px',
                padding: '10px 16px',
                fontSize: '12.5px',
                fontWeight: 600,
                cursor: 'pointer',
                boxShadow: '0 4px 12px rgba(15, 23, 42, 0.16)',
              }}
            >
              {config.buttonLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
