import { useState, useMemo, useEffect } from 'react';
import { PiiMasker } from '../utils/security';
import { PolicareApi } from '../services/policareApi';

// Asal tampilan dan alur: repo risalmr/policare, commit b5560fa (1 Des 2026), karya author repo tersebut.
// Penyesuaian: pesan di layar menyebut apa adanya (belum ada pengiriman), pelaku = pengguna yang login, nama pasien disamarkan.

// Nomor unik untuk catatan di layar. Date.now() saja kembar bila beberapa pasien disetujui sekaligus.
let localSeq = 0;
const localId = (prefix) => `${prefix}-${Date.now()}-${++localSeq}`;

// ─── Helpers ────────────────────────────────────────────────────────────────
function addDays(base, n) {
  const d = new Date(base);
  d.setDate(d.getDate() + n);
  return d;
}
function fmtDate(d) {
  return d.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' });
}
function fmtDateFull(d) {
  return d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

const TODAY = new Date('2026-09-15');

const MOCK_SCHEDULES = [
  {
    id: 'SCH-001', patientId: 'P-101', name: 'Rudi Hermawan', age: 42, gender: 'L',
    poli: 'Poli Penyakit Dalam', doctor: 'dr. H. Syarif, Sp.PD', doctorId: 'DOC-SYR',
    diagnosis: 'Hipertensi Primer & Dislipidemia',
    scheduleDate: addDays(TODAY, 2), phase: 'H-2',
    phone: '0812-4455-8899', rm: 'RM-2026-0441', status: 'DIJADWALKAN',
    lastVisit: addDays(TODAY, -5), cardNo: 'CTRL-0441-A',
    notes: 'Kontrol tekanan darah & evaluasi efek samping amlodipine.',
  },
  {
    id: 'SCH-002', patientId: 'P-102', name: 'Siti Aminah', age: 28, gender: 'P',
    poli: 'Poli Kandungan & Kebidanan', doctor: 'dr. Ratna Kusuma, Sp.OG', doctorId: 'DOC-RTN',
    diagnosis: 'G1P0A0 Hamil 14 Minggu — ANC T2',
    scheduleDate: addDays(TODAY, 1), phase: 'H-1',
    phone: '0853-9988-1122', rm: 'RM-2026-0278', cardNo: 'ANC-0278-T2',
    status: 'DIINGATKAN',
    lastVisit: addDays(TODAY, -14), notes: 'ANC trimester 2. Cek USG & lab darah lengkap.',
  },
  {
    id: 'SCH-003', patientId: 'P-103', name: 'Anak Kenzie Alvaro', age: 4, gender: 'L',
    poli: 'Poli Anak', doctor: 'dr. Ahmad Fauzi, Sp.A', doctorId: 'DOC-AHM',
    diagnosis: 'Post-Febris (susp. DHF) — Evaluasi Trombosit',
    scheduleDate: TODAY, phase: 'H+0',
    phone: '0811-2233-4455', rm: 'RM-2026-0519', cardNo: 'CTRL-0519-B',
    status: 'TIDAK_HADIR',
    lastVisit: addDays(TODAY, -3), notes: 'Cek trombosit ulang. Jika <100.000 rawat inap.',
  },
  {
    id: 'SCH-004', patientId: 'P-104', name: 'Haryono Basuki', age: 55, gender: 'L',
    poli: 'Poli Jantung', doctor: 'dr. Wibowo Santoso, Sp.JP', doctorId: 'DOC-WIB',
    diagnosis: 'Post-PCI — Evaluasi Rutin 3 Bulan',
    scheduleDate: addDays(TODAY, -1), phase: 'H+1',
    phone: '0813-7766-5544', rm: 'RM-2026-0112', cardNo: 'CTRL-0112-C',
    status: 'TIDAK_HADIR',
    lastVisit: addDays(TODAY, -95), notes: 'Evaluasi obat antiplatelet & fungsi jantung post-PCI.',
  },
  {
    id: 'SCH-005', patientId: 'P-105', name: 'Dewi Rahmawati', age: 36, gender: 'P',
    poli: 'Poli Penyakit Dalam', doctor: 'dr. H. Syarif, Sp.PD', doctorId: 'DOC-SYR',
    diagnosis: 'DM Tipe 2 — Kontrol Rutin HbA1c',
    scheduleDate: addDays(TODAY, -7), phase: 'H+7',
    phone: '0852-1234-5678', rm: 'RM-2026-0334', cardNo: 'CTRL-0334-DM',
    status: 'TIDAK_HADIR',
    lastVisit: addDays(TODAY, -37), notes: 'Target HbA1c < 7%. Evaluasi metformin & gaya hidup.',
  },
];

const MOCK_WELLNESS = [
  {
    id: 'WEL-001', patientId: 'P-201', name: 'Budi Santoso', age: 50, gender: 'L',
    poli: 'Poli Penyakit Dalam', doctor: 'dr. H. Syarif, Sp.PD', doctorId: 'DOC-SYR',
    diagnosis: 'Gastritis Kronis', phone: '0812-9900-1122', rm: 'RM-2026-0088',
    declaredHealthyDate: addDays(TODAY, -3), lastVisit: addDays(TODAY, -10),
    status: 'BELUM_DITANYA', doctorNote: 'Pasien sudah sembuh, tidak perlu kontrol lagi.',
    absenceDays: null, trigger: 'HEALTHY',
  },
  {
    id: 'WEL-002', patientId: 'P-202', name: 'Nuraeni Hasanah', age: 62, gender: 'P',
    poli: 'Poli Saraf', doctor: 'dr. Irwan Kurniawan, Sp.S', doctorId: 'DOC-IRW',
    diagnosis: 'Vertigo BPPV — Terapi Epley', phone: '0813-5544-3322', rm: 'RM-2026-0203',
    declaredHealthyDate: addDays(TODAY, -1), lastVisit: addDays(TODAY, -8),
    status: 'BELUM_DITANYA', doctorNote: 'Manuver Epley berhasil. Tidak perlu kontrol kecuali kambuh.',
    absenceDays: null, trigger: 'HEALTHY',
  },
  {
    id: 'WEL-003', patientId: 'P-203', name: 'Muh. Taufik Hidayat', age: 45, gender: 'L',
    poli: 'Poli Ortopedi', doctor: 'dr. Syamsul Bahri, Sp.OT', doctorId: 'DOC-SYM',
    diagnosis: 'LBP (Low Back Pain) — Fisioterapi', phone: '0852-7788-9900', rm: 'RM-2026-0367',
    declaredHealthyDate: null, lastVisit: addDays(TODAY, -21),
    status: 'BELUM_DITANYA', doctorNote: null,
    absenceDays: 21, trigger: 'LONG_ABSENCE',
  },
];

const MOCK_DOCTORS = {
  'DOC-SYR': { name: 'dr. H. Syarif, Sp.PD', poli: 'Poli Penyakit Dalam', avatar: 'SY', color: '#0284c7' },
  'DOC-RTN': { name: 'dr. Ratna Kusuma, Sp.OG', poli: 'Poli Kandungan', avatar: 'RK', color: '#0F766E' },
  'DOC-AHM': { name: 'dr. Ahmad Fauzi, Sp.A', poli: 'Poli Anak', avatar: 'AF', color: '#ea580c' },
  'DOC-WIB': { name: 'dr. Wibowo Santoso, Sp.JP', poli: 'Poli Jantung', avatar: 'WS', color: '#dc2626' },
  'DOC-IRW': { name: 'dr. Irwan Kurniawan, Sp.S', poli: 'Poli Saraf', avatar: 'IK', color: '#059669' },
  'DOC-SYM': { name: 'dr. Syamsul Bahri, Sp.OT', poli: 'Poli Ortopedi', avatar: 'SB', color: '#d97706' },
};

function generateSlots(doctorId) {
  const slots = [];
  const times = ['08:00', '09:00', '10:00', '11:00', '13:00', '14:00', '15:00'];
  for (let d = 1; d <= 14; d++) {
    const date = addDays(TODAY, d);
    const dow = date.getDay();
    if (dow === 0 || dow === 6) continue;
    const dayTimes = times.filter((_, i) => (d + i) % 3 !== 0);
    dayTimes.forEach(t => slots.push({ date, time: t, label: fmtDate(date) + ' · ' + t + ' WITA', available: true }));
  }
  return slots;
}

const STATUS_CFG = {
  DIJADWALKAN:   { label: 'Dijadwalkan',   color: '#0284c7', bg: 'rgba(2,132,199,0.1)',   icon: 'event' },
  DIINGATKAN:    { label: 'Diingatkan',    color: '#0F766E', bg: 'rgba(15,118,110,0.1)',  icon: 'notifications_active' },
  TIDAK_HADIR:   { label: 'Tidak Hadir',   color: '#dc2626', bg: 'rgba(220,38,38,0.1)',   icon: 'person_off' },
  RESCHEDULE:    { label: 'Reschedule',    color: '#d97706', bg: 'rgba(217,119,6,0.1)',   icon: 'event_repeat' },
  SEHAT:         { label: 'Sudah Sehat',   color: '#059669', bg: 'rgba(5,150,105,0.1)',   icon: 'favorite' },
  ESKALASI:      { label: 'Eskalasi',      color: '#0F766E', bg: 'rgba(15,118,110,0.1)',  icon: 'priority_high' },
  BELUM_DITANYA: { label: 'Belum Ditanya', color: '#6b7280', bg: 'rgba(107,114,128,0.1)', icon: 'help_outline' },
  SUDAH_DITANYA: { label: 'Sudah Ditanya', color: '#0284c7', bg: 'rgba(2,132,199,0.1)',   icon: 'mark_chat_read' },
};

const PHASE_CFG = {
  'H-2': { color: '#0284c7', label: 'H-2 (Lusa)' },
  'H-1': { color: '#0F766E', label: 'H-1 (Besok)' },
  'H+0': { color: '#dc2626', label: 'Hari Ini' },
  'H+1': { color: '#ea580c', label: 'Kemarin (H+1)' },
  'H+7': { color: '#6b7280', label: '7 Hari Lalu' },
};

function StatusChip({ status }) {
  const cfg = STATUS_CFG[status] || STATUS_CFG.DIJADWALKAN;
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: '4px',
      padding: '3px 9px', borderRadius: '20px', fontSize: '11px', fontWeight: 700,
      color: cfg.color, background: cfg.bg, border: '1px solid ' + cfg.color + '30',
    }}>
      <span className="ic s" style={{ fontSize: '12px' }}>{cfg.icon}</span>
      {cfg.label}
    </span>
  );
}

