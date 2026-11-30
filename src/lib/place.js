// Placer une porte à la main, et refaire le tracé d'un secteur sans perdre ce qui a été saisi.
import { nearestOnLine, inSector } from './geo.js';

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
export const doorKey = (d) => norm(d.street) + '|' + norm(d.num);

// Rattache un point à sa rue (pour que le parcours le range au bon endroit) : { p, snap, line, along }.
export function snapToStreet(sector, street, p) {
  const streets = sector?.streets || [];
  const s = streets.find((x) => norm(x.name) === norm(street));
  let best = null;
  (s?.lines || []).forEach((line, li) => {
    if (!line || line.length < 2) return;
    const r = nearestOnLine(p, line);
    if (!best || r.distance < best.distance) best = { ...r, li };
  });
  if (!best || best.distance > 120) return { p, snap: p, line: 0, along: 0 };
  return { p, snap: best.point, line: best.li, along: Math.round(best.along) };
}

// Nouveau tracé d'un secteur : on garde chaque porte déjà connue (passages, habitants, notes, place corrigée),
// on ajoute les numéros nouvellement trouvés, et on retire les portes sorties du secteur où personne n'est passé.
export function mergeSectorDoors({ sectorId, oldDoors, found, polygon, holes = [], visited = new Set() }) {
  const byKey = new Map(oldDoors.map((d) => [doorKey(d), d]));
  const ids = new Set(oldDoors.map((d) => d.id));
  const used = new Set();
  const doors = [];
  let added = 0;
  for (const f of found) {
    const old = byKey.get(doorKey(f));
    if (old && !used.has(old.id)) {
      used.add(old.id);
      // Une porte déplacée à la main garde sa place ; sinon on prend le rattachement à jour.
      doors.push(old.moved ? old : { ...old, snap: f.snap ?? old.snap, line: f.line ?? old.line, along: f.along ?? old.along });
      continue;
    }
    let id = sectorId + '-' + f.id;
    while (ids.has(id)) id += 'b';
    ids.add(id);
    doors.push({ ...f, id, sectorId });
    added++;
  }
  let removed = 0;
  for (const d of oldDoors) {
    if (used.has(d.id)) continue;
    if (visited.has(d.id) || inSector(d.p, polygon, holes)) doors.push(d);
    else removed++;
  }
  return { doors, added, removed };
}
