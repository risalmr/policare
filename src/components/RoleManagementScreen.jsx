import { useCallback, useEffect, useState } from 'react';
import { adminApi } from '../services/authApi';

/* ─────────────────────────────────────────────────────────────────────────────
 *  RoleManagementScreen.jsx — Manajemen Pengguna, Role & Hak Akses
 *  Terhubung ke backend (/api/v1/admin/users dan /admin/roles). Data pengguna dan role
 *  TIDAK lagi disimpan di browser: semua perubahan ditulis ke database dan dicatat di audit keamanan.
 *
 *  Aturan yang ditegakkan SERVER (layar ini hanya menampilkan pesannya):
 *   - hanya pengguna dengan izin ADMIN pada modul "Pengaturan & Hak Akses" yang boleh mengubah;
 *   - tidak boleh mengubah/menonaktifkan/menghapus akun sendiri;
 *   - harus selalu tersisa minimal satu admin aktif;
 *   - role bawaan sistem tidak bisa diubah/dihapus; role yang masih dipakai tidak bisa dihapus.
 *  Kata sandi sementara hanya tampil SEKALI setelah akun dibuat / sandi direset.
 * ─────────────────────────────────────────────────────────────────────────────*/

const fmtLastLogin = (iso) => {
  if (!iso) return 'Belum pernah login';
  return new Date(iso).toLocaleString('id-ID', {
    timeZone: 'Asia/Makassar', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }) + ' WITA';
};

const EMPTY_PERMS = Object.fromEntries(
  ['radar', 'crisis', 'survey', 'market', 'simrsFollowUp', 'studio', 'community', 'promotion', 'aiCompanion', 'roles'].map((m) => [m, 'NO_ACCESS'])
);

