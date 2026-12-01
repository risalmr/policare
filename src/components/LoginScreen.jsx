import { useState } from 'react';
import { PolicareApi } from '../services/policareApi';

const ROLE_OPTIONS = [
  { id: 'humas', label: 'Yanmas / Humas & Pengaduan', unit: 'Yanmas / Humas & Pengaduan' },
  { id: 'promkes', label: 'Promkes & Pemasaran', unit: 'Promkes & Pemasaran' },
  { id: 'mutu', label: 'Komite Mutu & Keselamatan (KMKP)', unit: 'Komite Mutu & Keselamatan' },
  { id: 'superadmin', label: 'Instalasi IT & SIMRS', unit: 'Instalasi IT & SIMRS' },
  { id: 'direktur', label: 'Direksi / Pimpinan RS', unit: 'Direksi & Pimpinan RS' },
];

const DEMO_ACCOUNTS = [
  { label: 'Humas', email: 'fajar.humas@rsuddaya.makassar.go.id' },
  { label: 'Promkes', email: 'promkes@rsuddaya.makassar.go.id' },
  { label: 'Komite Mutu', email: 'mutu@rsuddaya.makassar.go.id' },
  { label: 'Super Admin', email: 'ilham.it@rsuddaya.makassar.go.id' },
  { label: 'Direktur', email: 'direktur@rsuddaya.makassar.go.id' },
];

const inputStyle = {
  width: '100%',
  padding: '10px 12px',
  fontSize: '13.5px',
  border: '1px solid #CBD5E1',
  borderRadius: '8px',
  color: '#0F172A',
  background: '#FFFFFF',
  boxSizing: 'border-box',
  outline: 'none',
};

const labelStyle = {
  display: 'block',
  fontSize: '12px',
  fontWeight: 600,
  color: '#334155',
  marginBottom: '6px',
};

