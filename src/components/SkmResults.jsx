import { Distribution, GRADE_BADGE, GRADE_COLOR, num } from './SurveyShared';

const GRADES = [['A', '88,31 – 100,00', 'Sangat Baik'], ['B', '76,61 – 88,30', 'Baik'], ['C', '65,00 – 76,60', 'Kurang Baik'], ['D', '25,00 – 64,99', 'Tidak Baik']];

/** Hasil satu SKM: nilai IKM, 9 unsur, jenis pelayanan, pertanyaan tambahan, dan komentar. Semua angka dari server. */
export default function SkmResults({ results, comments, commentTotal }) {
  const { ikm, responses, groups } = results;
  const elements = results.questions.filter((q) => q.element);
  const extras = results.questions.filter((q) => !q.element && q.answered > 0);
  const nameOf = (code) => `${code} ${elements.find((q) => q.code === code)?.name} (${num(elements.find((q) => q.code === code)?.index, 2)})`;

  return (
    <>
      <div className="kstrip k4" style={{ marginBottom: '14px' }}>
        <Kpi icon="military_tech" label="Nilai IKM" value={num(ikm?.value, 2)} color={ikm && GRADE_COLOR[ikm.grade]} note={ikm ? `Mutu ${ikm.grade} (${ikm.label})` : 'Belum ada responden'} />
        <Kpi icon="grade" label="Nilai Indeks" value={num(ikm?.index, 3)} note="Skala 1 sampai 4" />
        <Kpi icon="groups" label="Responden" value={num(responses.total)} note={`${num(responses.pct, 1)}% dari target ${num(responses.target)}`} />
        <Kpi icon="domain" label="Unit Terisi" value={`${groups.filter((g) => g.responses > 0).length}`} note={`dari ${groups.length} jenis pelayanan`} />
      </div>
      {ikm && !responses.reached && (
        <div style={{ padding: '10px 14px', borderRadius: '8px', background: '#fffbeb', border: '1px solid #fcd34d', color: '#92400e', fontSize: '12px', marginBottom: '14px' }}>
          Target responden belum tercapai. Anggap nilai ini sementara dan jangan dikutip sebagai hasil resmi.
        </div>
      )}

      <div className="g21">
        <div className="card">
          <div className="card-hd"><div className="card-hd-l"><div className="card-title">Nilai 9 Unsur Pelayanan</div><div className="card-sub">Bobot tiap unsur sama (1/9)</div></div></div>
          <table className="tbl" style={{ fontSize: '12.5px' }}>
            <thead><tr><th>Kode</th><th>Unsur</th><th style={{ textAlign: 'right' }}>Nilai</th><th style={{ textAlign: 'right' }}>Konversi</th><th>Mutu</th></tr></thead>
            <tbody>
              {elements.map((q) => (
                <tr key={q.code}>
                  <td style={{ fontWeight: 700, color: 'var(--blue)' }}>{q.code}</td>
                  <td style={{ fontWeight: 600 }}>{q.name}</td>
                  <td style={{ textAlign: 'right', fontWeight: 700 }}>{num(q.index, 2)}</td>
                  <td style={{ textAlign: 'right' }}>{num(q.value, 2)}</td>
                  <td>{q.grade ? <span className={`bdg ${GRADE_BADGE[q.grade]}`}>{q.label}</span> : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="col">
          <div className="card">
            <div className="card-hd"><div className="card-hd-l"><div className="card-title">Kategori Mutu</div></div></div>
            {GRADES.map(([g, range, label]) => (
              <div key={g} style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', padding: '6px 10px', borderRadius: '6px', fontSize: '12px', color: 'var(--t2)', background: ikm?.grade === g ? 'var(--blue-s)' : 'transparent', fontWeight: ikm?.grade === g ? 700 : 400 }}>
                <span>{range}</span><span style={{ color: GRADE_COLOR[g] }}>{g} ({label})</span>
              </div>
            ))}
          </div>
          {ikm && (
            <div className="card">
              <div className="card-hd"><div className="card-hd-l"><div className="card-title">Unsur Tertinggi dan Terendah</div></div></div>
              <Rank title="Tertinggi" codes={results.highest.map(nameOf)} color={GRADE_COLOR.A} />
              <Rank title="Terendah" codes={results.lowest.map(nameOf)} color={GRADE_COLOR.D} />
            </div>
          )}
        </div>
      </div>

      <div className="card" style={{ marginTop: '14px' }}>
        <div className="card-hd"><div className="card-hd-l"><div className="card-title">Nilai per Jenis Pelayanan</div><div className="card-sub">Unit dengan sedikit responden mudah berubah nilainya.</div></div></div>
        <table className="tbl" style={{ fontSize: '12.5px' }}>
          <thead><tr><th>Jenis Pelayanan</th><th style={{ textAlign: 'right' }}>Responden</th><th style={{ textAlign: 'right' }}>Persentase</th><th style={{ textAlign: 'right' }}>IKM</th><th>Mutu</th><th>Unsur Terendah</th></tr></thead>
          <tbody>
            {groups.map((g) => (
              <tr key={g.name}>
                <td style={{ fontWeight: 600 }}>{g.name}</td>
                <td style={{ textAlign: 'right' }}>{num(g.responses)}</td>
                <td style={{ textAlign: 'right' }}>{num(g.pct, 2)}%</td>
                <td style={{ textAlign: 'right', fontWeight: 700 }}>{num(g.value, 2)}</td>
                <td>{g.grade ? <span className={`bdg ${GRADE_BADGE[g.grade]}`}>{g.label}</span> : '—'}</td>
                <td>{g.lowest ? `${g.lowest.code} ${g.lowest.name} (${num(g.lowest.index, 2)})` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {extras.length > 0 && (
        <div className="card" style={{ marginTop: '14px' }}>
          <div className="card-hd"><div className="card-hd-l"><div className="card-title">Pertanyaan Tambahan</div><div className="card-sub">Tidak dihitung ke nilai IKM</div></div></div>
          {extras.map((q) => <div key={q.code} style={{ marginBottom: '14px' }}><div style={{ fontSize: '12.5px', fontWeight: 600, marginBottom: '6px', color: 'var(--t1)' }}>{q.text}</div><Distribution rows={q.distribution} /></div>)}
        </div>
      )}
      <Comments items={comments} total={commentTotal} />
    </>
  );
}

export function Kpi({ icon, label, value, note, color }) {
  return (
    <div className="kcard">
      <div className="kcard-ic"><span className="ic">{icon}</span></div>
      <div className="kcard-lbl">{label}</div>
      <div className="kcard-v" style={color ? { color } : undefined}>{value}</div>
      <div className="kcard-d fl">{note}</div>
    </div>
  );
}

const Rank = ({ title, codes, color }) => (
  <div style={{ fontSize: '12px', color: 'var(--t2)', marginBottom: '10px' }}>
    <strong style={{ color }}>{title}</strong>
    <ol style={{ margin: '4px 0 0', paddingLeft: '18px' }}>{codes.map((c) => <li key={c}>{c}</li>)}</ol>
  </div>
);

export function Comments({ items, total }) {
  return (
    <div className="card" style={{ marginTop: '14px' }}>
      <div className="card-hd"><div className="card-hd-l"><div className="card-title">Alasan dan Saran Responden</div><div className="card-sub">{total > items.length ? `${items.length} terbaru dari ${num(total)}` : `${num(total)} komentar`}</div></div></div>
      {items.length === 0 ? <div style={{ fontSize: '12.5px', color: 'var(--t3)' }}>Belum ada komentar.</div> : (
        <div style={{ maxHeight: '320px', overflowY: 'auto' }}>
          {items.map((c, i) => (
            <div key={i} style={{ padding: '10px 0', borderBottom: '1px solid var(--line)' }}>
              <div style={{ fontSize: '12.5px', color: 'var(--t1)' }}>{c.text}</div>
              <div style={{ fontSize: '11px', color: 'var(--t3)', marginTop: '3px' }}>{c.name} · {c.unit} · {c.date}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
