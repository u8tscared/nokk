// Comptabilité : tout se recalcule à partir du journal des passages (une seule source de vérité).
import { totals, groupBy, sectorStats, indexVisits } from './model.js';
import { teamResolver, apportion } from './teams.js';

export function handedIds(handovers) {
  const s = new Set();
  for (const h of handovers) for (const id of h.visitIds || []) s.add(id);
  return s;
}

// Ce qu'un équipier (ou un binôme) a encore « en poche » : dons pas encore remis.
export function pocket(d, memberId) {
  const handed = handedIds(d.handovers);
  const list = d.visits.filter((v) => v.result === 'donne' && !handed.has(v.id) && (v.by || []).includes(memberId));
  // Pour les secteurs remis avant le suivi par passage (anciennes remises par secteur).
  const legacy = new Set(d.handovers.filter((h) => h.sectorId && !h.visitIds).map((h) => h.sectorId + '|' + h.from));
  const filtered = list.filter((v) => !legacy.has(v.sectorId + '|' + memberId) && !(v.by || []).some((b) => legacy.has(v.sectorId + '|' + b)));
  return { visits: filtered, ...totals(filtered) };
}

// Ce que chacun a fait sur une liste de passages : un don fait à deux compte pour moitié à chacun.
// Les parts sont arrondies pour que leur somme tombe juste sur le total (25 calendriers à deux = 13 + 12).
// Un passage saisi sans nom (ou par un équipier retiré) reste visible dans « Non attribué ».
export function peopleOf(d, visits) {
  const known = new Set(d.members.map((m) => m.id));
  const part = (v) => 1 / Math.max(1, (v.by || []).filter((x) => known.has(x)).length);
  const rows = d.members.map((m) => {
    const vs = visits.filter((v) => (v.by || []).includes(m.id));
    if (!vs.length) return null;
    const gifts = vs.filter((v) => v.result === 'donne' && !v.closed);
    return {
      id: m.id, name: m.name, color: m.color, role: m.role, ...totals(vs), visits: vs,
      exactShare: gifts.reduce((s, v) => s + (v.amount || 0) * part(v), 0),
      exactGiven: gifts.reduce((s, v) => s + (v.calendars ?? 1) * part(v), 0),
    };
  }).filter(Boolean);
  const orphans = visits.filter((v) => !v.closed && !(v.by || []).some((x) => known.has(x)));
  if (orphans.length) {
    const gifts = orphans.filter((v) => v.result === 'donne');
    rows.push({
      id: '_none', name: 'Non attribué', orphan: true, ...totals(orphans), visits: orphans,
      exactShare: gifts.reduce((s, v) => s + (v.amount || 0), 0),
      exactGiven: gifts.reduce((s, v) => s + (v.calendars ?? 1), 0),
    });
  }
  const shares = apportion(rows.map((r) => r.exactShare));
  const given = apportion(rows.map((r) => r.exactGiven));
  rows.forEach((r, i) => { r.share = shares[i]; r.given = given[i]; delete r.exactShare; delete r.exactGiven; });
  return rows.sort((a, b) => (a.orphan - b.orphan) || b.given - a.given || b.share - a.share);
}

// Par équipe (seul ou en binôme) : un passage noté seul pendant une tournée à deux compte pour le binôme.
export function teamsOf(d, visits = d.visits) {
  const teamOf = teamResolver(d);
  const memberName = new Map(d.members.map((m) => [m.id, m]));
  return [...groupBy(visits.filter((v) => !v.closed && (v.by || []).length), (v) => teamOf(v).join('+')).entries()]
    .map(([key, vs]) => {
      const members = key.split('+').map((id) => memberName.get(id)).filter(Boolean);
      return { key, ids: key.split('+'), members, ...totals(vs), people: members.length > 1 ? peopleOf(d, vs).filter((p) => !p.orphan) : [] };
    })
    .filter((x) => x.members.length)
    .sort((a, b) => b.calendars - a.calendars || b.amount - a.amount);
}