export default function LoginScreen({ onLoginSuccess }) {
  const [mode, setMode] = useState('signin'); // 'signin' | 'signup'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [roleId, setRoleId] = useState('humas');
  const [showPassword, setShowPassword] = useState(false);
  const [showDemoList, setShowDemoList] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError('');
    setPassword('');
    setShowPassword(false);
  };

  const handleSignIn = async (e) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Masukkan email dan kata sandi Anda.');
      return;
    }

    setLoading(true);
    const res = await PolicareApi.login(email, password);
    setLoading(false);

    if (res.success && res.data?.user) {
      onLoginSuccess(res.data.user);
    } else {
      setError(res.message || 'Email atau kata sandi tidak sesuai.');
    }
  };

  const handleSignUp = async (e) => {
    e.preventDefault();
    setError('');
    if (!name.trim()) {
      setError('Nama lengkap wajib diisi.');
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      setError('Masukkan alamat email staf yang valid.');
      return;
    }
    if (password.length < 6) {
      setError('Kata sandi minimal 6 karakter.');
      return;
    }

    const selectedRole = ROLE_OPTIONS.find((r) => r.id === roleId) || ROLE_OPTIONS[0];
    setLoading(true);
    const res = await PolicareApi.register({
      name: name.trim(),
      email: email.trim(),
      password,
      roleId: selectedRole.id,
      unit: selectedRole.unit,
    });
    setLoading(false);

    if (res.success && res.data?.user) {
      onLoginSuccess(res.data.user);
    } else {
      setError(res.message || 'Pendaftaran gagal. Silakan coba lagi.');
    }
  };

  const handleQuickDemoLogin = async (demoEmail) => {
    setError('');
    setLoading(true);
    const res = await PolicareApi.login(demoEmail, 'policare123');
    setLoading(false);
    if (res.success && res.data?.user) {
      onLoginSuccess(res.data.user);
    } else {
      setError(res.message || 'Gagal masuk ke akun demo.');
    }
  };

  return (
    <div style={{
      minHeight: '100vh',
      background: '#F8FAFC',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '20px',
    }}>
      <div style={{
        width: '100%',
        maxWidth: '410px',
        background: '#FFFFFF',
        border: '1px solid #E2E8F0',
        borderRadius: '12px',
        padding: '28px',
        boxShadow: '0 1px 3px rgba(15, 23, 42, 0.06)',
      }}>
        {/* Brand Header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '20px' }}>
          <div style={{
            width: '36px',
            height: '36px',
            borderRadius: '8px',
            background: '#1D4ED8',
            color: '#FFFFFF',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}>
            <span className="ic" aria-hidden="true">local_hospital</span>
          </div>
          <div>
            <div style={{ fontSize: '16px', fontWeight: 700, color: '#0F172A', lineHeight: 1.2 }}>
              POLICARE
            </div>
            <div style={{ fontSize: '12px', color: '#64748B' }}>
              RSUD Daya Kota Makassar
            </div>
          </div>
        </div>

        {/* Mode Switcher: Masuk | Daftar Akun */}
        <div role="tablist" aria-label="Pilih mode autentikasi" style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: '4px',
          background: '#F1F5F9',
          padding: '4px',
          borderRadius: '8px',
          marginBottom: '20px',
        }}>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signin'}
            onClick={() => switchMode('signin')}
            style={{
              padding: '8px 12px',
              fontSize: '13px',
              fontWeight: 600,
              borderRadius: '6px',
              border: 'none',
              cursor: 'pointer',
              background: mode === 'signin' ? '#FFFFFF' : 'transparent',
              color: mode === 'signin' ? '#0F172A' : '#64748B',
              boxShadow: mode === 'signin' ? '0 1px 2px rgba(15, 23, 42, 0.06)' : 'none',
            }}
          >
            Masuk
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signup'}
            onClick={() => switchMode('signup')}
            style={{
              padding: '8px 12px',
              fontSize: '13px',
              fontWeight: 600,
              borderRadius: '6px',
              border: 'none',
              cursor: 'pointer',
              background: mode === 'signup' ? '#FFFFFF' : 'transparent',
              color: mode === 'signup' ? '#0F172A' : '#64748B',
              boxShadow: mode === 'signup' ? '0 1px 2px rgba(15, 23, 42, 0.06)' : 'none',
            }}
          >
            Daftar Akun
          </button>
        </div>

        {error && (
          <div role="alert" style={{
            background: '#FEF2F2',
            border: '1px solid #FECACA',
            color: '#B91C1C',
            fontSize: '12.5px',
            padding: '10px 12px',
            borderRadius: '8px',
            marginBottom: '14px',
          }}>
            {error}
          </div>
        )}

        {mode === 'signin' ? (
          <form onSubmit={handleSignIn} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div>
              <label htmlFor="signin-email" style={labelStyle}>Email Staf</label>
              <input
                id="signin-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@rsuddaya.makassar.go.id"
                autoComplete="email"
                autoFocus
                style={inputStyle}
              />
            </div>

            <div>
              <label htmlFor="signin-password" style={labelStyle}>Kata Sandi</label>
              <div style={{ position: 'relative' }}>
                <input
                  id="signin-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan kata sandi"
                  autoComplete="current-password"
                  style={{ ...inputStyle, paddingRight: '40px' }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                  style={{
                    position: 'absolute',
                    right: '8px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    color: '#64748B',
                    cursor: 'pointer',
                    padding: '4px',
                    display: 'flex',
                  }}
                >
                  <span className="ic s" aria-hidden="true">
                    {showPassword ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn pri"
              style={{
                width: '100%',
                justifyContent: 'center',
                padding: '10px 16px',
                fontSize: '13.5px',
                fontWeight: 600,
                background: '#1D4ED8',
                marginTop: '4px',
              }}
            >
              {loading ? 'Memeriksa...' : 'Masuk ke Dashboard'}
            </button>

            <div style={{ textAlign: 'center', fontSize: '12.5px', color: '#64748B', marginTop: '2px' }}>
              Belum punya akun?{' '}
              <button
                type="button"
                onClick={() => switchMode('signup')}
                style={{ background: 'none', border: 'none', color: '#1D4ED8', fontWeight: 600, cursor: 'pointer', padding: 0 }}
              >
                Daftar di sini
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleSignUp} style={{ display: 'flex', flexDirection: 'column', gap: '13px' }}>
            <div>
              <label htmlFor="signup-name" style={labelStyle}>Nama Lengkap &amp; Gelar</label>
              <input
                id="signup-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: dr. Siti Aminah, Sp.OG"
                autoComplete="name"
                autoFocus
                style={inputStyle}
              />
            </div>

            <div>
              <label htmlFor="signup-email" style={labelStyle}>Email Staf RS</label>
              <input
                id="signup-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@rsuddaya.makassar.go.id"
                autoComplete="email"
                style={inputStyle}
              />
            </div>

            <div>
              <label htmlFor="signup-role" style={labelStyle}>Unit &amp; Peran</label>
              <select
                id="signup-role"
                value={roleId}
                onChange={(e) => setRoleId(e.target.value)}
                style={inputStyle}
              >
                {ROLE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>{opt.label}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="signup-password" style={labelStyle}>Kata Sandi</label>
              <div style={{ position: 'relative' }}>
                <input
                  id="signup-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  autoComplete="new-password"
                  style={{ ...inputStyle, paddingRight: '40px' }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                  style={{
                    position: 'absolute',
                    right: '8px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    color: '#64748B',
                    cursor: 'pointer',
                    padding: '4px',
                    display: 'flex',
                  }}
                >
                  <span className="ic s" aria-hidden="true">
                    {showPassword ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
              <div style={{ fontSize: '11px', color: password.length >= 6 ? '#059669' : '#64748B', marginTop: '4px' }}>
                {password.length >= 6 ? 'Panjang kata sandi memenuhi syarat.' : 'Minimal 6 karakter.'}
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn pri"
              style={{
                width: '100%',
                justifyContent: 'center',
                padding: '10px 16px',
                fontSize: '13.5px',
                fontWeight: 600,
                background: '#1D4ED8',
                marginTop: '4px',
              }}
            >
              {loading ? 'Mendaftarkan...' : 'Buat Akun & Masuk'}
            </button>

            <div style={{ textAlign: 'center', fontSize: '12.5px', color: '#64748B', marginTop: '2px' }}>
              Sudah punya akun?{' '}
              <button
                type="button"
                onClick={() => switchMode('signin')}
                style={{ background: 'none', border: 'none', color: '#1D4ED8', fontWeight: 600, cursor: 'pointer', padding: 0 }}
              >
                Masuk
              </button>
            </div>
          </form>
        )}

        {/* Compact Demo Quick-Access (1-click sign-in for piloting) */}
        <div style={{ marginTop: '18px', paddingTop: '14px', borderTop: '1px solid #E2E8F0' }}>
          <button
            type="button"
            onClick={() => setShowDemoList((v) => !v)}
            style={{
              width: '100%',
              background: 'none',
              border: 'none',
              padding: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: '12px',
              fontWeight: 600,
              color: '#475569',
              cursor: 'pointer',
            }}
          >
            <span>Masuk cepat dengan akun demo</span>
            <span className="ic s" aria-hidden="true">{showDemoList ? 'expand_less' : 'expand_more'}</span>
          </button>

          {showDemoList && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '10px' }}>
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  disabled={loading}
                  onClick={() => handleQuickDemoLogin(acc.email)}
                  style={{
                    fontSize: '11.5px',
                    padding: '6px 10px',
                    borderRadius: '6px',
                    border: '1px solid #CBD5E1',
                    background: '#F8FAFC',
                    color: '#0F172A',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {acc.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
