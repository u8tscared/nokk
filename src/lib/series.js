// Centaines (séries de calendriers) : un carton de 100 calendriers de la même série.
// Le pompier touche « Je commence ma centaine » (pas de numéro à saisir) ; Nokk compte les
// calendriers donnés par ce binôme, d'une tournée à l'autre, et à 100 fait le bilan :
// total, moyenne par calendrier, part gardée (20 %) et part reversée (80 %).
//
// Les centaines sont rangées avec les tournées (`sessions`, marquées `serie: true`) pour être
// synchronisées avec l'équipe sans changer le serveur. Elles n'ont ni startedAt ni endedAt :
// rien ne les confond avec une tournée. Tout le reste se recalcule depuis le journal,
// donc corriger ou supprimer un passage corrige la centaine.
import { computed, effect } from '@preact/signals';
import { data, setData, memberById } from './store.js';
import { uid } from './model.js';
import { teamResolver } from './teams.js';

export const SERIE_SIZE = 100;
export const DEFAULT_KEEP = 20; // % gardé par le pompier

export const isSerie = (s) => !!(s && s.serie);
export const isTour = (s) => !!s && !s.serie;

const crewOf = (d) => (d.crew?.length ? d.crew : [d.meId]).filter(Boolean);
const sameCrew = (a = [], b = []) => a.length === b.length && a.every((x) => b.includes(x));

/**
 * Range chaque don dans une centaine. Un don va à la centaine ouverte (pas encore pleine,
 * pas terminée à la main) dont l'équipe ressemble le plus à celle du don ; à égalité, la plus ancienne.
 * Un don qui fait passer à 100 ou plus termine la centaine.
 */
export function computeSeries(d) {
  const list = (d.sessions || []).filter(isSerie).slice().sort((a, b) => a.openedAt - b.openedAt);
  const rows = list.map((s) => ({
    s, crew: s.crew || [], calendars: 0, amount: 0, gifts: 0, especes: 0, carte: 0, cheque: 0, nbCheques: 0,
    first: null, last: null, fullAt: null, visits: [], until: s.closedAt || null,
  }));
  if (!rows.length) return [];
  // Une nouvelle centaine de la même équipe arrête la précédente, même si elle a été commencée
  // sur l'autre téléphone du binôme (les deux ont touché « Je commence ») : on ne compte jamais en double.
  for (let i = 0; i < rows.length; i++) {
    const next = rows.slice(i + 1).find((x) => sameCrew(x.crew, rows[i].crew));
    if (next && (!rows[i].until || rows[i].until >= next.s.openedAt)) { rows[i].until = next.s.openedAt - 1; rows[i].superseded = true; }
  }
  const teamOf = teamResolver(d);
  const gifts = d.visits.filter((v) => v.result === 'donne' && !v.closed).slice().sort((a, b) => a.ts - b.ts);
  for (const v of gifts) {
    // Don noté seul pendant une tournée à deux : il compte pour la centaine du binôme.
    const by = v.by?.length ? teamOf(v) : [d.meId].filter(Boolean);
    let best = null; let bestScore = 0;
    for (const r of rows) {
      if (v.ts < r.s.openedAt || r.fullAt != null) continue;
      if (r.until && v.ts > r.until) continue;
      const common = by.filter((x) => r.crew.includes(x)).length;
      if (!common) continue;
      // Même équipe exacte d'abord, puis le plus de personnes en commun.
      const score = common * 10 + (sameCrew(by, r.crew) ? 5 : 0);
      if (score > bestScore) { best = r; bestScore = score; }
    }
    if (!best) continue;
    const n = v.calendars ?? 1;
    best.calendars += n;
    best.amount += v.amount || 0;
    best.gifts++;
    best[v.method || 'especes'] += v.amount || 0;
    if (v.method === 'cheque') best.nbCheques++;
    if (best.first == null) best.first = v.ts;
    best.last = v.ts;
    best.visits.push(v);
    if (best.calendars >= (best.s.size || SERIE_SIZE)) best.fullAt = v.ts;
  }
  // Doublon vide (commencée deux fois à quelques minutes d'écart) : on ne la montre pas.
  return rows.filter((r) => !(r.superseded && !r.calendars && !r.s.closedAt)).map((r) => {
    const size = r.s.size || SERIE_SIZE;
    const done = r.fullAt != null || !!r.until;
    return {
      ...r, size, done, full: r.fullAt != null,
      left: Math.max(0, size - r.calendars),
      endAt: r.fullAt ?? r.until ?? null,
      perCalendar: r.calendars ? Math.round(r.amount / r.calendars) : 0,
      names: r.crew.map((id) => memberById.value.get(id)?.name).filter(Boolean),
    };
  });
}