export function breakdown(d) {
  const all = totals(d.visits);
  // Un passage appartient au secteur de sa porte (même si la porte a changé de secteur depuis).
  const doorSector = new Map(d.doors.map((x) => [x.id, x.sectorId]));
  const sectorOf = (v) => doorSector.get(v.doorId) ?? v.sectorId;
  const bySector = d.sectors.map((s) => {
    const vs = d.visits.filter((v) => sectorOf(v) === s.id);
    const doors = d.doors.filter((x) => x.sectorId === s.id);
    const st = sectorStats(doors, indexVisits(vs));
    return { id: s.id, name: s.name, area: s.area, doors: doors.length, toSee: st.absents, people: peopleOf(d, vs), ...totals(vs) };
  });
  // Par équipier : un don fait à deux compte pour moitié à chacun, et la somme tombe juste.
  const people = peopleOf(d, d.visits);
  const byMember = d.members.map((m) => {
    const p = people.find((x) => x.id === m.id) || { ...totals([]), share: 0, given: 0 };
    const stockIn = d.stock.filter((x) => x.memberId === m.id).reduce((s, x) => s + x.qty, 0);
    return { id: m.id, name: m.name, role: m.role, color: m.color, ...totals(p.visits || []), share: p.share, given: p.given, stockIn, calendarsLeft: Math.max(0, stockIn - p.given) };
  });
  const unassigned = people.find((x) => x.orphan) || null;
  const byTeam = teamsOf(d);
  // Absents encore à revoir, comptés comme sur la carte (une personne par logement).
  const st = sectorStats(d.doors, indexVisits(d.visits));
  const toSee = { people: st.absents, addresses: st.repasse };
  const days = [...groupBy(d.visits.filter((v) => v.result === 'donne'), (v) => new Date(v.ts).toISOString().slice(0, 10)).entries()]
    .map(([day, vs]) => ({ day, ...totals(vs) }))
    .sort((a, b) => a.day.localeCompare(b.day));
  const handed = handedIds(d.handovers);
  let handedAmount = 0;
  for (const h of d.handovers) handedAmount += h.counted ?? h.expected ?? 0;
  const cashHanded = d.handovers.reduce((s, h) => s + (h.counted ?? 0), 0);
  const cashExpected = all.especes;
  const diffs = d.handovers.reduce((s, h) => s + (h.diff || 0), 0);
  // Comparaison avec l'an dernier, sur les mêmes portes.
  const doorsById = new Map(d.doors.map((x) => [x.id, x]));
  let ly = 0, now = 0;
  const seen = new Set();
  for (const v of d.visits) {
    if (v.result !== 'donne') continue;
    const door = doorsById.get(v.doorId);
    if (!door?.lastYear?.amount) continue;
    now += v.amount || 0;
    if (!seen.has(door.id)) { ly += door.lastYear.amount; seen.add(door.id); }
  }
  const vsLastYear = ly ? Math.round(((now - ly) / ly) * 100) : null;
  const stockTotal = d.org?.stock || 0;
  const stockOut = d.stock.reduce((s, x) => s + x.qty, 0);
  const perCalendar = all.calendars ? Math.round(all.amount / all.calendars) : 0;
  return { all, bySector, byMember, byTeam, unassigned, toSee, perCalendar, days, handedCount: handed.size, handedAmount, cashHanded, cashExpected, diffs, vsLastYear, stockTotal, stockOut };
}

export function chequeList(d, visits = d.visits) {
  const doors = new Map(d.doors.map((x) => [x.id, x]));
  return visits
    .filter((v) => v.result === 'donne' && v.method === 'cheque')
    .map((v) => ({ ...v, address: doors.get(v.doorId) ? `${doors.get(v.doorId).num} ${doors.get(v.doorId).street}` : '' }));
}

export function csv(d) {
  const doors = new Map(d.doors.map((x) => [x.id, x]));
  const sectors = new Map(d.sectors.map((s) => [s.id, s]));
  const members = new Map(d.members.map((m) => [m.id, m]));
  const esc = (x) => {
    const s = x == null ? '' : String(x);
    return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const head = ['Date', 'Heure', 'Secteur', 'Numéro', 'Rue', 'Étage', 'Logement', 'Résultat', 'Montant (€)', 'Paiement', 'Calendriers', 'Nom', 'N° chèque', 'Équipe', 'Note'];
  const R = { donne: 'Donné', absent: 'Absent', refus: 'Refus', deja: 'Déjà pris' };
  const M = { especes: 'Espèces', carte: 'Carte', cheque: 'Chèque' };
  const rows = [...d.visits].sort((a, b) => a.ts - b.ts).map((v) => {
    const dt = new Date(v.ts);
    const door = doors.get(v.doorId);
    const r = v.rid ? door?.residents?.find((x) => x.id === v.rid) : null;
    const f = r ? r.floor : null;
    return [
      dt.toLocaleDateString('fr-FR'), dt.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
      sectors.get(v.sectorId)?.name, door?.num, door?.street, f == null ? '' : f === 0 ? 'RDC' : f < 0 ? 'Sous-sol' : f, v.unit, R[v.result],
      v.result === 'donne' ? ((v.amount || 0) / 100).toFixed(2).replace('.', ',') : '', v.result === 'donne' ? M[v.method] : '',
      v.result === 'donne' ? v.calendars ?? 1 : '', v.name, v.chequeNo,
      (v.by || []).map((id) => members.get(id)?.name).filter(Boolean).join(' & '), v.note,
    ].map(esc).join(';');
  });
  // BOM pour qu'Excel lise bien les accents.
  return '﻿' + [head.join(';'), ...rows].join('\r\n');
}
