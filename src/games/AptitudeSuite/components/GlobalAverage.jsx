// `overall`: the rank of the average among an earlier sample (src/games/norms),
// where the study uses real ranks; otherwise the plain average, as before.
export default function GlobalAverage({ pct1, pct2, pct3, overall = null }) {
  const avg = overall ?? Math.round((pct1 + pct2 + pct3) / 3);
  return (
    <div style={{ textAlign: 'center' }}>
      <div style={{
        fontFamily: "'DM Serif Display', serif",
        fontSize: '3rem',
        lineHeight: 1,
        color: 'var(--tx)',
      }}>
        {avg}
      </div>
      <div style={{
        fontFamily: "'DM Sans', sans-serif",
        fontSize: '13px',
        color: 'var(--tx2)',
        marginTop: '4px',
      }}>
        better than {avg}% of {overall === null ? 'players' : 'earlier participants'} overall
      </div>
    </div>
  );
}
