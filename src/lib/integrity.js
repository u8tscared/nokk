// Liaison des données : le journal, les immeubles, les secteurs et les statistiques doivent dire la même chose.
// Deux téléphones qui modifient le même immeuble, une porte rattachée à un autre secteur… peuvent laisser
// un passage « à part ». On répare tout seul, sans rien effacer :
//  - un passage qui désigne un habitant disparu de la liste des boîtes remet cet habitant dans la liste.
// (Le secteur d'un passage se lit sur sa porte, dans les statistiques.)
import { effect } from '@preact/signals';
import { data, setData } from './store.js';

export function repairData(d) {
  const doors = new Map((d.doors || []).map((x) => [x.id, x]));
  const addRes = new Map(); // doorId -> Map(rid -> resident)
  const visitFix = new Map(); // visitId -> patch
  for (const v of d.visits || []) {
    const door = doors.get(v.doorId);
    if (!door) continue;
    if (v.rid && !v.closed && !(door.residents || []).some((r) => r.id === v.rid)) {
      if (!addRes.has(door.id)) addRes.set(door.id, new Map());
      const m = addRes.get(door.id);
      // Le passage le plus récent donne le nom et le logement.
      const unit = v.unit && v.unit !== v.name && !/^Logt \d+$/.test(v.unit) ? v.unit : undefined;
      m.set(v.rid, { id: v.rid, name: v.name || m.get(v.rid)?.name || '', floor: null, ...(unit ? { unit } : {}) });
    }
  }
  const n = addRes.size + visitFix.size;
  if (!n) return { d, fixes: 0 };
  const out = { ...d };
  if (addRes.size) {
    out.doors = d.doors.map((x) => {
      const m = addRes.get(x.id);
      if (!m) return x;
      const residents = [...(x.residents || []), ...m.values()];
      return { ...x, residents, flats: Math.max(x.flats || 1, residents.length) };
    });
  }
  if (visitFix.size) out.visits = d.visits.map((v) => (visitFix.has(v.id) ? { ...v, ...visitFix.get(v.id) } : v));
  return { d: out, fixes: n };
}

let installed = false;
let timer = 0;
export function installRepair() {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  effect(() => {
    data.value; // à chaque changement (saisie, synchro) : on vérifie un peu plus tard
    clearTimeout(timer);
    timer = setTimeout(() => {
      const r = repairData(data.peek());
      if (r.fixes) setData(() => r.d);
    }, 400);
  });
}
