import { useEffect, useState } from 'react';
import { PolicareApi } from '../services/policareApi';

const STORAGE_KEY = 'policare_external_widget_config_v1';

const DEFAULT_WIDGET_CONFIG = {
  botName: 'Policare AI',
  subtitle: 'RSUD Daya Kota Makassar',
  greeting: 'Halo! Ada yang bisa kami bantu seputar jadwal dokter, tarif layanan, atau antrean?',
  buttonLabel: 'Tanya Policare AI',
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

function loadLocalConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? { ...DEFAULT_WIDGET_CONFIG, ...JSON.parse(raw) } : DEFAULT_WIDGET_CONFIG;
  } catch {
    return DEFAULT_WIDGET_CONFIG;
  }
}

export default function WebsitePublikScreen({ active, accessLevel = 'ADMIN', showToast, onLogActivity }) {
  const isReadOnly = accessLevel === 'VIEWER';
  const [config, setConfig] = useState(loadLocalConfig);
  const [saving, setSaving] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(true);
  const [previewInput, setPreviewInput] = useState('');
  const [previewMessages, setPreviewMessages] = useState([]);

  useEffect(() => {
    if (!active) return;
    PolicareApi.getPublicSiteConfig().then((res) => {
      if (res?.success && res?.data) {
        setConfig({ ...DEFAULT_WIDGET_CONFIG, ...res.data });
      }
    });
  }, [active]);

  if (!active) return null;

  const handleSave = async () => {
    if (isReadOnly) return;
    setSaving(true);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch {}
    await PolicareApi.savePublicSiteConfig(config);
    setSaving(false);
    showToast?.('Widget Chatbot Disimpan', 'Pengaturan widget chatbot website eksternal berhasil diperbarui.', 'success');
    onLogActivity?.({
      type: 'outreach',
      module: 'Chatbot Website Eksternal',
      sourceTab: 'publicSite',
      title: 'Pembaruan Konfigurasi Widget Chatbot',
      description: `Bot "${config.botName}", posisi ${config.position === 'right' ? 'Kanan Bawah' : 'Kiri Bawah'}, warna ${config.accentColor}.`,
      target: 'Website Eksternal RS',
      channel: 'Embed Widget',
    });
  };

  const handlePreviewSend = async (textToSend) => {
    const q = (textToSend ?? previewInput).trim();
    if (!q) return;
    if (!textToSend) setPreviewInput('');
    setPreviewMessages((prev) => [...prev, { sender: 'user', text: q }]);
    const res = await PolicareApi.chatPolicareAi(q, { activeTab: 'embed' });
    const reply = res?.data?.reply || `Terima kasih telah bertanya mengenai "${q}".`;
    setPreviewMessages((prev) => [...prev, { sender: 'bot', text: reply }]);
  };

  const embedCode = `<script src="http://localhost:3000/embed/policare-chat.js" defer></script>`;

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
              showToast?.('Reset Selesai', 'Pengaturan widget dikembalikan ke default.', 'info');
            }}
          >
            <span className="ic s" aria-hidden="true">restart_alt</span> Reset Default
          </button>
          <button type="button" className="btn pri sm" onClick={handleSave} disabled={isReadOnly || saving}>
            <span className="ic s" aria-hidden="true">save</span> {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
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
                  quickPrompts: e.target.value.split('\n').filter((line) => line.trim() !== ''),
                }))
              }
            />
          </div>

          <div className="card">
            <div className="card-hd">
              <div className="card-hd-l">
                <div className="card-title">4. Kode Embed Website Eksternal</div>
                <div className="card-sub">Tempelkan sebelum &lt;/body&gt; pada website resmi RS</div>
              </div>
              <button
                type="button"
                className="btn ghost xs"
                onClick={() => {
                  navigator.clipboard?.writeText(embedCode);
                  showToast?.('Kode Disalin', 'Script embed widget berhasil disalin ke clipboard.', 'success');
                }}
              >
                <span className="ic s" aria-hidden="true">content_copy</span> Salin Kode
              </button>
            </div>
            <pre style={{ margin: 0, padding: '10px 12px', background: '#0F172A', color: '#E2E8F0', borderRadius: '8px', fontSize: '11.5px', overflowX: 'auto' }}>
              {embedCode}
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
                  {(config.quickPrompts || []).length > 0 && previewMessages.length === 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                      {config.quickPrompts.map((q, i) => (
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