function PhaseChip({ phase }) {
  const cfg = PHASE_CFG[phase] || PHASE_CFG['H-2'];
  return (
    <span style={{
      padding: '2px 8px', borderRadius: '12px', fontSize: '10.5px', fontWeight: 700,
      color: cfg.color, background: cfg.color + '14',
    }}>{cfg.label}</span>
  );
}

function PatientAvatar({ name, gender, size = 36 }) {
  const initials = name.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase();
  const color = gender === 'P' ? '#0F766E' : '#0284c7';
  return (
    <div style={{
      width: size, height: size, borderRadius: '50%', background: color + '18',
      border: '2px solid ' + color + '30', display: 'flex', alignItems: 'center',
      justifyContent: 'center', fontWeight: 700, fontSize: size * 0.33, color, flexShrink: 0,
    }}>{initials}</div>
  );
}

function KpiCard({ icon, label, value, sub, color, trend }) {
  return (
    <div className="kcard">
      <div className="kcard-ic" style={{ background: color + '14' }}>
        <span className="ic" aria-hidden="true" style={{ color }}>{icon}</span>
      </div>
      <div className="kcard-lbl">{label}</div>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '8px' }}>
        <div className="kcard-v">{value}</div>
        {trend != null && (
          <span style={{ fontSize: '11px', fontWeight: 600, color: trend > 0 ? 'var(--green)' : 'var(--red)' }}>
            {trend > 0 ? 'Naik' : 'Turun'} {Math.abs(trend)}%
          </span>
        )}
      </div>
      {sub && <div className="kcard-d">{sub}</div>}
    </div>
  );
}

