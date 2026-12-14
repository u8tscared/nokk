// Qui a fait le passage, « en équipe ». Quand on tourne à deux, chacun peut saisir sur son téléphone :
// un passage noté « seul » pendant une tournée à deux compte pour le binôme de cette tournée.
// Ainsi le total du binôme, ses centaines et « Par binôme » réunissent les deux téléphones.

const MARGIN = 10 * 60e3; // saisie juste avant le lancement ou juste après la fin

export function teamResolver(d) {
  const tours = (d.sessions || []).filter((s) => s && !s.serie && s.startedAt && (s.crew || []).length > 1);
  return (v) => {
    const by = (v.by || []).filter(Boolean);
    if (by.length !== 1 || !tours.length) return [...by].sort();
    const x = by[0];
    let best = null;
    for (const s of tours) {
      if (!s.crew.includes(x)) continue;
      if (v.ts < s.startedAt - MARGIN) continue;
      if (s.endedAt && v.ts > s.endedAt + MARGIN) continue;
      if (!best || s.startedAt > best.startedAt) best = s;
    }
    return best ? [...best.crew].sort() : [x];
  };
}

/** Partage d'entiers qui tombe juste : 12,5 + 12,5 donne 13 + 12 (= 25), jamais 13 + 13. */
export function apportion(exacts) {
  const total = Math.round(exacts.reduce((s, x) => s + x, 0));
  const fl = exacts.map((x) => Math.floor(x + 1e-9));
  let left = total - fl.reduce((s, x) => s + x, 0);
  const order = exacts.map((x, i) => [x - fl[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (const [, i] of order) { if (left <= 0) break; fl[i]++; left--; }
  return fl;
}