export default function RoleManagementScreen({ active, accessLevel = 'NO_ACCESS', currentUserId }) {
  const isReadOnly = accessLevel !== 'ADMIN';
  const [activeTab, setActiveTab] = useState('users'); // 'users' | 'roles' | 'matrix'
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [busy, setBusy] = useState(false);

  // Modules List in Policare
  const MODULES = [
    { id: 'radar', name: 'Voice & Feedback (Radar)', desc: 'Suara Pasien & Masukan Internal Nakes' },
    { id: 'crisis', name: 'Crisis Management Center', desc: 'Penanganan Isu Kritis & Notifikasi Mutu' },
    { id: 'survey', name: 'Studio Riset (SKM Kemenkes)', desc: 'Survei Kepuasan & SKM Permenpan-RB' },
    { id: 'market', name: 'Intelijen Pasar & Tren', desc: 'Analisis Permintaan & Peluang RS' },
    { id: 'simrsFollowUp', name: 'Patient Relationship', desc: 'Sinkronisasi SIMRS & WhatsApp Follow-up' },
    { id: 'studio', name: 'Loyalty Program', desc: 'Rancang Program Loyalitas & Intervensi' },
    { id: 'community', name: 'Komunitas Pasien', desc: 'Manajemen Komunitas & Akuisisi Pasien' },
    { id: 'promotion', name: 'Promosi & Edukasi Medis', desc: 'Studio Konten, Edukasi Medis & Promo' },
    { id: 'aiCompanion', name: 'AI Companion (Sinteta AI)', desc: 'Konfigurasi Persona & Knowledge Base' },
    { id: 'roles', name: 'Pengaturan & Hak Akses', desc: 'Role Management & Sistem Konfigurasi' }
  ];

  // Access Levels Definition
  const ACCESS_LEVELS = {
    ADMIN: { label: 'Admin (Penuh)', color: '#4f30db', bg: 'rgba(79,48,219,0.12)', icon: 'shield' },
    EDITOR: { label: 'Editor (Aksi)', color: '#0284c7', bg: 'rgba(2,132,199,0.12)', icon: 'edit' },
    VIEWER: { label: 'Viewer (Pantau)', color: '#059669', bg: 'rgba(5,150,105,0.12)', icon: 'visibility' },
    NO_ACCESS: { label: 'Terkunci', color: '#dc2626', bg: 'rgba(220,38,38,0.12)', icon: 'lock' }
  };


  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [u, r] = await Promise.all([adminApi.listUsers(), adminApi.listRoles()]);
      setUsers(u);
      setRoles(r);
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  // Data dimuat dari server setiap layar dibuka.
  useEffect(() => { if (active) load(); }, [active, load]);

  // Modal & pesan
  const [isAddUserModalOpen, setIsAddUserModalOpen] = useState(false);
  const [isEditRoleModalOpen, setIsEditRoleModalOpen] = useState(false);
  const [selectedRoleForEdit, setSelectedRoleForEdit] = useState(null); // id null = role baru
  const [credential, setCredential] = useState(null); // { name, email, temporaryPassword } — tampil sekali
  const [copied, setCopied] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);
  const [formError, setFormError] = useState(null);

  // Form pengguna baru
  const [newUserName, setNewUserName] = useState('');
  const [newUserNip, setNewUserNip] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPhone, setNewUserPhone] = useState('');
  const [newUserUnit, setNewUserUnit] = useState('Sub Bagian Humas & Pengaduan Masyarakat');
  const [newUserRoleId, setNewUserRoleId] = useState('');

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Menjalankan aksi ke server: satu aksi pada satu waktu, kegagalan ditampilkan apa adanya.
  const run = async (fn, { onError } = {}) => {
    if (busy) return;
    setBusy(true);
    try {
      return await fn();
    } catch (err) {
      if (onError) onError(err.message);
      else showToast(`⚠️ ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  const openAddUser = () => {
    setFormError(null);
    setNewUserRoleId(roles.find((r) => !r.isSystem)?.id || roles[0]?.id || '');
    setIsAddUserModalOpen(true);
  };

  const handleAddUser = (e) => {
    e.preventDefault();
    return run(async () => {
      const res = await adminApi.createUser({
        name: newUserName, email: newUserEmail, roleId: newUserRoleId,
        nip: newUserNip, phone: newUserPhone, unit: newUserUnit,
      });
      setIsAddUserModalOpen(false);
      setCredential({ name: res.user.name, email: res.user.email, temporaryPassword: res.temporaryPassword });
      setCopied(false);
      setNewUserName(''); setNewUserNip(''); setNewUserEmail(''); setNewUserPhone('');
      await load();
    }, { onError: setFormError });
  };

  const handleChangeUserRole = (u, roleId) => run(async () => {
    await adminApi.updateUser(u.id, { roleId });
    showToast(`Role ${u.name} diubah.`);
    await load();
  });

  const handleToggleUserStatus = (u) => {
    const next = u.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    if (next === 'INACTIVE' && !window.confirm(`Nonaktifkan akun ${u.name}? Pengguna akan langsung keluar dari semua sesi.`)) return;
    return run(async () => {
      await adminApi.updateUser(u.id, { status: next });
      showToast(`Akun ${u.name} ${next === 'ACTIVE' ? 'diaktifkan' : 'dinonaktifkan'}.`);
      await load();
    });
  };

  const handleResetPassword = (u) => {
    if (!window.confirm(`Reset kata sandi ${u.name}? Sandi lama tidak berlaku dan semua sesinya diputus.`)) return;
    return run(async () => {
      const res = await adminApi.resetPassword(u.id);
      setCredential({ name: u.name, email: u.email, temporaryPassword: res.temporaryPassword });
      setCopied(false);
    });
  };

  const handleDeleteUser = (u) => {
    if (!window.confirm(`Hapus akun ${u.name} secara permanen? Gunakan "Nonaktifkan" bila hanya ingin menutup akses.`)) return;
    return run(async () => {
      await adminApi.deleteUser(u.id);
      showToast(`Pengguna ${u.name} telah dihapus.`);
      await load();
    });
  };

  const copyPassword = async () => {
    try { await navigator.clipboard.writeText(credential.temporaryPassword); setCopied(true); } catch { /* salin manual */ }
  };

  // ── Role ───────────────────────────────────────────────────────────────────
  const handleOpenEditRole = (role) => {
    setFormError(null);
    setSelectedRoleForEdit(JSON.parse(JSON.stringify(role)));
    setIsEditRoleModalOpen(true);
  };

  const handleOpenNewRole = () => {
    setFormError(null);
    setSelectedRoleForEdit({ id: null, name: '', description: '', badgeColor: '#4f30db', isSystem: false, permissions: { ...EMPTY_PERMS } });
    setIsEditRoleModalOpen(true);
  };

  const handlePermissionChange = (moduleId, level) => {
    setSelectedRoleForEdit((prev) => prev && ({ ...prev, permissions: { ...prev.permissions, [moduleId]: level } }));
  };

  const handleSaveRoleChanges = (e) => {
    e.preventDefault();
    const r = selectedRoleForEdit;
    if (!r || r.isSystem) return;
    return run(async () => {
      const payload = { name: r.name, description: r.description || '', badgeColor: r.badgeColor, permissions: r.permissions };
      if (r.id) await adminApi.updateRole(r.id, payload);
      else await adminApi.createRole(payload);
      setIsEditRoleModalOpen(false);
      showToast(`Role "${r.name}" berhasil ${r.id ? 'diperbarui' : 'dibuat'}.`);
      await load();
    }, { onError: setFormError });
  };

  const handleDeleteRole = (role) => {
    if (!window.confirm(`Hapus role "${role.name}"?`)) return;
    return run(async () => {
      await adminApi.deleteRole(role.id);
      showToast(`Role "${role.name}" dihapus.`);
      await load();
    });
  };

  if (!active) return null;

  return (
    <div className="screen on" id="s-role-management">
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
          <button style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer' }} onClick={() => setToastMessage(null)}>✕</button>
        </div>
      )}

      {/* HEADER SCREEN */}
      <div className="ph">
        <div className="ph-text">
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: 'rgba(79,48,219,0.1)', color: '#4f30db', padding: '3px 10px', borderRadius: '20px', fontSize: '11px', fontWeight: 700, marginBottom: '6px' }}>
            <span className="ic s" style={{ fontSize: '14px' }}>admin_panel_settings</span> PENGATURAN SISTEM &amp; KEAMANAN
          </div>
          <h2>Manajemen Pengguna &amp; Hak Akses (Role Management)</h2>
          <p>Atur hak akses pengguna rumah sakit (Yanmas/Humas, Direktur, Promkes &amp; Pemasaran, Komite Mutu) dengan tingkat izin Granular: <strong>Admin</strong>, <strong>Editor</strong>, dan <strong>Viewer</strong>.</p>
        </div>
        <div className="ph-act" style={{ display: 'flex', gap: '8px' }}>
          {!isReadOnly ? (
            <button className="btn pri" onClick={openAddUser} style={{ background: '#4f30db' }}>
              <span className="ic s">person_add</span> Tambah Pengguna Baru
            </button>
          ) : (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '6px 12px', background: 'var(--srf2)', border: '1px solid var(--line)', borderRadius: 'var(--r8)', fontSize: '11.5px', color: 'var(--t3)', fontWeight: 600 }}>
              <span className="ic s" style={{ fontSize: '14px' }}>visibility</span> Mode Pantau (Read-Only)
            </div>
          )}
        </div>
      </div>

      {/* EXECUTIVE VIEW BANNER FOR READ-ONLY */}
      {isReadOnly && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', background: 'var(--blue-s)', border: '1.5px solid var(--blue-m)', padding: '12px 16px', borderRadius: 'var(--r10)', marginBottom: '16px' }}>
          <span className="ic s" style={{ color: 'var(--blue)', fontSize: '20px' }}>info</span>
          <div style={{ fontSize: '12px', color: 'var(--t1)', lineHeight: 1.4 }}>
            <strong>Mode Pantau:</strong> Anda dapat melihat struktur hak akses dan daftar pengguna. NIP dan nomor telepon ditampilkan sebagian demi pelindungan data pribadi. Penambahan pengguna dan pengubahan hak akses hanya dapat dilakukan oleh pengguna dengan akses <strong>Admin</strong> pada modul ini (Super Admin Instalasi IT &amp; SIMRS).
          </div>
        </div>
      )}

      {/* METRIC KPI STRIP */}
      <div className="kstrip k4" style={{ marginBottom: '16px' }}>
        <div className="kcard kl">
          <div className="kcard-ic"><span className="ic" style={{ color: '#4f30db' }}>badge</span></div>
          <div className="kcard-lbl">Total Role Terkonfigurasi</div>
          <div className="kcard-v">{roles.length} <small>Role</small></div>
          <div className="kcard-d up">Yanmas, Direksi, Promkes, Mutu</div>
        </div>
        <div className="kcard kg">
          <div className="kcard-ic"><span className="ic" style={{ color: '#10b981' }}>group</span></div>
          <div className="kcard-lbl">Pengguna Aktif</div>
          <div className="kcard-v">{users.filter(u => u.status === 'ACTIVE').length} <small>User</small></div>
          <div className="kcard-d up">Terdaftar di RSUD Daya</div>
        </div>
        <div className="kcard">
          <div className="kcard-ic"><span className="ic" style={{ color: '#0284c7' }}>security</span></div>
          <div className="kcard-lbl">Tipe Izin Akses</div>
          <div className="kcard-v">4 <small>Level</small></div>
          <div className="kcard-d up">Admin · Editor · Viewer · Lock</div>
        </div>
        <div className="kcard">
          <div className="kcard-ic"><span className="ic" style={{ color: '#ea580c' }}>lock_clock</span></div>
          <div className="kcard-lbl">Catatan Keamanan</div>
          <div className="kcard-v">Aktif</div>
          <div className="kcard-d up">Login &amp; perubahan akses tercatat</div>
        </div>
      </div>

      {loadError && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', background: 'var(--red-s, #fee2e2)', border: '1.5px solid #fca5a5', padding: '12px 16px', borderRadius: 'var(--r10)', marginBottom: '16px', fontSize: '12.5px' }}>
          <span className="ic s" style={{ color: '#dc2626' }}>error</span>
          <span style={{ flex: 1 }}>Gagal memuat data: {loadError}</span>
          <button className="btn ghost sm" onClick={load}>Coba lagi</button>
        </div>
      )}
      {loading && users.length === 0 && !loadError && (
        <div style={{ padding: '20px', color: 'var(--t3)', fontSize: '13px' }}>Memuat data…</div>
      )}

      {/* SUB-TABS NAVIGATION (RESPONSIVE SCROLLABLE) */}
      <div className="tabs subtabs" style={{ display: 'flex', gap: '8px', marginBottom: '16px', borderBottom: '1.5px solid var(--line2)', paddingBottom: '8px', overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
        {[
          { id: 'users',  label: `Daftar Pengguna (${users.length})`, icon: 'people' },
          { id: 'roles',  label: `Daftar Role & Deskripsi (${roles.length})`, icon: 'badge' },
          { id: 'matrix', label: 'Matriks Hak Akses Granular per Modul', icon: 'grid_view' },
        ].map(t => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id)}
            style={{
              padding: '8px 16px', borderRadius: '8px', border: 'none', cursor: 'pointer', fontSize: '13px', fontWeight: '600',
              background: activeTab === t.id ? '#4f30db' : 'var(--srf)',
              color: activeTab === t.id ? '#fff' : 'var(--t2)',
              display: 'flex', alignItems: 'center', gap: '6px', transition: '.15s',
              flexShrink: 0,
              boxShadow: activeTab === t.id ? '0 2px 8px rgba(79, 48, 219, 0.25)' : 'none'
            }}>
            <span className="ic s" style={{ fontSize: '16px' }}>{t.icon}</span>{t.label}
          </button>
        ))}
      </div>

      {/* ═════════════════════════════════════════════════════════════════════
       * TAB 1: DAFTAR PENGGUNA (USER MANAGEMENT)
       * ═════════════════════════════════════════════════════════════════════*/}
      {activeTab === 'users' && (
        <div className="card">
          <div className="card-hd">
            <div className="card-hd-l">
              <div className="card-title">Daftar Akun Pengguna Rumah Sakit</div>
              <div className="card-sub">Kelola data personel, NIP, unit kerja, serta penetapan role akses ke dasbor Policare.</div>
            </div>
            {!isReadOnly && (
              <div className="card-hd-r">
                <button className="btn pri sm" onClick={openAddUser} style={{ background: '#4f30db' }}>
                  <span className="ic s">person_add</span> + Tambah User
                </button>
              </div>
            )}
          </div>

          <table className="tbl" style={{ fontSize: '12.5px' }}>
            <thead>
              <tr>
                <th>Pengguna</th>
                <th>NIP / Identitas</th>
                <th>Unit / Bagian RS</th>
                <th>Role yang Ditetapkan</th>
                <th>Status Akun</th>
                <th>Aktivitas Terakhir</th>
                <th style={{ textAlign: 'right' }}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {users.map(u => (
                <tr key={u.id}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <div style={{
                        width: '34px', height: '34px', borderRadius: '50%',
                        background: u.badgeColor || '#4f30db', color: '#fff',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: '12px', fontWeight: 700
                      }}>
                        {u.avatar}
                      </div>
                      <div>
                        <div style={{ fontWeight: 700, color: 'var(--t1)' }}>{u.name}</div>
                        <div style={{ fontSize: '11px', color: 'var(--t3)' }}>{u.email}</div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <span style={{ fontFamily: 'monospace', fontSize: '11.5px', color: 'var(--t2)' }}>{u.nip || '—'}</span>
                  </td>
                  <td>
                    <span style={{ fontSize: '12px', color: 'var(--t2)' }}>{u.unit || '—'}</span>
                  </td>
                  <td>
                    {!isReadOnly && u.id !== currentUserId ? (
                      <select
                        value={u.roleId}
                        disabled={busy}
                        onChange={(ev) => handleChangeUserRole(u, ev.target.value)}
                        style={{ padding: '4px 8px', borderRadius: '6px', border: '1px solid var(--line2)', fontSize: '11.5px', fontWeight: 700, color: u.badgeColor, background: 'var(--srf)', maxWidth: '210px' }}>
                        {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                      </select>
                    ) : (
                      <span className="bdg" style={{ background: `${u.badgeColor}18`, color: u.badgeColor, fontWeight: 700, fontSize: '11px' }}>
                        {u.roleName}{u.id === currentUserId ? ' (Anda)' : ''}
                      </span>
                    )}
                  </td>
                  <td>
                    <span className={`bdg ${u.status === 'ACTIVE' ? 'g' : 'r'}`}>
                      {u.status === 'ACTIVE' ? '✓ Aktif' : '✕ Nonaktif'}
                    </span>
                    {u.mustChangePassword && <div style={{ fontSize: '10.5px', color: 'var(--amber, #d97706)', marginTop: '3px' }}>Belum ganti sandi</div>}
                  </td>
                  <td style={{ fontSize: '11.5px', color: 'var(--t3)' }}>
                    {fmtLastLogin(u.lastLoginAt)}
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <div style={{ display: 'inline-flex', gap: '6px' }}>
                      {!isReadOnly && u.id !== currentUserId && (
                        <>
                          <button className="btn ghost xs" title="Buat kata sandi sementara baru" disabled={busy} onClick={() => handleResetPassword(u)}>
                            <span className="ic s">key</span> Reset Sandi
                          </button>
                          <button className="btn ghost xs" title="Ubah status akun" disabled={busy} onClick={() => handleToggleUserStatus(u)}>
                            {u.status === 'ACTIVE' ? 'Nonaktifkan' : 'Aktifkan'}
                          </button>
                          <button className="btn danger xs" title="Hapus user" disabled={busy} onClick={() => handleDeleteUser(u)}>
                            ✕
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════
       * TAB 2: DAFTAR ROLE & DESKRIPSI TUGAS
       * ═════════════════════════════════════════════════════════════════════*/}
      {activeTab === 'roles' && (
        <>
        {!isReadOnly && (
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '12px' }}>
            <button className="btn pri sm" onClick={handleOpenNewRole} style={{ background: '#4f30db' }}>
              <span className="ic s">add</span> Buat Role Baru
            </button>
          </div>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
          {roles.map(role => (
            <div key={role.id} className="card" style={{ borderTop: `4px solid ${role.badgeColor}` }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '10px' }}>
                <div>
                  <h3 style={{ margin: '0 0 4px 0', fontSize: '15px', fontWeight: 700, color: 'var(--t1)' }}>
                    {role.name}
                  </h3>
                  <div style={{ fontSize: '11.5px', color: 'var(--t3)' }}>
                    👥 <strong>{role.userCount} Pengguna</strong> Terdaftar
                  </div>
                </div>
                {!isReadOnly && (
                  <div style={{ display: 'flex', gap: '4px' }}>
                    <button className="btn ghost sm" onClick={() => handleOpenEditRole(role)} style={{ color: role.badgeColor, fontWeight: 700 }}>
                      <span className="ic s">tune</span> {role.isSystem ? 'Lihat Izin' : 'Atur Izin'}
                    </button>
                    {!role.isSystem && (
                      <button className="btn danger xs" title="Hapus role" disabled={busy} onClick={() => handleDeleteRole(role)}>✕</button>
                    )}
                  </div>
                )}
              </div>

              <p style={{ fontSize: '12.5px', color: 'var(--t2)', lineHeight: 1.5, marginBottom: '14px' }}>
                {role.description}
                {role.isSystem && <span style={{ display: 'block', marginTop: '4px', fontSize: '11px', color: 'var(--t3)' }}>🔒 Role bawaan sistem: tidak dapat diubah atau dihapus.</span>}
              </p>

              {/* PERMISSION SUMMARY PILLS */}
              <div style={{ background: 'var(--srf2)', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--line)' }}>
                <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--t3)', marginBottom: '6px' }}>RINGKASAN HAK AKSES MODUL:</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {MODULES.slice(0, 6).map(mod => {
                    const permKey = role.permissions[mod.id] || 'NO_ACCESS';
                    const permObj = ACCESS_LEVELS[permKey];
                    return (
                      <span key={mod.id} style={{
                        background: permObj.bg,
                        color: permObj.color,
                        fontSize: '10.5px',
                        fontWeight: 600,
                        padding: '2px 8px',
                        borderRadius: '4px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '3px'
                      }}>
                        {mod.name.split(' ')[0]}: {permKey === 'ADMIN' ? '👑 Admin' : permKey === 'EDITOR' ? '✍️ Editor' : permKey === 'VIEWER' ? '👁️ Viewer' : '🚫 No Access'}
                      </span>
                    );
                  })}
                </div>
              </div>
            </div>
          ))}
        </div>
        </>
      )}

      {/* ═════════════════════════════════════════════════════════════════════
       * TAB 3: MATRIKS HAK AKSES GRANULAR PER MODUL (FULL MATRIX)
       * ═════════════════════════════════════════════════════════════════════*/}
      {activeTab === 'matrix' && (
        <div className="card">
          <div className="card-hd">
            <div className="card-hd-l">
              <div className="card-title">Matriks Hak Akses Modul Lengkap (Role-Based Matrix)</div>
              <div className="card-sub">Menunjukkan tingkat izin setiap role terhadap 10 modul fungsional di platform Policare.</div>
            </div>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table className="tbl" style={{ fontSize: '12px' }}>
              <thead>
                <tr>
                  <th style={{ minWidth: '220px' }}>Modul / Fitur Sistem</th>
                  {roles.map(r => (
                    <th key={r.id} style={{ textAlign: 'center', minWidth: '160px' }}>
                      <div style={{ fontWeight: 700, color: r.badgeColor }}>{r.name}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {MODULES.map(mod => (
                  <tr key={mod.id}>
                    <td>
                      <div style={{ fontWeight: 700, color: 'var(--t1)' }}>{mod.name}</div>
                      <div style={{ fontSize: '11px', color: 'var(--t3)' }}>{mod.desc}</div>
                    </td>
                    {roles.map(r => {
                      const permKey = r.permissions[mod.id] || 'NO_ACCESS';
                      const permObj = ACCESS_LEVELS[permKey];
                      return (
                        <td key={r.id} style={{ textAlign: 'center' }}>
                          <span style={{
                            background: permObj.bg,
                            color: permObj.color,
                            padding: '4px 10px',
                            borderRadius: '6px',
                            fontWeight: 700,
                            fontSize: '11px',
                            display: 'inline-block'
                          }}>
                            {permObj.label}
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════
       * MODAL 1: TAMBAH PENGGUNA BARU
       * ═════════════════════════════════════════════════════════════════════*/}
      {isAddUserModalOpen && (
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
            maxWidth: '560px',
            boxShadow: 'var(--sh2)',
            border: '1px solid var(--line)',
            overflow: 'hidden',
            animation: 'fadeup-demo .2s ease'
          }}>
            <div style={{ padding: '16px 20px', background: '#ede9fe', borderBottom: '1px solid #ddd6fe', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span className="ic l" style={{ color: '#4f30db' }}>person_add</span>
                <div>
                  <h3 style={{ fontSize: '15px', fontWeight: 700, color: '#4338ca' }}>Tambah Pengguna Baru</h3>
                  <div style={{ fontSize: '11px', color: '#6d28d9' }}>Daftarkan personel RSUD Daya dan tetapkan hak akses modul</div>
                </div>
              </div>
              <button className="btn ghost xs ico" onClick={() => setIsAddUserModalOpen(false)}>✕</button>
            </div>

            <form onSubmit={handleAddUser} style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {formError && <div style={{ background: '#fee2e2', color: '#b91c1c', padding: '8px 12px', borderRadius: '8px', fontSize: '12px', fontWeight: 600 }}>{formError}</div>}
              <div style={{ fontSize: '11.5px', color: 'var(--t3)' }}>Sistem membuat kata sandi sementara yang tampil satu kali setelah disimpan. Pengguna wajib menggantinya saat login pertama.</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>Nama Lengkap &amp; Gelar *</label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: dr. Ahmad, Sp.OG / Bpk. Fajar"
                    value={newUserName}
                    onChange={e => setNewUserName(e.target.value)}
                    style={{ width: '100%', padding: '7px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12.5px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>NIP / ID Karyawan RS</label>
                  <input
                    type="text"
                    placeholder="1988xxxx xxxxx x xxx"
                    value={newUserNip}
                    onChange={e => setNewUserNip(e.target.value)}
                    style={{ width: '100%', padding: '7px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12.5px' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>Email Resmi *</label>
                  <input
                    type="email"
                    required
                    placeholder="nama@rsuddaya.makassar.go.id"
                    value={newUserEmail}
                    onChange={e => setNewUserEmail(e.target.value)}
                    style={{ width: '100%', padding: '7px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12.5px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>Nomor WhatsApp</label>
                  <input
                    type="text"
                    placeholder="0812-xxxx-xxxx"
                    value={newUserPhone}
                    onChange={e => setNewUserPhone(e.target.value)}
                    style={{ width: '100%', padding: '7px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12.5px' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>Unit / Bagian RS</label>
                  <select
                    value={newUserUnit}
                    onChange={e => setNewUserUnit(e.target.value)}
                    style={{ width: '100%', padding: '7px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12px', background: 'var(--srf)' }}>
                    <option value="Sub Bagian Humas & Pengaduan Masyarakat">Sub Bagian Humas &amp; Pengaduan</option>
                    <option value="Direksi / Pimpinan Utama">Direksi / Pimpinan Utama</option>
                    <option value="Instalasi Promosi Kesehatan RS (PKRS)">Instalasi Promosi Kesehatan RS (PKRS)</option>
                    <option value="Komite Mutu & Keselamatan Pasien">Komite Mutu &amp; Keselamatan Pasien (KMKP)</option>
                    <option value="Poliklinik Rawat Jalan & Medis">Poliklinik Rawat Jalan &amp; Medis</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>Tetapkan Role Akses *</label>
                  <select
                    value={newUserRoleId}
                    onChange={e => setNewUserRoleId(e.target.value)}
                    style={{ width: '100%', padding: '7px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12px', background: 'var(--srf)', fontWeight: 600 }}>
                    {roles.map(r => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '8px', paddingTop: '12px', borderTop: '1px solid var(--line)' }}>
                <button type="button" className="btn ghost" onClick={() => setIsAddUserModalOpen(false)}>Batal</button>
                <button type="submit" className="btn pri" disabled={busy} style={{ background: '#4f30db' }}>
                  <span className="ic s">save</span> Simpan &amp; Beri Akses
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════
       * MODAL 2: ATUR HAK AKSES GRANULAR ROLE (EDIT ROLE PERMISSIONS)
       * ═════════════════════════════════════════════════════════════════════*/}
      {isEditRoleModalOpen && selectedRoleForEdit && (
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
            maxWidth: '680px',
            boxShadow: 'var(--sh2)',
            border: '1px solid var(--line)',
            overflow: 'hidden',
            animation: 'fadeup-demo .2s ease'
          }}>
            <div style={{ padding: '16px 20px', background: '#ede9fe', borderBottom: '1px solid #ddd6fe', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span className="ic l" style={{ color: '#4f30db' }}>tune</span>
                <div>
                  <h3 style={{ fontSize: '15px', fontWeight: 700, color: '#4338ca' }}>
                    {selectedRoleForEdit.id ? `Konfigurasi Izin Role: ${selectedRoleForEdit.name}` : 'Buat Role Baru'}
                  </h3>
                  <div style={{ fontSize: '11px', color: '#6d28d9' }}>Pilih peran (Admin, Editor, Viewer, No Access) untuk tiap modul</div>
                </div>
              </div>
              <button className="btn ghost xs ico" onClick={() => setIsEditRoleModalOpen(false)}>✕</button>
            </div>

            <form onSubmit={handleSaveRoleChanges} style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px', maxHeight: '75vh', overflowY: 'auto' }}>
              {formError && <div style={{ background: '#fee2e2', color: '#b91c1c', padding: '8px 12px', borderRadius: '8px', fontSize: '12px', fontWeight: 600 }}>{formError}</div>}
              {selectedRoleForEdit.isSystem && (
                <div style={{ background: 'var(--srf2)', border: '1px solid var(--line)', padding: '8px 12px', borderRadius: '8px', fontSize: '12px', color: 'var(--t2)' }}>
                  🔒 Role bawaan sistem hanya dapat dilihat, tidak dapat diubah.
                </div>
              )}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 90px', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>Nama Role *</label>
                  <input type="text" required maxLength={80} disabled={selectedRoleForEdit.isSystem} value={selectedRoleForEdit.name}
                    onChange={e => setSelectedRoleForEdit(p => ({ ...p, name: e.target.value }))}
                    style={{ width: '100%', padding: '7px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12.5px' }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>Warna</label>
                  <input type="color" disabled={selectedRoleForEdit.isSystem} value={selectedRoleForEdit.badgeColor || '#4f30db'}
                    onChange={e => setSelectedRoleForEdit(p => ({ ...p, badgeColor: e.target.value }))}
                    style={{ width: '100%', height: '33px', border: '1px solid var(--line)', borderRadius: 'var(--r6)', background: 'var(--srf)' }} />
                </div>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: 'var(--t2)', marginBottom: '3px' }}>Deskripsi tugas</label>
                <textarea rows={2} maxLength={400} disabled={selectedRoleForEdit.isSystem} value={selectedRoleForEdit.description || ''}
                  onChange={e => setSelectedRoleForEdit(p => ({ ...p, description: e.target.value }))}
                  style={{ width: '100%', padding: '7px 10px', borderRadius: 'var(--r6)', border: '1px solid var(--line)', fontSize: '12.5px', resize: 'vertical' }} />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {MODULES.map(mod => {
                  const currentLevel = selectedRoleForEdit.permissions[mod.id] || 'NO_ACCESS';
                  return (
                    <div key={mod.id} style={{
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                      padding: '10px 14px', borderRadius: '8px', background: 'var(--srf2)', border: '1px solid var(--line)'
                    }}>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '12.5px', color: 'var(--t1)' }}>{mod.name}</div>
                        <div style={{ fontSize: '11px', color: 'var(--t3)' }}>{mod.desc}</div>
                      </div>

                      <select
                        value={currentLevel}
                        disabled={selectedRoleForEdit.isSystem}
                        onChange={e => handlePermissionChange(mod.id, e.target.value)}
                        style={{
                          padding: '6px 10px', borderRadius: '6px', fontSize: '11.5px', fontWeight: 700,
                          border: '1px solid var(--line2)',
                          background: currentLevel === 'ADMIN' ? '#ede9fe' : currentLevel === 'EDITOR' ? '#e0f2fe' : currentLevel === 'VIEWER' ? '#d1fae5' : '#fee2e2',
                          color: currentLevel === 'ADMIN' ? '#4f30db' : currentLevel === 'EDITOR' ? '#0284c7' : currentLevel === 'VIEWER' ? '#059669' : '#dc2626'
                        }}>
                        <option value="ADMIN">👑 Admin (Full Control)</option>
                        <option value="EDITOR">✍️ Editor / Operator</option>
                        <option value="VIEWER">👁️ Viewer (Read-Only)</option>
                        <option value="NO_ACCESS">🚫 Tidak Ada Akses</option>
                      </select>
                    </div>
                  );
                })}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px', paddingTop: '12px', borderTop: '1px solid var(--line)' }}>
                <button type="button" className="btn ghost" onClick={() => setIsEditRoleModalOpen(false)}>Batal</button>
                {!selectedRoleForEdit.isSystem && (
                  <button type="submit" className="btn pri" disabled={busy} style={{ background: '#4f30db' }}>
                    <span className="ic s">save</span> {selectedRoleForEdit.id ? 'Simpan Perubahan Izin' : 'Buat Role'}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ═════ MODAL 3: KATA SANDI SEMENTARA (TAMPIL SEKALI) ═════ */}
      {credential && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', backdropFilter: 'blur(4px)', zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <div style={{ background: 'var(--srf)', borderRadius: 'var(--r16)', width: '100%', maxWidth: '460px', boxShadow: 'var(--sh2)', border: '1px solid var(--line)', padding: '22px' }}>
            <h3 style={{ margin: '0 0 6px', fontSize: '15px', fontWeight: 700 }}>Kata sandi sementara</h3>
            <p style={{ fontSize: '12.5px', color: 'var(--t2)', margin: '0 0 12px', lineHeight: 1.5 }}>
              Untuk <strong>{credential.name}</strong> ({credential.email}). Sampaikan lewat jalur yang aman. Sandi ini <strong>hanya tampil sekali</strong> dan tidak dapat dilihat lagi; pengguna wajib menggantinya saat login pertama.
            </p>
            <div style={{ fontFamily: 'monospace', fontSize: '17px', fontWeight: 700, letterSpacing: '.04em', background: 'var(--srf2)', border: '1px dashed var(--line2)', borderRadius: '8px', padding: '12px', textAlign: 'center', userSelect: 'all' }}>
              {credential.temporaryPassword}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '16px' }}>
              <button className="btn ghost" onClick={copyPassword}>{copied ? '✓ Tersalin' : 'Salin'}</button>
              <button className="btn pri" style={{ background: '#4f30db' }} onClick={() => setCredential(null)}>Sudah saya catat</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}