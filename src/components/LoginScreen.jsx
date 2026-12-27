import { useState } from 'react';
import { authApi } from '../services/authApi';

/* ─────────────────────────────────────────────────────────────────────────────
 *  LoginScreen.jsx — Layar masuk Policare (email + kata sandi) dan layar wajib ganti kata sandi.
 *  Pesan gagal dari server sengaja umum ("email atau kata sandi salah") agar tidak membocorkan akun mana yang ada.
 * ─────────────────────────────────────────────────────────────────────────────*/

const shell = { minHeight: '100vh', width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px', background: 'var(--bg)' };
const card = { width: '100%', maxWidth: '400px', background: 'var(--srf)', border: '1px solid var(--line)', borderRadius: 'var(--r16)', boxShadow: 'var(--sh2)', padding: '28px' };
const label = { display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--t2)', marginBottom: '4px' };
const input = { width: '100%', padding: '10px 12px', borderRadius: 'var(--r8)', border: '1px solid var(--line2)', fontSize: '14px', background: 'var(--srf)', color: 'var(--t1)', boxSizing: 'border-box' };
const errBox = { background: '#fee2e2', color: '#b91c1c', padding: '9px 12px', borderRadius: '8px', fontSize: '12.5px', fontWeight: 600 };

function Brand({ subtitle }) {
  return (
    <div style={{ textAlign: 'center', marginBottom: '20px' }}>
      <div style={{ fontSize: '24px', fontWeight: 800, color: '#4f30db', letterSpacing: '-.02em' }}>Policare</div>
      <div style={{ fontSize: '12.5px', color: 'var(--t3)', marginTop: '2px' }}>RSUD Daya Kota Makassar</div>
      <div style={{ fontSize: '13.5px', color: 'var(--t1)', fontWeight: 600, marginTop: '14px' }}>{subtitle}</div>
    </div>
  );
}

export function LoginScreen({ onLoggedIn }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      onLoggedIn(await authApi.login(email.trim(), password));
    } catch (err) {
      setError(err.status === 429 ? 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.' : err.message);
      setPassword('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="policare-scope" style={shell}>
      <form onSubmit={submit} style={{ ...card, display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <Brand subtitle="Masuk ke akun Anda" />
        {error && <div role="alert" style={errBox}>{error}</div>}
        <div>
          <label style={label} htmlFor="login-email">Email</label>
          <input id="login-email" style={input} type="email" autoComplete="username" required autoFocus
            value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nama@rsuddaya.makassar.go.id" />
        </div>
        <div>
          <label style={label} htmlFor="login-password">Kata sandi</label>
          <input id="login-password" style={input} type="password" autoComplete="current-password" required
            value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <button type="submit" className="btn pri" disabled={busy || !email || !password}
          style={{ background: '#4f30db', justifyContent: 'center', padding: '10px', fontSize: '14px' }}>
          {busy ? 'Memeriksa…' : 'Masuk'}
        </button>
        <div style={{ fontSize: '11.5px', color: 'var(--t3)', textAlign: 'center', lineHeight: 1.5 }}>
          Lupa kata sandi? Hubungi Instalasi IT &amp; SIMRS untuk reset.
        </div>
      </form>
    </div>
  );
}

export function ChangePasswordScreen({ user, onChanged, onLogout }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (next !== again) { setError('Konfirmasi kata sandi baru tidak sama.'); return; }
    setBusy(true);
    setError(null);
    try {
      onChanged(await authApi.changePassword(current, next));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="policare-scope" style={shell}>
      <form onSubmit={submit} style={{ ...card, display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <Brand subtitle="Ganti kata sandi Anda" />
        <div style={{ fontSize: '12.5px', color: 'var(--t2)', lineHeight: 1.5 }}>
          Halo, <strong>{user.name}</strong>. Kata sandi Anda masih sementara. Buat kata sandi baru sebelum melanjutkan:
          minimal 10 karakter, mengandung huruf dan angka, dan tidak memuat bagian depan email Anda.
        </div>
        {error && <div role="alert" style={errBox}>{error}</div>}
        <div>
          <label style={label} htmlFor="pw-current">Kata sandi saat ini (sementara)</label>
          <input id="pw-current" style={input} type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
        </div>
        <div>
          <label style={label} htmlFor="pw-new">Kata sandi baru</label>
          <input id="pw-new" style={input} type="password" autoComplete="new-password" required minLength={10} value={next} onChange={(e) => setNext(e.target.value)} />
        </div>
        <div>
          <label style={label} htmlFor="pw-again">Ulangi kata sandi baru</label>
          <input id="pw-again" style={input} type="password" autoComplete="new-password" required value={again} onChange={(e) => setAgain(e.target.value)} />
        </div>
        <button type="submit" className="btn pri" disabled={busy}
          style={{ background: '#4f30db', justifyContent: 'center', padding: '10px', fontSize: '14px' }}>
          {busy ? 'Menyimpan…' : 'Simpan & Lanjut'}
        </button>
        <button type="button" className="btn ghost" onClick={onLogout} style={{ justifyContent: 'center' }}>Keluar</button>
      </form>
    </div>
  );
}