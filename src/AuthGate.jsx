import { useCallback, useEffect, useRef, useState } from 'react';
import PolicareDashboard from './PolicareDashboard';
import { ChangePasswordScreen, LoginScreen } from './components/LoginScreen';
import { authApi, refreshSession } from './services/authApi';

/* ─────────────────────────────────────────────────────────────────────────────
 *  AuthGate — gerbang login. Tidak ada layar Policare yang dirender tanpa sesi valid.
 *  Status: 'loading' (memulihkan sesi dari cookie) → 'anon' (layar login) atau 'authed'.
 *  Access token (15 menit) diperbarui otomatis sebelum habis. Izin pengguna ikut disegarkan
 *  setiap pembaruan, jadi perubahan role oleh admin berlaku tanpa login ulang.
 * ─────────────────────────────────────────────────────────────────────────────*/
export default function AuthGate() {
  const [status, setStatus] = useState('loading');
  const [user, setUser] = useState(null);
  const timer = useRef(null);

  const schedule = useCallback((expiresIn) => {
    clearTimeout(timer.current);
    // Perbarui 1 menit sebelum habis; gagal sementara (jaringan) dicoba lagi 30 detik kemudian.
    const run = async () => {
      try {
        const d = await refreshSession();
        setUser(d.user);
        schedule(d.expiresIn);
      } catch (err) {
        if (err.status !== 401) timer.current = setTimeout(run, 30_000);
      }
    };
    timer.current = setTimeout(run, Math.max(30, expiresIn - 60) * 1000);
  }, []);

  const accept = useCallback((d) => {
    setUser(d.user);
    setStatus('authed');
    schedule(d.expiresIn);
  }, [schedule]);

  // Pulihkan sesi saat halaman dibuka.
  useEffect(() => {
    let alive = true;
    refreshSession()
      .then((d) => alive && accept(d))
      .catch(() => alive && setStatus('anon'));
    return () => { alive = false; clearTimeout(timer.current); };
  }, [accept]);

  // Sesi berakhir di tengah pemakaian → kembali ke layar login.
  useEffect(() => {
    const onExpired = () => { clearTimeout(timer.current); setUser(null); setStatus('anon'); };
    window.addEventListener('policare:session-expired', onExpired);
    return () => window.removeEventListener('policare:session-expired', onExpired);
  }, []);

  const logout = useCallback(async () => {
    clearTimeout(timer.current);
    await authApi.logout();
    setUser(null);
    setStatus('anon');
  }, []);

  if (status === 'loading') {
    return <div className="policare-scope" style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--t3)', fontSize: '13px' }}>Memuat…</div>;
  }
  if (status === 'anon') return <LoginScreen onLoggedIn={accept} />;
  if (user.mustChangePassword) return <ChangePasswordScreen user={user} onChanged={accept} onLogout={logout} />;
  return <PolicareDashboard user={user} onLogout={logout} />;
}