export const series = computed(() => computeSeries(data.value));

/** La centaine en cours de mon binôme (ou la mienne). */
export const mySerie = computed(() => {
  const d = data.value;
  const crew = crewOf(d);
  const open = series.value.filter((r) => !r.done && r.crew.some((x) => crew.includes(x)));
  return open.find((r) => sameCrew(r.crew, crew)) || open[0] || null;
});

/** Commence une centaine pour l'équipe donnée (par défaut : mon binôme de ce soir). */
export function startSerie({ crew, at = Date.now(), label = '' } = {}) {
  const d = data.value;
  const c = (crew?.length ? crew : crewOf(d)).filter(Boolean);
  // Une nouvelle centaine pour la même équipe termine la précédente (nouveau carton).
  const open = series.peek().filter((r) => !r.done && sameCrew(r.crew, c)).map((r) => r.s.id);
  const s = { id: uid('c'), serie: true, openedAt: at, closedAt: null, crew: c, by: d.meId, size: SERIE_SIZE, label: label.trim() || undefined, sectorId: d.currentSectorId || null };
  setData((x) => ({
    ...x,
    sessions: [...(x.sessions || []).map((z) => (open.includes(z.id) ? { ...z, closedAt: at - 1 } : z)), s],
  }));
  return s;
}

/** La dernière centaine pleine de mon équipe, s'il n'y en a pas d'autre en cours : on propose la suivante. */
export const lastFullSerie = computed(() => {
  if (mySerie.value) return null;
  const crew = crewOf(data.value);
  const mine = series.value.filter((r) => r.full && r.crew.some((x) => crew.includes(x))).sort((a, b) => b.fullAt - a.fullAt);
  return mine[0] || null;
});

/** Centaine suivante, juste après la précédente : les dons faits entre-temps y sont comptés. */
export function startNextSerie(prev) {
  return startSerie({ crew: prev.crew, at: (prev.fullAt ?? Date.now()) + 1 });
}

export function closeSerie(id, at = Date.now()) {
  patchSerie(id, { closedAt: at });
}
export function reopenSerie(id) {
  patchSerie(id, { closedAt: null });
}
export function removeSerie(id) {
  setData((x) => ({ ...x, sessions: (x.sessions || []).filter((s) => s.id !== id) }));
}
export function patchSerie(id, patch) {
  setData((x) => ({ ...x, sessions: (x.sessions || []).map((s) => (s.id === id ? { ...s, ...patch } : s)) }));
}

/** Le partage de l'argent d'une centaine. Tout en centimes. */
export function serieSplit(r, keepPct = DEFAULT_KEEP) {
  const pct = Math.min(100, Math.max(0, +keepPct || 0));
  const keep = Math.round((r.amount * pct) / 100);
  const give = r.amount - keep;
  // Chèques et carte vont déjà à l'amicale : le reste des 80 % se rend en espèces.
  const giveCash = Math.max(0, give - r.cheque - r.carte);
  return { pct, keep, give, giveCash, cashKept: Math.max(0, r.especes - giveCash) };
}

export const keepPct = computed(() => {
  const v = data.value.org?.keepPct;
  return v == null ? DEFAULT_KEEP : v;
});

// Prévient quand une centaine de mon équipe arrive à 100 pendant qu'on saisit.
const listeners = new Set();
export function onSerieFull(fn) { listeners.add(fn); return () => listeners.delete(fn); }
let known = null;
effect(() => {
  const d = data.value;
  const rows = series.value;
  const full = new Set(rows.filter((r) => r.full).map((r) => r.s.id));
  if (known == null) { known = full; return; }
  const fresh = rows.filter((r) => r.full && !known.has(r.s.id) && Date.now() - r.fullAt < 5 * 60e3 && r.crew.includes(d.meId));
  known = full;
  for (const r of fresh) queueMicrotask(() => listeners.forEach((fn) => fn(r)));
});
