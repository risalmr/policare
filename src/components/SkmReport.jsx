import { num, tanggal } from './SurveyShared';

/**
 * Laporan SKM, susunannya mengikuti "Laporan Akhir SKM Tahun 2025 RSUD Daya" (Bab I sampai III).
 * Semua angka dan alasan berasal dari jawaban responden. Penyebab dan rencana perbaikan SENGAJA dikosongkan
 * untuk diisi tim: sistem tidak mengarang analisis.
 */
export default function SkmReport({ results, comments, commentTotal }) {
  const { survey, hospital, ikm, responses, groups, profile } = results;
  const elements = results.questions.filter((q) => q.element);
  const label = (code) => `${code}. ${elements.find((q) => q.code === code).name}`;
  const unique = (list) => [...new Set(list)];
  const reasons = (code, group) => unique(comments.filter((c) => c.code === code && (!group || c.serviceGroup === group)).map((c) => c.text));
  const suggestions = unique(comments.filter((c) => c.code === 'SARAN').map((c) => c.text));
  const weak = groups.filter((g) => g.lowest);

  return (
    <div className="rep">
      <div className="rep-cover">
        <div style={{ fontWeight: 700 }}>{hospital}</div>
        <h1>LAPORAN SURVEI KEPUASAN MASYARAKAT</h1>
        <div style={{ fontWeight: 700 }}>{survey.period}</div>
        <div>Berdasarkan Peraturan Menteri PANRB Nomor 14 Tahun 2017</div>
      </div>
      {(survey.status !== 'CLOSED' || !responses.reached) && (
        <div className="rep-draft">
          Laporan sementara: {[survey.status !== 'CLOSED' && 'survei belum ditutup', !responses.reached && `responden baru ${num(responses.total)} dari target ${num(responses.target)}`].filter(Boolean).join(' dan ')}.
        </div>
      )}

      <h2>BAB I. PENDAHULUAN</h2>
      <h3>1. Tujuan</h3>
      <p>Survei ini mengumpulkan umpan balik masyarakat atas kinerja pelayanan {hospital}, sebagai dasar perbaikan pelayanan secara berkesinambungan.</p>
      <h3>2. Metodologi</h3>
      <p>
        Responden adalah penerima pelayanan yang mengisi kuesioner secara anonim melalui kode QR di titik layanan, sejak {tanggal(survey.createdAt)}
        {survey.closedAt ? ` sampai ${tanggal(survey.closedAt)}` : ` (data per ${tanggal(new Date())})`}. Jumlah responden {num(responses.total)} dari target {num(responses.target)}.
      </p>
      <p>Setiap unsur dinilai 1 sampai 4. Nilai indeks adalah rata-rata sembilan unsur dengan bobot yang sama, lalu dikalikan 25 menjadi nilai konversi.</p>

      <h2>BAB II. ANALISIS</h2>
      <h3>1. Jenis Pelayanan</h3>
      <table>
        <thead><tr><th>Jenis Pelayanan</th><th className="n">Responden</th><th className="n">Persentase</th><th className="n">IKM</th><th>Mutu</th></tr></thead>
        <tbody>
          {groups.map((g) => <tr key={g.name}><td>{g.name}</td><td className="n">{num(g.responses)}</td><td className="n">{num(g.pct, 2)}%</td><td className="n">{num(g.value, 2)}</td><td>{g.label ?? '—'}</td></tr>)}
          <tr><th>Total</th><th className="n">{num(responses.total)}</th><th className="n" /><th className="n">{num(ikm?.value, 2)}</th><th>{ikm?.label ?? '—'}</th></tr>
        </tbody>
      </table>

      <h3>2. Profil Responden</h3>
      {profile.map((p) => (
        <table key={p.field}>
          <thead><tr><th>{p.label}</th><th className="n" style={{ width: '90px' }}>Jumlah</th><th className="n" style={{ width: '90px' }}>Persentase</th></tr></thead>
          <tbody>{p.rows.map((r) => <tr key={r.label}><td>{r.label}</td><td className="n">{num(r.count)}</td><td className="n">{num(r.pct, 2)}%</td></tr>)}</tbody>
        </table>
      ))}

      <h3>3. Nilai Indeks Kepuasan Masyarakat</h3>
      <table>
        <thead><tr><th>Unsur</th><th className="n">Nilai Indeks</th><th>Mutu Pelayanan</th></tr></thead>
        <tbody>
          {elements.map((q) => <tr key={q.code}><td>{q.code}. {q.name}</td><td className="n">{num(q.index, 2)}</td><td>{q.label ?? '—'}</td></tr>)}
          <tr><th>Nilai Indeks</th><th className="n">{num(ikm?.index, 3)}</th><th>{ikm?.label ?? '—'}</th></tr>
          <tr><th>Nilai Konversi</th><th className="n">{num(ikm?.value, 2)}</th><th>{ikm?.label ?? '—'}</th></tr>
        </tbody>
      </table>

      <h3>4. Pembahasan Unsur</h3>
      {elements.map((q) => (
        <div key={q.code}>
          <table>
            <thead><tr><th>{q.code}. {q.name}</th><th className="n" style={{ width: '90px' }}>Jumlah</th><th className="n" style={{ width: '90px' }}>Persentase</th></tr></thead>
            <tbody>{q.distribution.map((d) => <tr key={d.choice}><td>{d.label}</td><td className="n">{num(d.count)}</td><td className="n">{num(d.pct, 2)}%</td></tr>)}</tbody>
          </table>
          {reasons(q.code).length > 0 && <p>Alasan responden: {reasons(q.code).join('; ')}.</p>}
        </div>
      ))}

      <h3>5. Saran Responden</h3>
      {suggestions.length ? <ul>{suggestions.map((s) => <li key={s}>{s}</li>)}</ul> : <p>Tidak ada saran tertulis.</p>}
      {commentTotal > comments.length && <p>Alasan dan saran di laporan ini diambil dari {num(comments.length)} komentar terbaru, dari seluruhnya {num(commentTotal)}.</p>}

      <h2>BAB III. PENUTUP</h2>
      <h3>1. Kesimpulan</h3>
      {ikm ? (
        <table>
          <tbody>
            <tr><th style={{ width: '180px' }}>Nilai IKM</th><td>{num(ikm.index, 3)}</td></tr>
            <tr><th>Nilai Konversi</th><td>{num(ikm.value, 2)}</td></tr>
            <tr><th>Mutu Pelayanan</th><td>{ikm.grade} ({ikm.label})</td></tr>
            <tr><th>Unsur Tertinggi</th><td>{results.highest.map((c) => <div key={c}>{label(c)}</div>)}</td></tr>
            <tr><th>Unsur Terendah</th><td>{results.lowest.map((c) => <div key={c}>{label(c)}</div>)}</td></tr>
          </tbody>
        </table>
      ) : <p>Belum ada responden, jadi belum ada nilai yang bisa disimpulkan.</p>}
      {weak.length > 0 && (
        <>
          <h3>2. Rekomendasi</h3>
          <p>Unsur terendah tiap unit di bawah ini dihitung dari jawaban. Faktor penyebab dan rencana perbaikan diisi oleh tim survei bersama unit terkait.</p>
          <table className="rep-long">
            <thead><tr><th style={{ width: '18%' }}>Unit</th><th style={{ width: '20%' }}>Unsur Terendah</th><th style={{ width: '20%' }}>Alasan Responden</th><th>Faktor Penyebab</th><th>Rencana Perbaikan</th></tr></thead>
            <tbody>{weak.map((g) => <tr key={g.name}><td>{g.name}</td><td>{g.lowest.code}. {g.lowest.name} ({num(g.lowest.index, 2)})</td><td>{reasons(g.lowest.code, g.name).join('; ') || '—'}</td><td /><td /></tr>)}</tbody>
          </table>
        </>
      )}
      <div className="rep-sign"><div>Makassar, ............................<br />Ketua Tim Survei Kepuasan Masyarakat<br /><br /><br /><br />..................................................</div></div>
    </div>
  );
}