function RescheduleModal({ patient, onClose, onConfirm }) {
  const slots = useMemo(() => generateSlots(patient && patient.doctorId), [patient && patient.doctorId]);
  const [selectedSlot, setSelectedSlot] = useState(null);
  const doctor = patient ? MOCK_DOCTORS[patient.doctorId] : null;

  useEffect(() => {
    if (!patient) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [patient, onClose]);

  const grouped = useMemo(() => {
    const map = {};
    slots.forEach(s => {
      const key = fmtDateFull(s.date);
      if (!map[key]) map[key] = [];
      map[key].push(s);
    });
    return map;
  }, [slots]);

  if (!patient) return null;

  return (
    <div className="modal-overlay" onClick={e => e.target.classList.contains('modal-overlay') && onClose()}>
      <div className="modal-box" style={{ width: '640px', maxHeight: '80vh', display: 'flex', flexDirection: 'column' }}>
        <div className="modal-hd">
          <div className="modal-hd-icon" style={{ background: 'rgba(217,119,6,0.1)' }}>
            <span className="ic" style={{ color: '#d97706' }}>event_repeat</span>
          </div>
          <div>
            <div className="modal-title">Jadwalkan Ulang Kontrol</div>
            <div className="modal-sub">{patient.name} · {patient.poli}</div>
          </div>
          <button className="modal-close" onClick={onClose}><span className="ic s">close</span></button>
        </div>

        <div style={{ padding: '0 20px 14px', borderBottom: '1px solid var(--line)' }}>
          <div style={{
            background: 'rgba(2,132,199,0.06)', border: '1px solid rgba(2,132,199,0.2)',
            borderRadius: 'var(--r10)', padding: '12px 14px', display: 'flex', gap: '12px', alignItems: 'flex-start'
          }}>
            <span className="ic s" style={{ color: '#0284c7', marginTop: 2 }}>assignment</span>
            <div>
              <div style={{ fontSize: '11px', fontWeight: 700, color: '#0284c7', textTransform: 'uppercase', letterSpacing: '.04em' }}>Kartu Kontrol Sebelumnya</div>
              <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--t1)', marginTop: '2px' }}>{patient.cardNo}</div>
              <div style={{ fontSize: '12px', color: 'var(--t2)', marginTop: '2px' }}>{patient.diagnosis}</div>
              <div style={{ fontSize: '11.5px', color: 'var(--t3)', marginTop: '2px' }}>
                Kunjungan terakhir: {fmtDate(patient.lastVisit)} · Dokter: {patient.doctor}
              </div>
              {patient.notes && (
                <div style={{ fontSize: '11.5px', color: 'var(--t2)', marginTop: '6px', fontStyle: 'italic' }}>
                  Catatan: {patient.notes}
                </div>
              )}
            </div>
          </div>
        </div>

        {doctor && (
          <div style={{ padding: '12px 20px', display: 'flex', alignItems: 'center', gap: '10px', borderBottom: '1px solid var(--line)' }}>
            <div style={{
              width: 34, height: 34, borderRadius: '50%', background: doctor.color + '18',
              border: '2px solid ' + doctor.color + '30', display: 'flex', alignItems: 'center',
              justifyContent: 'center', fontWeight: 700, fontSize: 12, color: doctor.color, flexShrink: 0,
            }}>{doctor.avatar}</div>
            <div>
              <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--t1)' }}>{doctor.name}</div>
              <div style={{ fontSize: '11.5px', color: 'var(--t3)' }}>{doctor.poli} · Slot tersedia 2 pekan ke depan</div>
            </div>
          </div>
        )}

        <div style={{ overflowY: 'auto', padding: '14px 20px', flex: 1, display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {Object.entries(grouped).map(([dateLabel, daySlots]) => (
            <div key={dateLabel}>
              <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--t3)', textTransform: 'uppercase', letterSpacing: '.05em', marginBottom: '8px' }}>
                {dateLabel}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {daySlots.map((s, i) => {
                  const isSel = selectedSlot && selectedSlot.label === s.label;
                  return (
                    <button key={i} onClick={() => setSelectedSlot(s)} style={{
                      padding: '7px 14px', borderRadius: 'var(--rf)',
                      border: isSel ? '2px solid #d97706' : '1.5px solid var(--line)',
                      background: isSel ? 'rgba(217,119,6,0.1)' : 'var(--bg)',
                      color: isSel ? '#d97706' : 'var(--t2)',
                      fontWeight: isSel ? 700 : 500, fontSize: '12.5px', cursor: 'pointer',
                    }}>
                      <span className="ic s" style={{ fontSize: '13px', marginRight: 4 }}>schedule</span>
                      {s.time} WITA
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="modal-ft" style={{ borderTop: '1px solid var(--line)', padding: '14px 20px', display: 'flex', gap: '10px', alignItems: 'center' }}>
          {selectedSlot && (
            <div style={{
              flex: 1, padding: '8px 12px', borderRadius: 'var(--r8)',
              background: 'rgba(217,119,6,0.08)', border: '1px solid rgba(217,119,6,0.2)',
              fontSize: '12px', color: '#d97706', fontWeight: 600,
            }}>
              <span className="ic s" style={{ fontSize: '13px', marginRight: 4 }}>event</span>
              Slot: {selectedSlot.label}
            </div>
          )}
          <button className="btn ghost" onClick={onClose}>Batal</button>
          <button className="btn pri" disabled={!selectedSlot} style={{ opacity: selectedSlot ? 1 : 0.5 }} onClick={() => onConfirm(selectedSlot)}>
            <span className="ic s">check_circle</span> Konfirmasi Reschedule
          </button>
        </div>
      </div>
    </div>
  );
}

function NoShowResponsePanel({ patient, onSendQuestion, onResponse, isPiiMasked, initialSent = false }) {
  const [expanded, setExpanded] = useState(initialSent);
  const [otherNotes, setOtherNotes] = useState('');
  const [sent, setSent] = useState(initialSent);

  useEffect(() => {
    if (initialSent) {
      setSent(true);
    }
  }, [initialSent]);

  const maskedName = isPiiMasked ? PiiMasker.maskName(patient.name) : patient.name;
  const maskedPhone = isPiiMasked ? PiiMasker.maskPhone(patient.phone) : patient.phone;

  const responses = [
    { key: 'HEALTHY',   icon: 'favorite',     label: 'Sudah Sehat',       sub: 'Tidak perlu kontrol lagi', color: '#065F46' },
    { key: 'RESCHEDULE',icon: 'event_repeat',  label: 'Mau Reschedule',    sub: 'Ingin jadwal kontrol baru', color: '#92400E' },
    { key: 'OTHER',     icon: 'help_outline',  label: 'Alasan Lain',       sub: 'Kendala transportasi, biaya, dll.', color: '#526071' },
    { key: 'WORSENING', icon: 'emergency',     label: 'Kondisi Memburuk',  sub: 'Perlu tindakan segera', color: '#B91C1C' },
  ];

  return (
    <div style={{
      background: 'var(--srf)', border: '1px solid var(--line)', borderRadius: 'var(--r10)', overflow: 'hidden',
    }}>
      <div style={{ padding: '14px 16px', display: 'flex', gap: '12px', alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <PatientAvatar name={patient.name} gender={patient.gender} />
        <div style={{ flex: 1, minWidth: '220px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '14px', fontWeight: 700, color: 'var(--t1)' }}>{maskedName}</span>
            <span style={{ fontSize: '11.5px', color: 'var(--t3)' }}>{patient.age}th · {patient.rm}</span>
            <StatusChip status={patient.status} />
            <PhaseChip phase={patient.phase} />
          </div>
          <div style={{ fontSize: '12.5px', color: 'var(--t2)', marginTop: '3px' }}>
            <span className="ic s" aria-hidden="true" style={{ fontSize: '13px', color: 'var(--red)', marginRight: 3 }}>local_hospital</span>
            {patient.diagnosis}
          </div>
          <div style={{ fontSize: '12px', color: 'var(--t3)', marginTop: '2px' }}>
            <span className="ic s" aria-hidden="true" style={{ fontSize: '12px', marginRight: 3 }}>stethoscope</span>
            {patient.doctor} · {patient.poli}
          </div>
          <div style={{ fontSize: '11.5px', color: 'var(--t3)', marginTop: '4px', display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <span><span className="ic s" aria-hidden="true" style={{ fontSize: '12px' }}>event</span> Jadwal: {fmtDate(patient.scheduleDate)}</span>
            <span><span className="ic s" aria-hidden="true" style={{ fontSize: '12px' }}>phone</span> {maskedPhone}</span>
          </div>
          {patient.notes && (
            <div style={{ fontSize: '11.5px', color: 'var(--t3)', marginTop: '4px', fontStyle: 'italic' }}>
              Catatan: {patient.notes}
            </div>
          )}
        </div>
        {onResponse && (
          <div style={{ flexShrink: 0, display: 'flex', flexDirection: 'column', gap: '6px', alignItems: 'flex-end' }}>
            {!sent ? (
              <button type="button" className="btn danger sm"
                onClick={() => {
                  setSent(true);
                  setExpanded(true);
                  if (onSendQuestion) onSendQuestion(patient);
                }}>
                <span className="ic s" aria-hidden="true">send</span> Kirim Tanya
              </button>
            ) : !expanded ? (
              <button type="button" className="btn amber sm"
                onClick={() => setExpanded(true)}>
                <span className="ic s" aria-hidden="true">expand_more</span> Rekam Respons
              </button>
            ) : (
              <button type="button" className="btn ghost sm"
                onClick={() => setExpanded(false)}>
                <span className="ic s" aria-hidden="true">expand_less</span> Tutup Panel
              </button>
            )}
          </div>
        )}
      </div>

      {sent && !expanded && (
        <div style={{ margin: '0 16px 14px', padding: '10px 12px', borderRadius: 'var(--r8)', background: 'var(--green-s)', border: '1px solid var(--green-m)', fontSize: '12px', color: 'var(--green)', display: 'flex', gap: '8px', alignItems: 'center' }}>
          <span className="ic s" aria-hidden="true">mark_chat_read</span>
          Contoh: pesan tidak terkirim. Hubungi {maskedPhone} secara manual, lalu catat jawabannya.
        </div>
      )}

      {sent && expanded && onResponse && (
        <div style={{ borderTop: '1px solid var(--line)', padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--t2)', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span className="ic s" aria-hidden="true" style={{ color: 'var(--amber)' }}>reply</span>
            Rekam Respons Pasien (pilih jawaban yang diberikan):
          </div>
          <div className="g2" style={{ marginBottom: 0 }}>
            {responses.map(r => (
              <button type="button" key={r.key} onClick={() => onResponse(patient, r.key, otherNotes)}
                style={{
                  padding: '11px 13px', borderRadius: 'var(--r10)',
                  border: '1px solid ' + r.color + '40', background: r.color + '0A',
                  cursor: 'pointer', textAlign: 'left', display: 'flex', gap: '10px', alignItems: 'center',
                }}>
                <div style={{ width: 32, height: 32, borderRadius: 'var(--r8)', background: r.color + '18', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <span className="ic" aria-hidden="true" style={{ fontSize: '18px', color: r.color }}>{r.icon}</span>
                </div>
                <div>
                  <div style={{ fontSize: '13px', fontWeight: 700, color: r.color }}>{r.label}</div>
                  <div style={{ fontSize: '11px', color: 'var(--t3)' }}>{r.sub}</div>
                </div>
              </button>
            ))}
          </div>
          <textarea className="inp" rows={2}
            placeholder="Catatan tambahan alasan tidak hadir (opsional)..."
            value={otherNotes} onChange={e => setOtherNotes(e.target.value)}
            style={{ fontSize: '12.5px', resize: 'none' }} />
        </div>
      )}
    </div>
  );
}

function ScheduleCard({ schedule, onRemind, onReschedule, isPiiMasked, reminded }) {
  const maskedName = isPiiMasked ? PiiMasker.maskName(schedule.name) : schedule.name;
  const maskedPhone = isPiiMasked ? PiiMasker.maskPhone(schedule.phone) : schedule.phone;
  const phaseColor = PHASE_CFG[schedule.phase] ? PHASE_CFG[schedule.phase].color : '#6b7280';
  return (
    <div style={{
      background: 'var(--srf)', border: '1px solid var(--line)',
      borderLeft: '3px solid ' + phaseColor,
      borderRadius: 'var(--r10)', padding: '14px 16px',
    }}>
      <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <PatientAvatar name={schedule.name} gender={schedule.gender} />
        <div style={{ flex: 1, minWidth: '220px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '4px' }}>
            <span style={{ fontWeight: 700, fontSize: '14px', color: 'var(--t1)' }}>{maskedName}</span>
            <span style={{ fontSize: '11.5px', color: 'var(--t3)' }}>{schedule.age}th · {schedule.rm}</span>
            <PhaseChip phase={schedule.phase} />
            <StatusChip status={schedule.status} />
          </div>
          <div style={{ fontSize: '12.5px', color: 'var(--t2)' }}>{schedule.diagnosis}</div>
          <div style={{ fontSize: '12px', color: 'var(--t3)', marginTop: '2px' }}>{schedule.doctor} · {schedule.poli}</div>
          <div style={{ fontSize: '11.5px', color: 'var(--t3)', marginTop: '4px', display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <span><span className="ic s" aria-hidden="true" style={{ fontSize: '12px' }}>event</span> {fmtDateFull(schedule.scheduleDate)}</span>
            <span><span className="ic s" aria-hidden="true" style={{ fontSize: '12px' }}>phone</span> {maskedPhone}</span>
          </div>
          {schedule.notes && <div style={{ fontSize: '11.5px', color: 'var(--t3)', marginTop: '4px', fontStyle: 'italic' }}>Catatan: {schedule.notes}</div>}
        </div>
        <div style={{ flexShrink: 0, display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
          {reminded ? (
            <span className="bdg g" style={{ fontSize: '11.5px' }}>
              <span className="ic s" aria-hidden="true">check_circle</span> Ditandai
            </span>
          ) : onRemind ? (
            <button type="button" className="btn pri sm" onClick={() => onRemind(schedule)}>
              <span className="ic s" aria-hidden="true">notifications_active</span> Ingatkan
            </button>
          ) : null}
          {onReschedule && (
            <button type="button" className="btn sm" onClick={() => onReschedule(schedule)}>
              <span className="ic s" aria-hidden="true">event_repeat</span> Reschedule
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function WellnessCard({ patient, onSendWellness, isPiiMasked }) {
  const maskedName = isPiiMasked ? PiiMasker.maskName(patient.name) : patient.name;
  const maskedPhone = isPiiMasked ? PiiMasker.maskPhone(patient.phone) : patient.phone;
  const isLong = patient.trigger === 'LONG_ABSENCE';
  const col = isLong ? '#d97706' : '#059669';
  return (
    <div style={{
      background: 'var(--srf)', border: '1px solid var(--line)',
      borderLeft: '3px solid ' + col, borderRadius: 'var(--r10)', padding: '14px 16px',
    }}>
      <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
        <PatientAvatar name={patient.name} gender={patient.gender} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '4px' }}>
            <span style={{ fontWeight: 700, fontSize: '14px', color: 'var(--t1)' }}>{maskedName}</span>
            <span style={{ fontSize: '11.5px', color: 'var(--t3)' }}>{patient.age}th · {patient.rm}</span>
            <span style={{
              padding: '2px 9px', borderRadius: '20px', fontSize: '11px', fontWeight: 700,
              color: col, background: col + '12', border: '1px solid ' + col + '30',
              display: 'inline-flex', alignItems: 'center', gap: '4px',
            }}>
              <span className="ic s" style={{ fontSize: '12px' }}>{isLong ? 'hourglass_empty' : 'health_and_safety'}</span>
              {isLong ? 'Absen ' + patient.absenceDays + ' hari' : 'Dinyatakan Sehat'}
            </span>
            <StatusChip status={patient.status} />
          </div>
          <div style={{ fontSize: '12.5px', color: 'var(--t2)' }}>{patient.diagnosis}</div>
          <div style={{ fontSize: '12px', color: 'var(--t3)', marginTop: '2px' }}>{patient.doctor} · {patient.poli}</div>
          {patient.doctorNote && (
            <div style={{ marginTop: '8px', padding: '8px 10px', borderRadius: 'var(--r8)', background: 'rgba(5,150,105,0.06)', border: '1px solid rgba(5,150,105,0.18)', fontSize: '11.5px', color: '#059669', display: 'flex', gap: '6px' }}>
              <span className="ic s" style={{ flexShrink: 0 }}>stethoscope</span>
              <span><strong>Catatan Dokter:</strong> {patient.doctorNote}</span>
            </div>
          )}
          {isLong && (
            <div style={{ marginTop: '8px', padding: '8px 10px', borderRadius: 'var(--r8)', background: 'rgba(217,119,6,0.06)', border: '1px solid rgba(217,119,6,0.18)', fontSize: '11.5px', color: '#d97706', display: 'flex', gap: '6px' }}>
              <span className="ic s" style={{ flexShrink: 0 }}>info</span>
              Pasien tidak datang sejak {fmtDate(patient.lastVisit)} tanpa keterangan.
            </div>
          )}
          <div style={{ fontSize: '11.5px', color: 'var(--t3)', marginTop: '6px' }}>
            <span className="ic s" style={{ fontSize: '12px' }}>phone</span> {maskedPhone}
          </div>
        </div>
        <div style={{ flexShrink: 0 }}>
          {patient.status === 'BELUM_DITANYA' && onSendWellness ? (
            <button className="btn sm"
              style={{ background: col + '12', border: '1.5px solid ' + col + '35', color: col, fontWeight: 700 }}
              onClick={() => onSendWellness(patient)}>
              <span className="ic s">favorite</span> Tanya Kabar
            </button>
          ) : (
            <span style={{ fontSize: '12px', color: '#0284c7', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4 }}>
              <span className="ic s">mark_chat_read</span> Ditandai
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function DoctorDelayPanel({ schedules, onNotifyPatients, onClose, showToast }) {
  const [selectedDoctor, setSelectedDoctor] = useState('DOC-SYR');
  const [delayMinutes, setDelayMinutes] = useState(30);
  const [altTime, setAltTime] = useState('');
  const [option, setOption] = useState('PROPOSE_ALT');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const doctor = MOCK_DOCTORS[selectedDoctor];
  const affected = schedules.filter(s => s.doctorId === selectedDoctor && ['DIJADWALKAN','DIINGATKAN'].includes(s.status));

  const handleSubmit = async () => {
    setIsSubmitting(true);
    try {
      await PolicareApi.notifyDoctorDelay(selectedDoctor, delayMinutes, affected.map(p => p.patientId), option === 'PROPOSE_ALT' ? altTime : 'NEXT_SCHEDULE');
      if (showToast) showToast('Contoh: tidak terkirim', affected.length + ' pasien ' + (doctor ? doctor.name : '') + ' ditandai di layar ini. Hubungi pasien secara manual.', 'info');
      onNotifyPatients(selectedDoctor, doctor, delayMinutes, affected, option === 'PROPOSE_ALT' ? altTime : 'Jadwal reguler berikutnya');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div style={{ background: 'var(--red-s)', border: '1px solid var(--red-m)', borderRadius: 'var(--r10)', padding: '16px 18px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', marginBottom: '14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{ width: 34, height: 34, borderRadius: 'var(--r8)', background: 'rgba(185,28,28,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <span className="ic" aria-hidden="true" style={{ color: 'var(--red)' }}>warning</span>
          </div>
          <div>
            <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--red)' }}>Skenario B: Dokter Tidak Tepat Waktu</div>
            <div style={{ fontSize: '12px', color: 'var(--t3)' }}>Dokter sounding keterlambatan · Informasikan semua pasien terdampak</div>
          </div>
        </div>
        {onClose && (
          <button type="button" className="btn ghost sm" onClick={onClose} aria-label="Tutup panel dokter terlambat">
            <span className="ic s" aria-hidden="true">close</span> Tutup
          </button>
        )}
      </div>
      <div className="g3" style={{ marginBottom: '14px' }}>
        <div>
          <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--t3)', textTransform: 'uppercase', letterSpacing: '.04em', marginBottom: '6px' }}>Dokter</label>
          <select className="inp" value={selectedDoctor} onChange={e => setSelectedDoctor(e.target.value)} style={{ fontSize: '12.5px' }}>
            {Object.entries(MOCK_DOCTORS).map(([id, d]) => <option key={id} value={id}>{d.name}</option>)}
          </select>
        </div>
        <div>
          <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--t3)', textTransform: 'uppercase', letterSpacing: '.04em', marginBottom: '6px' }}>Terlambat</label>
          <select className="inp" value={delayMinutes} onChange={e => setDelayMinutes(Number(e.target.value))} style={{ fontSize: '12.5px' }}>
            {[15,30,45,60,90,120].map(m => <option key={m} value={m}>{m} menit</option>)}
          </select>
        </div>
        <div>
          <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--t3)', textTransform: 'uppercase', letterSpacing: '.04em', marginBottom: '6px' }}>Penanganan</label>
          <select className="inp" value={option} onChange={e => setOption(e.target.value)} style={{ fontSize: '12.5px' }}>
            <option value="PROPOSE_ALT">Propose waktu pengganti</option>
            <option value="NEXT_SCHEDULE">Jadwal regular berikutnya</option>
          </select>
        </div>
      </div>
      {option === 'PROPOSE_ALT' && (
        <div style={{ marginBottom: '14px' }}>
          <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--t3)', textTransform: 'uppercase', letterSpacing: '.04em', marginBottom: '6px' }}>Waktu Pengganti</label>
          <input type="text" className="inp" placeholder="Contoh: Hari ini pukul 13:30 WITA" value={altTime} onChange={e => setAltTime(e.target.value)} style={{ fontSize: '12.5px' }} />
        </div>
      )}
      <div style={{ padding: '10px 12px', borderRadius: 'var(--r8)', background: 'rgba(220,38,38,0.06)', border: '1px solid rgba(220,38,38,0.15)', marginBottom: '14px' }}>
        <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#dc2626', marginBottom: '6px' }}>
          <span className="ic s" style={{ fontSize: '13px' }}>group</span> {affected.length} Pasien Terdampak
        </div>
        {affected.length === 0 ? (
          <div style={{ fontSize: '12px', color: 'var(--t3)' }}>Tidak ada pasien terjadwal hari ini untuk dokter ini.</div>
        ) : affected.map(p => (
          <div key={p.id} style={{ fontSize: '12.5px', color: 'var(--t2)', display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '2px' }}>
            <span className="ic s" style={{ fontSize: '12px', color: '#dc2626' }}>person</span>
            {p.name} · {p.poli}
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', alignItems: 'center' }}>
        <div style={{ flex: 1, fontSize: '11.5px', color: 'var(--t3)', display: 'flex', alignItems: 'center', gap: '5px' }}>
          <span className="ic s" style={{ color: 'var(--blue)' }}>info</span>
          Rencana penerima: Pasien (WA), Humas, Departemen terkait. Pengiriman belum tersedia.
        </div>
        <button className="btn pri" disabled={isSubmitting || affected.length === 0}
          style={{ background: '#dc2626', borderColor: '#dc2626', opacity: affected.length === 0 ? 0.5 : 1 }}
          onClick={handleSubmit}>
          <span className="ic s">{isSubmitting ? 'hourglass_empty' : 'send'}</span>
          {isSubmitting ? 'Menandai...' : 'Notify ' + affected.length + ' Pasien'}
        </button>
      </div>
    </div>
  );
}

const INITIAL_HISTORY = [
  { id: 'H-001', time: '14 Sep 2026, 09:12', type: 'REMINDER',     patient: 'Siti Aminah',    action: 'Pengingat H-1 dikirim via WhatsApp', status: 'Contoh', actor: 'Auto-System',  poli: 'Poli Kandungan' },
  { id: 'H-002', time: '14 Sep 2026, 11:45', type: 'NO_SHOW',      patient: 'Haryono Basuki', action: 'Pasien tidak hadir — pesan tanya kondisi dikirim', status: 'Menunggu Respons', actor: 'Fajar Pratama', poli: 'Poli Jantung' },
  { id: 'H-003', time: '13 Sep 2026, 15:30', type: 'RESCHEDULE',   patient: 'Ahmad Yusuf',    action: 'Jadwal dikonfirmasi ulang: Sel, 17 Sep 2026 · 09:00', status: 'Contoh', actor: 'Fajar Pratama', poli: 'Poli Saraf' },
  { id: 'H-004', time: '13 Sep 2026, 08:00', type: 'WELLNESS',     patient: 'Budi Santoso',   action: 'Pesan tanya kabar dikirim — pasien dinyatakan sehat', status: 'Contoh', actor: 'Fajar Pratama', poli: 'Poli Penyakit Dalam' },
  { id: 'H-005', time: '12 Sep 2026, 16:15', type: 'DOCTOR_DELAY', patient: '3 pasien',       action: 'Notifikasi keterlambatan dr. Syarif (30 mnt) dikirim', status: 'Contoh', actor: 'Auto-System', poli: 'Poli Penyakit Dalam' },
];

const HIST_TYPE_CFG = {
  REMINDER:     { icon: 'notifications_active', color: '#0F766E', label: 'Reminder' },
  NO_SHOW:      { icon: 'person_off',           color: '#dc2626', label: 'Tidak Hadir' },
  RESCHEDULE:   { icon: 'event_repeat',         color: '#d97706', label: 'Reschedule' },
  WELLNESS:     { icon: 'favorite',             color: '#059669', label: 'Tanya Kabar' },
  DOCTOR_DELAY: { icon: 'warning',              color: '#ea580c', label: 'Dokter Terlambat' },
};

export default function SimrsFollowUpScreen({ active, userName = 'Pengguna', onTriggerCrisis, outreachLogs, onTriggerWhatsAppReminder, onLogActivity, onOpenHistory, isPiiMasked = true, accessLevel = 'ADMIN', showToast }) {
  const isReadOnly = accessLevel === 'VIEWER';

  const [activeSubTab, setActiveSubTab] = useState('persetujuan');
  const [schedules, setSchedules] = useState(MOCK_SCHEDULES);
  const [wellnessPatients, setWellnessPatients] = useState(MOCK_WELLNESS);
  const [historyLogs, setHistoryLogs] = useState(INITIAL_HISTORY);
  const [remindedIds, setRemindedIds] = useState({ 'SCH-002': true });
  const [sentNoShowIds, setSentNoShowIds] = useState({});
  const [noShowResponses, setNoShowResponses] = useState({});
  const [rescheduleTarget, setRescheduleTarget] = useState(null);
  const [showDoctorDelay, setShowDoctorDelay] = useState(false);
  const [approvalDecisions, setApprovalDecisions] = useState({
    'SCH-002': 'APPROVED',
    'SCH-004': 'APPROVED',
  });
  const [activeFollowUps, setActiveFollowUps] = useState([
    {
      id: 'FU-001',
      patientId: 'P-102',
      scheduleId: 'SCH-002',
      name: 'Siti Aminah',
      gender: 'P',
      phone: '0853-9988-1122',
      poli: 'Poli Kandungan & Kebidanan',
      doctor: 'dr. Ratna Kusuma, Sp.OG',
      doctorId: 'DOC-RTN',
      type: 'REMINDER',
      channel: 'WhatsApp',
      sentAt: '14 Sep 2026, 09:12',
      message: 'Contoh: pengingat kontrol H-1 ANC Trimester 2. Menunggu konfirmasi kehadiran pasien.',
      scheduleRef: MOCK_SCHEDULES[1]
    },
    {
      id: 'FU-002',
      patientId: 'P-104',
      scheduleId: 'SCH-004',
      name: 'Haryono Basuki',
      gender: 'L',
      phone: '0813-7766-5544',
      poli: 'Poli Jantung',
      doctor: 'dr. Wibowo Santoso, Sp.JP',
      doctorId: 'DOC-WIB',
      type: 'NO_SHOW',
      channel: 'WhatsApp',
      sentAt: '14 Sep 2026, 11:45',
      message: 'Contoh: tanya kondisi pasien tidak hadir (Post-PCI). Menunggu balasan pasien.',
      scheduleRef: MOCK_SCHEDULES[3]
    }
  ]);

  if (!active) return null;

  const upcoming  = schedules.filter(s => ['DIJADWALKAN','DIINGATKAN'].includes(s.status));
  const noShow    = schedules.filter(s => s.status === 'TIDAK_HADIR');
  const pendingWellness = wellnessPatients.filter(w => w.status === 'BELUM_DITANYA');
  const adherenceRate = Math.round(((schedules.length - noShow.length) / schedules.length) * 100);

  // Nama di pesan layar mengikuti tombol samarkan; nama di Riwayat Aktivitas SELALU disamarkan.
  const showName = (n) => (isPiiMasked ? PiiMasker.maskName(n) : n);
  const logName = (n) => PiiMasker.maskName(n);

  const upsertActiveFollowUp = (item) => {
    setActiveFollowUps(prev => {
      const filtered = prev.filter(f => !(f.patientId === item.patientId && f.type === item.type));
      return [item, ...filtered];
    });
  };

  const handleRemind = async (schedule) => {
    setRemindedIds(prev => ({ ...prev, [schedule.id]: true }));
    setSchedules(prev => prev.map(s => s.id === schedule.id ? { ...s, status: 'DIINGATKAN' } : s));
    if (onTriggerWhatsAppReminder) {
      onTriggerWhatsAppReminder(schedule, schedule.phone, 'Halo ' + schedule.name + ', pengingat kontrol ' + schedule.phase + ' di ' + schedule.poli + ' pada ' + fmtDateFull(schedule.scheduleDate) + '.');
    }
    upsertActiveFollowUp({
      id: localId('FU'),
      patientId: schedule.patientId,
      scheduleId: schedule.id,
      name: schedule.name,
      gender: schedule.gender,
      phone: schedule.phone,
      poli: schedule.poli,
      doctor: schedule.doctor,
      doctorId: schedule.doctorId,
      type: 'REMINDER',
      channel: 'WhatsApp',
      sentAt: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WITA',
      message: 'Pengingat kontrol ' + schedule.phase + ' ditandai (contoh, tidak terkirim). Menunggu konfirmasi hadir.',
      scheduleRef: schedule
    });
    setHistoryLogs(prev => [{ id: localId('H'), time: new Date().toLocaleString('id-ID'), type: 'REMINDER', patient: schedule.name, action: 'Pengingat ' + schedule.phase + ' ditandai (contoh)', status: 'Tidak terkirim', actor: userName, poli: schedule.poli }, ...prev]);
    onLogActivity?.({
      isSample: true,
      type: 'outreach',
      module: 'Patient Relationship',
      sourceTab: 'simrsFollowUp',
      title: `Pengingat Kontrol ${schedule.phase}: ${logName(schedule.name)}`,
      description: `Menandai pengingat jadwal ${schedule.poli} (${schedule.doctor}) lewat WhatsApp (contoh, tidak terkirim).`,
      target: schedule.poli,
      channel: 'WhatsApp Gateway'
    });
    if (showToast) showToast('Contoh: tidak terkirim', 'Pengingat ' + schedule.phase + ' untuk ' + showName(schedule.name) + ' hanya ditandai di layar ini.', 'info');
  };

  const handleSendNoShowQuestion = (patient) => {
    setSentNoShowIds(prev => ({ ...prev, [patient.patientId]: true }));
    upsertActiveFollowUp({
      id: localId('FU'),
      patientId: patient.patientId,
      scheduleId: patient.id,
      name: patient.name,
      gender: patient.gender,
      phone: patient.phone,
      poli: patient.poli,
      doctor: patient.doctor,
      doctorId: patient.doctorId,
      type: 'NO_SHOW',
      channel: 'WhatsApp',
      sentAt: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WITA',
      message: 'Tanya kondisi pasien tidak hadir ditandai (contoh, tidak terkirim). Menunggu respons.',
      scheduleRef: patient
    });
    setHistoryLogs(prev => [{ id: localId('H'), time: new Date().toLocaleString('id-ID'), type: 'NO_SHOW', patient: patient.name, action: 'Tanya kondisi pasien tidak hadir ditandai (contoh)', status: 'Tidak terkirim', actor: userName, poli: patient.poli }, ...prev]);
    onLogActivity?.({
      isSample: true,
      type: 'outreach',
      module: 'Patient Relationship',
      sourceTab: 'simrsFollowUp',
      title: `Tanya Kondisi No-Show: ${logName(patient.name)}`,
      description: `Menandai pesan tanya kondisi kepada pasien tidak hadir (${patient.poli}) lewat WhatsApp (contoh, tidak terkirim).`,
      target: patient.poli,
      channel: 'WhatsApp Gateway'
    });
    if (showToast) showToast('Contoh: tidak terkirim', 'Tanya kondisi untuk ' + showName(patient.name) + ' hanya ditandai di layar ini.', 'info');
  };

  const handleNoShowResponse = async (patient, responseKey, notes) => {
    const newStatus = responseKey === 'RESCHEDULE' ? 'RESCHEDULE' : responseKey === 'HEALTHY' ? 'SEHAT' : responseKey === 'WORSENING' ? 'ESKALASI' : 'DIJADWALKAN';
    await PolicareApi.recordNoShowResponse(patient.patientId, responseKey, notes);
    if (responseKey === 'RESCHEDULE') {
      setRescheduleTarget(patient);
    } else {
      setNoShowResponses(prev => ({ ...prev, [patient.patientId]: responseKey }));
      setSchedules(prev => prev.map(s => s.patientId === patient.patientId ? { ...s, status: newStatus } : s));
      setActiveFollowUps(prev => prev.filter(f => f.patientId !== patient.patientId));
      if (responseKey === 'WORSENING') {
        if (onTriggerCrisis) onTriggerCrisis({
          id: localId('CR'), isSample: true, sourceType: 'RADAR', sourceName: 'Patient Relationship (contoh)',
          title: 'Kondisi pasien memburuk: ' + showName(patient.name),
          reporter: showName(patient.name), meta: 'Data contoh',
          department: patient.poli, body: 'Pasien melaporkan kondisinya memburuk setelah tidak hadir kontrol.' + (notes ? ' ' + notes : ''),
          aiReplyDraft: 'Yth. Bapak/Ibu, kami menerima kabar mengenai kondisi Anda dan akan segera menghubungi Anda.',
        });
        if (showToast) showToast('Contoh: belum diteruskan', 'Kasus ditambahkan ke layar Krisis di browser ini. Humas belum menerima pesan.', 'warn');
      } else {
        if (showToast) showToast('Dicatat di layar ini', responseKey === 'HEALTHY' ? 'Pasien menyatakan sudah sehat.' : 'Alasan ketidakhadiran dicatat.', 'success');
      }
    }
    setHistoryLogs(prev => [{ id: localId('H'), time: new Date().toLocaleString('id-ID'), type: 'NO_SHOW', patient: patient.name, action: 'Respons pasien: ' + ({ HEALTHY: 'Sudah sehat', WORSENING: 'Kondisi memburuk' }[responseKey] || responseKey) + (notes ? ', ' + notes : ''), status: 'Dicatat', actor: userName, poli: patient.poli }, ...prev]);
    onLogActivity?.({
      isSample: true,
      type: responseKey === 'WORSENING' ? 'crisis' : 'outreach',
      module: 'Patient Relationship',
      sourceTab: 'simrsFollowUp',
      title: `Respons No-Show (${responseKey}): ${logName(patient.name)}`,
      description: `Status pasien diperbarui menjadi ${newStatus}.`,
      target: patient.poli,
      channel: 'Follow-Up SIMRS'
    });
  };

  const handleRescheduleConfirm = async (slot) => {
    if (!rescheduleTarget) return;
    await PolicareApi.rescheduleAppointment(rescheduleTarget.patientId, rescheduleTarget.doctorId, slot.label, rescheduleTarget.id);
    setNoShowResponses(prev => ({ ...prev, [rescheduleTarget.patientId]: 'RESCHEDULE' }));
    setSchedules(prev => prev.map(s => s.patientId === rescheduleTarget.patientId ? { ...s, status: 'RESCHEDULE', scheduleDate: slot.date } : s));
    setActiveFollowUps(prev => prev.filter(f => f.patientId !== rescheduleTarget.patientId));
    setHistoryLogs(prev => [{ id: localId('H'), time: new Date().toLocaleString('id-ID'), type: 'RESCHEDULE', patient: rescheduleTarget.name, action: 'Jadwal baru: ' + slot.label, status: 'Contoh, belum dilaporkan', actor: userName, poli: rescheduleTarget.poli }, ...prev]);
    onLogActivity?.({
      isSample: true,
      type: 'outreach',
      module: 'Patient Relationship',
      sourceTab: 'simrsFollowUp',
      title: `Reschedule Kontrol: ${logName(rescheduleTarget.name)}`,
      description: `Jadwal kontrol diperbarui ke ${slot.label} (${rescheduleTarget.poli}).`,
      target: rescheduleTarget.poli,
      channel: 'SIMRS Reschedule'
    });
    if (showToast) showToast('Contoh: belum tersimpan', 'Jadwal baru ' + slot.label + ' hanya tampil di layar ini. Pasien dan Humas belum diberi tahu.', 'info');
    setRescheduleTarget(null);
  };

  const handleSendWellness = async (patient) => {
    await PolicareApi.sendWellnessCheckMessage(patient.patientId, 'Halo ' + patient.name + ', kami dari RSUD Daya ingin menanyakan kabar Anda. Semoga selalu sehat.');
    setWellnessPatients(prev => prev.map(w => w.patientId === patient.patientId ? { ...w, status: 'SUDAH_DITANYA' } : w));
    upsertActiveFollowUp({
      id: localId('FU'),
      patientId: patient.patientId,
      name: patient.name,
      gender: patient.gender,
      phone: patient.phone,
      poli: patient.poli,
      doctor: patient.doctor,
      doctorId: patient.doctorId,
      type: 'WELLNESS',
      channel: 'WhatsApp',
      sentAt: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WITA',
      message: 'Tanya kabar pasca-perawatan ditandai (contoh, tidak terkirim). Menunggu balasan pasien.',
      scheduleRef: patient
    });
    setHistoryLogs(prev => [{ id: localId('H'), time: new Date().toLocaleString('id-ID'), type: 'WELLNESS', patient: patient.name, action: 'Tanya kabar ditandai (contoh)', status: 'Tidak terkirim', actor: userName, poli: patient.poli }, ...prev]);
    onLogActivity?.({
      isSample: true,
      type: 'outreach',
      module: 'Patient Relationship',
      sourceTab: 'simrsFollowUp',
      title: `Tanya Kabar Pasien: ${logName(patient.name)}`,
      description: `Menandai pesan tanya kabar (${patient.poli}) lewat WhatsApp (contoh, tidak terkirim).`,
      target: patient.poli,
      channel: 'WhatsApp Gateway'
    });
    if (showToast) showToast('Contoh: tidak terkirim', 'Pesan untuk ' + showName(patient.name) + ' hanya ditandai di layar ini.', 'info');
  };

  const handleResolveActiveFollowUp = (fu) => {
    setActiveFollowUps(prev => prev.filter(item => item.id !== fu.id));
    setSchedules(prev => prev.map(s => s.patientId === fu.patientId ? { ...s, status: 'DIJADWALKAN' } : s));
    setHistoryLogs(prev => [{ id: localId('H'), time: new Date().toLocaleString('id-ID'), type: fu.type, patient: fu.name, action: 'Follow-up ditandai selesai', status: 'Dicatat', actor: userName, poli: fu.poli }, ...prev]);
    onLogActivity?.({
      isSample: true,
      type: 'outreach',
      module: 'Patient Relationship',
      sourceTab: 'simrsFollowUp',
      title: `Follow-Up Selesai: ${logName(fu.name)}`,
      description: `Follow-up (${fu.poli}) ditandai selesai.`,
      target: fu.poli,
      channel: fu.channel
    });
    if (showToast) showToast('Ditandai selesai', 'Tindak lanjut untuk ' + showName(fu.name) + ' ditutup di layar ini.', 'success');
  };

  const pendingApprovalsCount = schedules.filter(s => !approvalDecisions[s.id]).length;

  const TABS = [
    { id: 'persetujuan',    icon: 'fact_check', label: 'Persetujuan Follow-Up', badge: pendingApprovalsCount, badgeColor: '#1D4ED8' },
    { id: 'followup_aktif', icon: 'chat',       label: 'Follow-Up Aktif',        badge: activeFollowUps.length, badgeColor: '#0F766E' },
    { id: 'tidak_hadir',    icon: 'person_off', label: 'Tidak Hadir',            badge: noShow.length,         badgeColor: '#B91C1C' },
    { id: 'jadwal',         icon: 'event',      label: 'Jadwal Kontrol',         badge: upcoming.length,       badgeColor: '#1D4ED8' },
    { id: 'tanya_kabar',    icon: 'favorite',   label: 'Tanya Kabar',            badge: pendingWellness.length, badgeColor: '#065F46' },
    { id: 'riwayat',        icon: 'history',    label: 'Riwayat',                badge: historyLogs.length,    badgeColor: '#526071' },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>

      {rescheduleTarget && (
        <RescheduleModal patient={rescheduleTarget} onClose={() => setRescheduleTarget(null)} onConfirm={handleRescheduleConfirm} />
      )}

      {/* Sub-Tab Bar */}
      <div style={{ display: 'flex', gap: '4px', borderBottom: '1px solid var(--line)', background: 'var(--srf)', borderRadius: 'var(--r10) var(--r10) 0 0', padding: '0 8px', overflowX: 'auto', flexShrink: 0 }}>
        {TABS.map(tab => {
          const isActive = activeSubTab === tab.id;
          return (
            <button type="button" key={tab.id} onClick={() => setActiveSubTab(tab.id)} style={{
              display: 'flex', alignItems: 'center', gap: '6px',
              padding: '11px 14px', fontSize: '12.5px', fontWeight: isActive ? 600 : 500,
              color: isActive ? 'var(--blue)' : 'var(--t3)',
              background: 'none', border: 'none', cursor: 'pointer',
              borderBottom: isActive ? '2px solid var(--blue)' : '2px solid transparent',
              whiteSpace: 'nowrap',
            }}>
              <span className="ic s" aria-hidden="true" style={{ fontSize: '15px' }}>{tab.icon}</span>
              {tab.label}
              {tab.badge > 0 && (
                <span style={{
                  padding: '1px 7px', borderRadius: 'var(--rf)', fontSize: '10.5px', fontWeight: 700,
                  background: (tab.badgeColor || '#1D4ED8') + '16',
                  color: tab.badgeColor || 'var(--blue)',
                  border: '1px solid ' + (tab.badgeColor || '#1D4ED8') + '30',
                }}>{tab.badge}</span>
              )}
            </button>
          );
        })}
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '6px', padding: '6px 4px', flexShrink: 0 }}>
          {!isReadOnly && (
            <button type="button" className={`btn sm ${showDoctorDelay ? 'danger' : ''}`} onClick={() => setShowDoctorDelay(p => !p)}>
              <span className="ic s" aria-hidden="true">warning</span> Dokter Terlambat
            </button>
          )}
        </div>
      </div>

      {/* Skenario B Panel */}
      {showDoctorDelay && (
        <div style={{ padding: '14px 16px', borderBottom: '1px solid var(--line)', background: 'var(--bg)' }}>
          <DoctorDelayPanel
            schedules={schedules}
            onClose={() => setShowDoctorDelay(false)}
            onNotifyPatients={(doctorId, doctor, delayMins, affectedList, altLabel) => {
              setSchedules(prev => prev.map(s => s.doctorId === doctorId && ['DIJADWALKAN','DIINGATKAN'].includes(s.status) ? { ...s, status: 'DIINGATKAN' } : s));
              setHistoryLogs(prev => [{
                id: localId('H'),
                time: new Date().toLocaleString('id-ID'),
                type: 'DOCTOR_DELAY',
                patient: affectedList.length + ' pasien',
                action: `Notifikasi keterlambatan ${doctor?.name || doctorId} (${delayMins} mnt, ${altLabel}) ditandai (contoh)`,
                status: 'Tidak terkirim',
                actor: userName,
                poli: doctor?.poli || 'Poliklinik'
              }, ...prev]);
              onLogActivity?.({
      isSample: true,
                type: 'outreach',
                module: 'Patient Relationship',
                sourceTab: 'simrsFollowUp',
                title: `Notifikasi Keterlambatan Dokter: ${doctor?.name || doctorId}`,
                description: `${affectedList.length} pasien ditandai terdampak keterlambatan ${delayMins} menit (${altLabel}).`,
                target: doctor?.poli || 'Poliklinik',
                channel: 'WhatsApp Gateway'
              });
              setShowDoctorDelay(false);
            }}
            showToast={showToast}
          />
        </div>
      )}

      {/* Content */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '18px 0 4px' }}>

        {/* ── PERSETUJUAN FOLLOW-UP (SKENARIO A) ── */}
        {activeSubTab === 'persetujuan' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div className="kstrip k4" style={{ marginBottom: 0 }}>
              <KpiCard icon="event"         label="Jadwal Aktif"           value={upcoming.length}        sub="Butuh reminder atau konfirmasi"         color="#1D4ED8" />
              <KpiCard icon="person_off"    label="Tidak Hadir (No-Show)"  value={noShow.length}          sub="Perlu tindak lanjut segera"              color="#B91C1C" />
              <KpiCard icon="track_changes" label="Adherence Rate"         value={adherenceRate + '%'}    sub={(schedules.length - noShow.length) + ' dari ' + schedules.length + ' pasien hadir'} color="#065F46" trend={adherenceRate >= 70 ? 5 : -8} />
              <KpiCard icon="favorite"      label="Menunggu Tanya Kabar"   value={pendingWellness.length} sub="Pasien sehat atau absen panjang"        color="#0F766E" />
            </div>

            {/* Persetujuan Follow-Up Skenario A (Isi Operasional Skenario A) */}
            {(() => {
              const queueItems = schedules.map(s => {
                const isNoShow = s.status === 'TIDAK_HADIR';
                const recommendation = s.phase === 'H-2'
                  ? 'Kirim pengingat minum obat & persiapan kontrol H-2'
                  : s.phase === 'H-1'
                    ? 'Kirim konfirmasi hadir H-1 (Ya / Tidak / Reschedule)'
                    : isNoShow
                      ? `Pasien tidak hadir (${s.phase}): kirim pesan tanya kondisi via WA`
                      : `Tindak lanjut jadwal kontrol (${s.phase})`;
                return { ...s, recommendation, isNoShow };
              });
              const pendingQueue = queueItems.filter(q => !approvalDecisions[q.id]);
              const approvedCount = queueItems.filter(q => approvalDecisions[q.id] === 'APPROVED').length;
              const skippedCount = queueItems.filter(q => approvalDecisions[q.id] === 'SKIPPED').length;

              const approveFollowUp = (item) => {
                setApprovalDecisions(prev => ({ ...prev, [item.id]: 'APPROVED' }));
                if (item.isNoShow) {
                  handleSendNoShowQuestion(item);
                } else {
                  handleRemind(item);
                }
              };

              const skipFollowUp = (item) => {
                setApprovalDecisions(prev => ({ ...prev, [item.id]: 'SKIPPED' }));
                setHistoryLogs(prev => [{
                  id: localId('H'),
                  time: new Date().toLocaleString('id-ID'),
                  type: item.isNoShow ? 'NO_SHOW' : 'REMINDER',
                  patient: item.name,
                  action: `Follow-up Skenario A (${item.phase}) tidak disetujui / dilewati`,
                  status: 'Tidak Disetujui',
                  actor: userName,
                  poli: item.poli
                }, ...prev]);
                onLogActivity?.({
      isSample: true,
                  type: 'outreach',
                  module: 'Patient Relationship',
                  sourceTab: 'simrsFollowUp',
                  title: `Follow-Up Dilewati (${item.phase}): ${logName(item.name)}`,
                  description: `Rekomendasi follow-up Skenario A pada ${item.poli} ditandai tidak disetujui.`,
                  target: item.poli,
                  channel: 'Persetujuan Follow-Up'
                });
                if (showToast) showToast('Follow-Up Dilewati', `${showName(item.name)} ditandai tidak perlu di-follow-up.`, 'info');
              };

              const approveAllPending = () => {
                pendingQueue.forEach(item => approveFollowUp(item));
              };

              return (
                <div className="card">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap', marginBottom: '12px' }}>
                    <div>
                      <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--t1)' }}>
                        Persetujuan Follow-Up Otomatis (Skenario A)
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--t3)', marginTop: '2px' }}>
                        Tinjau dan setujui rekomendasi follow-up pasien yang dihasilkan alur Skenario A
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span className="bdg b">{pendingQueue.length} Menunggu</span>
                      <span className="bdg g">{approvedCount} Disetujui</span>
                      {skippedCount > 0 && <span className="bdg n">{skippedCount} Dilewati</span>}
                      {!isReadOnly && pendingQueue.length > 0 && (
                        <button type="button" className="btn pri sm" onClick={approveAllPending}>
                          <span className="ic s" aria-hidden="true">done_all</span> Setujui Semua ({pendingQueue.length})
                        </button>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {queueItems.map(item => {
                      const decision = approvalDecisions[item.id];
                      const maskedName = isPiiMasked ? PiiMasker.maskName(item.name) : item.name;
                      return (
                        <div
                          key={item.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '12px',
                            flexWrap: 'wrap',
                            padding: '11px 13px',
                            borderRadius: 'var(--r8)',
                            border: '1px solid var(--line)',
                            background: decision === 'APPROVED' ? 'var(--green-s)' : decision === 'SKIPPED' ? 'var(--srf3)' : 'var(--srf2)'
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: '240px' }}>
                            <PatientAvatar name={item.name} gender={item.gender} size={32} />
                            <div style={{ minWidth: 0 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--t1)' }}>{maskedName}</span>
                                <PhaseChip phase={item.phase} />
                                <span style={{ fontSize: '11.5px', color: 'var(--t3)' }}>{item.poli}</span>
                              </div>
                              <div style={{ fontSize: '12px', color: 'var(--t2)', marginTop: '2px' }}>
                                {item.recommendation}
                              </div>
                            </div>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0, flexWrap: 'wrap' }}>
                            {decision === 'APPROVED' ? (
                              <>
                                <span className="bdg g">
                                  <span className="ic s" aria-hidden="true">check_circle</span> Disetujui untuk Follow-Up
                                </span>
                                <button type="button" className="btn ghost xs" onClick={() => setActiveSubTab('followup_aktif')}>
                                  Lihat Follow-Up
                                </button>
                              </>
                            ) : decision === 'SKIPPED' ? (
                              <>
                                <span className="bdg n">
                                  <span className="ic s" aria-hidden="true">block</span> Tidak Disetujui
                                </span>
                                {!isReadOnly && (
                                  <button type="button" className="btn ghost xs" onClick={() => approveFollowUp(item)}>
                                    Setujui Sekarang
                                  </button>
                                )}
                              </>
                            ) : !isReadOnly ? (
                              <>
                                <button type="button" className="btn ghost sm" onClick={() => skipFollowUp(item)}>
                                  <span className="ic s" aria-hidden="true">close</span> Tolak
                                </button>
                                <button type="button" className="btn pri sm" onClick={() => approveFollowUp(item)}>
                                  <span className="ic s" aria-hidden="true">check</span> Setujui Follow-Up
                                </button>
                              </>
                            ) : (
                              <span className="bdg b">Menunggu Persetujuan</span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* ── JADWAL KONTROL ── */}
        {activeSubTab === 'jadwal' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px', flexWrap: 'wrap', gap: '8px' }}>
              <div style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--t1)' }}>{upcoming.length} Jadwal Kontrol Aktif</div>
              <div style={{ fontSize: '11.5px', color: 'var(--t3)' }}>Diurutkan berdasarkan kedekatan jadwal</div>
            </div>
            {upcoming.length === 0 ? (
              <div className="empty-state">
                <div className="empty-state-icon"><span className="ic" aria-hidden="true">event_available</span></div>
                <h4>Tidak ada jadwal kontrol aktif</h4>
                <p>Semua pasien pada daftar ini sudah selesai atau dipindahkan ke daftar tidak hadir.</p>
              </div>
            ) : [...upcoming].sort((a,b) => a.scheduleDate - b.scheduleDate).map(s => (
              <ScheduleCard
                key={s.id}
                schedule={s}
                onRemind={!isReadOnly ? handleRemind : null}
                onReschedule={!isReadOnly ? (sched) => setRescheduleTarget(sched) : null}
                isPiiMasked={isPiiMasked}
                reminded={remindedIds[s.id]}
              />
            ))}
          </div>
        )}

        {/* ── TIDAK HADIR ── */}
        {activeSubTab === 'tidak_hadir' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
              <div style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--red)' }}>{noShow.length} Pasien Tidak Hadir (Perlu Tindak Lanjut)</div>
            </div>
            <div style={{ padding: '10px 14px', borderRadius: 'var(--r8)', background: 'var(--red-s)', border: '1px solid var(--red-m)', display: 'flex', gap: '16px', flexWrap: 'wrap', fontSize: '12px', color: 'var(--t2)' }}>
              {[
                { icon: 'send',                text: 'Kirim tanya kondisi via WA' },
                { icon: 'reply',               text: 'Rekam jawaban pasien' },
                { icon: 'fork_right',          text: 'Proses sesuai jawaban' },
                { icon: 'assignment_turned_in',text: 'Laporan ke Humas' },
              ].map((s, i) => (
                <span key={i} style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                  <span className="ic s" aria-hidden="true" style={{ fontSize: '14px', color: 'var(--red)' }}>{s.icon}</span>{s.text}
                </span>
              ))}
            </div>
            {noShow.length === 0 ? (
              <div className="empty-state">
                <div className="empty-state-icon"><span className="ic" aria-hidden="true">check_circle</span></div>
                <h4>Semua pasien tidak hadir sudah ditindaklanjuti</h4>
                <p>Tidak ada antrean pasien no-show yang menunggu tindak lanjut saat ini.</p>
              </div>
            ) : noShow.map(p => {
              const responded = noShowResponses[p.patientId];
              if (responded && responded !== 'RESCHEDULE') {
                const cfg = { HEALTHY: { color:'#065F46', icon:'favorite', text:'Pasien menyatakan sudah sehat' }, OTHER: { color:'#526071', icon:'notes', text:'Alasan lain dicatat' }, WORSENING: { color:'#B91C1C', icon:'emergency', text:'Kondisi memburuk, eskalasi aktif' } }[responded] || {};
                return (
                  <div key={p.id} style={{ background: 'var(--srf)', border: '1px solid ' + cfg.color + '40', borderRadius: 'var(--r10)', padding: '14px 16px', display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <PatientAvatar name={p.name} gender={p.gender} />
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--t1)' }}>{isPiiMasked ? PiiMasker.maskName(p.name) : p.name}</div>
                      <div style={{ fontSize: '12px', color: 'var(--t3)' }}>{p.poli} · {p.doctor}</div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', fontWeight: 600, color: cfg.color }}>
                      <span className="ic s" aria-hidden="true">{cfg.icon}</span>{cfg.text}
                    </div>
                  </div>
                );
              }
              return (
                <NoShowResponsePanel
                  key={p.id}
                  patient={p}
                  initialSent={!!sentNoShowIds[p.patientId]}
                  onSendQuestion={!isReadOnly ? handleSendNoShowQuestion : null}
                  onResponse={!isReadOnly ? handleNoShowResponse : null}
                  isPiiMasked={isPiiMasked}
                />
              );
            })}
          </div>
        )}

        {/* ── FOLLOW-UP AKTIF ── */}
        {activeSubTab === 'followup_aktif' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '4px' }}>
              <div style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--t1)' }}>{activeFollowUps.length} Follow-Up Menunggu Respons Pasien</div>
              <div style={{ fontSize: '11.5px', color: 'var(--t3)' }}>Terisi saat pengingat, tanya kondisi, atau tanya kabar disetujui</div>
            </div>
            {activeFollowUps.length === 0 ? (
              <div className="empty-state">
                <div className="empty-state-icon"><span className="ic" aria-hidden="true">mark_chat_read</span></div>
                <h4>Tidak ada follow-up aktif</h4>
                <p>Kirim pengingat jadwal kontrol atau pesan tanya kondisi untuk memantau pasien di sini.</p>
              </div>
            ) : activeFollowUps.map(fu => {
              const cfg = HIST_TYPE_CFG[fu.type] || HIST_TYPE_CFG.REMINDER;
              const maskedName = isPiiMasked ? PiiMasker.maskName(fu.name) : fu.name;
              const maskedPhone = isPiiMasked ? PiiMasker.maskPhone(fu.phone) : fu.phone;
              return (
                <div key={fu.id} className="card" style={{ display: 'flex', gap: '12px', alignItems: 'flex-start', flexWrap: 'wrap' }}>
                  <PatientAvatar name={fu.name} gender={fu.gender || 'L'} />
                  <div style={{ flex: 1, minWidth: '220px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '4px' }}>
                      <span style={{ fontWeight: 700, fontSize: '14px', color: 'var(--t1)' }}>{maskedName}</span>
                      <span className="bdg n" style={{ color: cfg.color, borderColor: cfg.color + '40', background: cfg.color + '10' }}>
                        <span className="ic s" aria-hidden="true" style={{ fontSize: '12px' }}>{cfg.icon}</span>
                        {cfg.label}
                      </span>
                      <span style={{ fontSize: '11.5px', color: 'var(--t3)' }}>{fu.sentAt}</span>
                    </div>
                    <div style={{ fontSize: '12.5px', color: 'var(--t2)' }}>{fu.message}</div>
                    <div style={{ fontSize: '11.5px', color: 'var(--t3)', marginTop: '4px', display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                      <span>{fu.poli} · {fu.doctor}</span>
                      <span><span className="ic s" aria-hidden="true" style={{ fontSize: '12px' }}>phone</span> {maskedPhone}</span>
                    </div>
                  </div>
                  {!isReadOnly && (
                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap', flexShrink: 0 }}>
                      <button type="button" className="btn success sm" onClick={() => handleResolveActiveFollowUp(fu)}>
                        <span className="ic s" aria-hidden="true">check_circle</span> Konfirmasi Selesai
                      </button>
                      {fu.scheduleRef && (
                        <button type="button" className="btn sm" onClick={() => setRescheduleTarget(fu.scheduleRef)}>
                          <span className="ic s" aria-hidden="true">event_repeat</span> Reschedule
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* ── TANYA KABAR ── */}
        {activeSubTab === 'tanya_kabar' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '4px' }}>
              <div style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--t1)' }}>{wellnessPatients.length} Pasien Perlu Ditanya Kabar</div>
              <div style={{ fontSize: '11.5px', color: 'var(--t3)', display: 'flex', alignItems: 'center', gap: '5px' }}>
                <span className="ic s" aria-hidden="true" style={{ fontSize: '13px' }}>info</span>
                Pemicu: pasien dinyatakan sehat atau absen panjang tanpa keterangan
              </div>
            </div>
            <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', marginBottom: '4px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: 'var(--t3)' }}>
                <div style={{ width: 9, height: 9, borderRadius: '50%', background: 'var(--green)' }} /> Dinyatakan Sehat oleh Dokter
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: 'var(--t3)' }}>
                <div style={{ width: 9, height: 9, borderRadius: '50%', background: 'var(--amber)' }} /> Absen Panjang tanpa Keterangan
              </div>
            </div>
            {wellnessPatients.map(w => (
              <WellnessCard key={w.id} patient={w} onSendWellness={!isReadOnly ? handleSendWellness : null} isPiiMasked={isPiiMasked} />
            ))}
          </div>
        )}

        {/* ── RIWAYAT ── */}
        {activeSubTab === 'riwayat' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '4px' }}>
              <div style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--t1)' }}>{historyLogs.length} Catatan Aktivitas Outreach</div>
              {onOpenHistory && (
                <button type="button" className="btn ghost sm" onClick={() => onOpenHistory('outreach')}>
                  <span className="ic s" aria-hidden="true">open_in_new</span> Buka Riwayat Lengkap
                </button>
              )}
            </div>
            {historyLogs.length === 0 ? (
              <div className="empty-state">
                <div className="empty-state-icon"><span className="ic" aria-hidden="true">history_toggle_off</span></div>
                <h4>Belum ada riwayat</h4>
                <p>Riwayat akan terisi otomatis setelah Anda mengirim pengingat, menindaklanjuti pasien tidak hadir, atau mengirim pesan tanya kabar.</p>
              </div>
            ) : historyLogs.map(log => {
              const cfg = HIST_TYPE_CFG[log.type] || HIST_TYPE_CFG.REMINDER;
              return (
                <div key={log.id} style={{
                  display: 'flex', gap: '12px', alignItems: 'flex-start',
                  padding: '12px 14px', borderRadius: 'var(--r8)',
                  border: '1px solid var(--line)', background: 'var(--srf)',
                  borderLeft: '3px solid ' + cfg.color,
                }}>
                  <div style={{
                    width: 32, height: 32, borderRadius: 'var(--r8)', flexShrink: 0,
                    background: cfg.color + '14', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>
                    <span className="ic s" aria-hidden="true" style={{ color: cfg.color, fontSize: '16px' }}>{cfg.icon}</span>
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '3px' }}>
                      <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--t1)' }}>{isPiiMasked && log.patient.includes(' ') && !/^\d/.test(log.patient) ? PiiMasker.maskName(log.patient) : log.patient}</span>
                      <span style={{
                        fontSize: '10px', fontWeight: 700, padding: '1px 7px', borderRadius: '10px',
                        background: cfg.color + '14', color: cfg.color, border: '1px solid ' + cfg.color + '28',
                      }}>{cfg.label}</span>
                      <span style={{
                        fontSize: '10.5px', fontWeight: 600, padding: '1px 7px', borderRadius: '10px',
                        background: log.status === 'Sukses' ? 'var(--green-s)' : log.status === 'Menunggu Respons' ? 'var(--amber-s)' : 'var(--srf2)',
                        color: log.status === 'Sukses' ? 'var(--green)' : log.status === 'Menunggu Respons' ? 'var(--amber)' : 'var(--t3)',
                        border: '1px solid ' + (log.status === 'Sukses' ? 'var(--green-m)' : log.status === 'Menunggu Respons' ? 'var(--amber-m)' : 'var(--line)'),
                      }}>{log.status}</span>
                    </div>
                    <div style={{ fontSize: '12.5px', color: 'var(--t2)' }}>{log.action}</div>
                    <div style={{ fontSize: '11px', color: 'var(--t3)', marginTop: '4px', display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                      <span><span className="ic s" aria-hidden="true" style={{ fontSize: '11px' }}>schedule</span> {log.time}</span>
                      <span><span className="ic s" aria-hidden="true" style={{ fontSize: '11px' }}>person</span> {log.actor}</span>
                      {log.poli && <span><span className="ic s" aria-hidden="true" style={{ fontSize: '11px' }}>local_hospital</span> {log.poli}</span>}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

      </div>
    </div>
  );
}
