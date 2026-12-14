// Centaines : « Je commence ma centaine », le compteur 62/100, et le bilan de la centaine
// (total, moyenne par calendrier, 20 % gardés / 80 % reversés, billets à ranger pour la souche).
import { useState } from 'preact/hooks';
import { Icon } from '../ui/icons.jsx';
import { Button, IconButton, Seg, Bump, Stepper, Avatar, confetti, toast } from '../ui/ui.jsx';
import { data, setOrg, memberById } from '../lib/store.js';
import { formatEuro, DENOMS, countCash } from '../lib/model.js';
import { openSheet } from '../lib/nav.js';
import { feel } from '../lib/feedback.js';
import { inputKinds } from '../lib/keyboard.js';
import { activeSession } from '../lib/sessions.js';
import { series, mySerie, lastFullSerie, startNextSerie, startSerie, closeSerie, reopenSerie, removeSerie, patchSerie, serieSplit, keepPct, onSerieFull, SERIE_SIZE } from '../lib/series.js';

const euro = (c) => formatEuro(c);
const first = (n) => (n || '').split(' ')[0];
const crewNames = (ids) => ids.map((id) => first(memberById.value.get(id)?.name)).filter(Boolean).join(' & ');
const day = (t) => new Date(t).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });

// À 100 : on prévient et on ouvre le bilan.
onSerieFull((r) => {
  feel('done');
  confetti();
  toast(`Centaine terminée : ${r.calendars} calendriers`, { action: { label: 'Bilan', run: () => openSerie(r.s.id) }, duration: 8000 });
  openSerie(r.s.id);
});

function SerieProgress({ r, dark }) {
  const pct = Math.min(100, Math.round((r.calendars / r.size) * 100));
  return <div class={'serie-progress' + (dark ? ' dark' : '')} role="img" aria-label={`${r.calendars} calendriers sur ${r.size}`}><i style={{ width: pct + '%' }} /></div>;
}

/** Bandeau de la centaine en cours, sur la carte (en tournée ou pas). */
export function SerieBar({ dark }) {
  const r = mySerie.value;
  const prev = !r ? lastFullSerie.value : null;
  if (prev) {
    return (
      <button class={'serie-start' + (dark ? ' dark' : '')} onClick={() => { feel('done'); startNextSerie(prev); toast(`Centaine suivante commencée · ${crewNames(prev.crew)}`); }} data-testid="serie-next">
        <Icon name="calendar" size={16} /><span class="grow">Centaine terminée ({prev.calendars}) · commencer la suivante</span><Icon name="chevR" size={16} />
      </button>
    );
  }
  if (!r) {
    return (
      <button class={'serie-start' + (dark ? ' dark' : '')} onClick={() => { feel('tap'); openStartSerie(); }} data-testid="serie-start">
        <Icon name="calendar" size={16} /><span class="grow">Je commence ma centaine</span><Icon name="chevR" size={16} />
      </button>
    );
  }
  return (
    <button class={'serie-bar' + (dark ? ' dark' : '')} onClick={() => { feel('tap'); openSerie(r.s.id); }} data-testid="serie-bar">
      <span class="hrow between">
        <span><b data-testid="serie-count"><Bump value={r.calendars}>{r.calendars}</Bump></b><span class="muted"> / {r.size} calendriers</span></span>
        <span class="tiny muted">{r.left > 0 ? `encore ${r.left}` : 'terminée'}{r.label ? ` · série ${r.label}` : ''}</span>
      </span>
      <SerieProgress r={r} dark={dark} />
    </button>
  );
}

export function openStartSerie() {
  openSheet(({ close }) => <StartSerie close={close} />, { label: 'Commencer une centaine' });
}

function StartSerie({ close }) {
  const d = data.value;
  const def = (d.crew?.length ? d.crew : [d.meId]).filter(Boolean);
  const [crew, setCrew] = useState(def);
  const [label, setLabel] = useState('');
  const s = activeSession.value;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const since = s ? s.startedAt : null;
  const [from, setFrom] = useState('now');
  const members = d.members.filter((m) => !m.archived);
  const open = series.value.filter((r) => !r.done && r.crew.length === crew.length && r.crew.every((x) => crew.includes(x)));
  const toggle = (id) => { feel('tick'); setCrew(crew.includes(id) ? crew.filter((x) => x !== id) : [...crew, id]); };
  function go() {
    if (!crew.length) { toast('Choisissez au moins une personne', { error: true }); return; }
    startSerie({ crew, label, at: from === 'tour' && since ? since : Date.now() });
    feel('done');
    toast(`Centaine commencée · ${crewNames(crew)}`);
    close();
  }
  return (
    <div class="stack serie-new" data-testid="serie-start-sheet">
      <div class="sheet-head"><div><h2>Je commence ma centaine</h2><div class="small muted">Nouveau carton de {SERIE_SIZE} calendriers. Nokk compte et vous prévient à {SERIE_SIZE}.</div></div></div>
      <div>
        <div class="tiny muted" style={{ marginBottom: 6 }}>Avec qui ?</div>
        <div class="chips">
          {members.map((m) => (
            <button type="button" key={m.id} class="chip" aria-pressed={crew.includes(m.id) ? 'true' : 'false'} onClick={() => toggle(m.id)}>
              <Avatar m={m} /> {first(m.name)}
            </button>
          ))}
        </div>
      </div>
      {since && (
        <Seg label="À partir de" value={from} onChange={setFrom} options={[{ value: 'now', label: 'Maintenant' }, { value: 'tour', label: 'Début de la tournée' }]} />
      )}
      <label class="stack s8"><span class="tiny muted">N° de série (facultatif)</span>
        <input class="input" value={label} placeholder="ex. 78424" onInput={(e) => setLabel(e.currentTarget.value)} {...inputKinds.int} />
      </label>
      {open.length > 0 && <p class="tiny muted">La centaine en cours de cette équipe ({open[0].calendars}/{open[0].size}) sera terminée : son bilan reste dans Statistiques.</p>}
      <Button kind="coral full" icon="calendar" onClick={go} data-testid="serie-go">C'est parti</Button>
    </div>
  );
}

export function openSerie(id) {
  openSheet(({ close }) => <SerieSheet id={id} close={close} />, { label: 'Bilan de la centaine' });
}

function SerieSheet({ id, close }) {
  const r = series.value.find((x) => x.s.id === id);
  const [confirmDel, setConfirmDel] = useState(false);
  if (!r) return null;
  const pct = keepPct.value;
  const sp = serieSplit(r, pct);
  const counts = r.s.counts || {};
  const counted = countCash(counts);
  const touched = Object.values(counts).some((x) => +x > 0);
  const setCount = (v, n) => { feel('tick'); patchSerie(id, { counts: { ...counts, [v]: Math.max(0, n) } }); };
  const names = crewNames(r.crew);
  const status = r.full ? `Terminée ${day(r.endAt)}` : r.done ? `Arrêtée ${day(r.endAt)}` : `En cours · encore ${r.left}`;
  return (
    <div class="report serie-sheet" data-testid="serie-sheet">
      <div class="sheet-head">
        <div>
          <div class="tiny muted">Centaine · {names}{r.label ? ` · série ${r.label}` : ''}</div>
          <h2 data-testid="serie-sheet-count">{r.calendars} / {r.size} calendriers</h2>
          <div class="small muted">{status} · commencée {day(r.s.openedAt)}</div>
        </div>
      </div>
      <SerieProgress r={r} />
      <div class="report-grid">
        <div class="stat"><b data-testid="serie-total">{euro(r.amount)}</b><span>récoltés</span></div>
        <div class="stat"><b data-testid="serie-avg">{euro(r.perCalendar)}</b><span>en moyenne par calendrier</span></div>
      </div>
      <div class="serie-split" data-testid="serie-split">
        <div class="hrow between"><span>Part gardée</span><Stepper value={pct} min={0} max={50} step={5} format={(v) => v + ' %'} label="Part gardée" onChange={(v) => { feel('tick'); setOrg({ keepPct: v }); }} /></div>
        <div class="hrow between big"><span>Pour vous ({sp.pct} %)</span><b data-testid="serie-keep">{euro(sp.keep)}</b></div>
        <div class="hrow between big"><span>À reverser ({100 - sp.pct} %)</span><b data-testid="serie-give">{euro(sp.give)}</b></div>
        {(r.cheque > 0 || r.carte > 0) && <>
          {r.cheque > 0 && <div class="hrow between small"><span><Icon name="cheque" size={16} /> dont chèques ({r.nbCheques})</span><span>{euro(r.cheque)}</span></div>}
          {r.carte > 0 && <div class="hrow between small"><span><Icon name="card" size={16} /> dont carte</span><span>{euro(r.carte)}</span></div>}
          <div class="hrow between"><span><Icon name="coins" size={16} /> Espèces à reverser</span><b data-testid="serie-give-cash">{euro(sp.giveCash)}</b></div>
        </>}
        <div class="hrow between small muted"><span>Espèces encaissées</span><span>{euro(r.especes)}</span></div>
      </div>
      <div class="serie-count">
        <div class="count-head"><div class="card-title">Ranger les billets pour la souche</div>{touched && <button class="link-btn" onClick={() => patchSerie(id, { counts: {} })}>Remettre à zéro</button>}</div>
        <p class="tiny muted">Les 5 avec les 5, les 10 avec les 10… Comptez chaque paquet : Nokk compare avec les {euro(r.especes)} d'espèces de cette centaine.</p>
        <div class="denom-grid">{DENOMS.filter((x) => x.kind === 'billet').map((x) => <Tile x={x} n={+counts[x.v] || 0} set={setCount} key={x.v} />)}</div>
        <div class="denom-grid coins" style={{ marginTop: 8 }}>{DENOMS.filter((x) => x.kind === 'piece').map((x) => <Tile x={x} n={+counts[x.v] || 0} set={setCount} key={x.v} />)}</div>
        {touched && (
          <div class={'hrow between serie-diff ' + (counted === r.especes ? 'ok' : 'warn')} data-testid="serie-counted">
            <span>Compté {euro(counted)}</span>
            <b>{counted === r.especes ? 'Ça tombe juste' : counted > r.especes ? `${euro(counted - r.especes)} de plus` : `il manque ${euro(r.especes - counted)}`}</b>
          </div>
        )}
      </div>
      {r.full && !series.value.some((x) => x.s.openedAt > r.s.openedAt && x.crew.length === r.crew.length && x.crew.every((id) => r.crew.includes(id))) && (
        <Button kind="soft full" icon="calendar" onClick={() => { startNextSerie(r); feel('done'); toast(`Centaine suivante commencée · ${names}`); close(); }} data-testid="serie-next-sheet">Commencer la centaine suivante</Button>
      )}
      <div class="hrow" style={{ flexWrap: 'wrap' }}>
        {!r.done && <Button kind="ghost small" icon="check" onClick={() => { closeSerie(id); toast('Centaine arrêtée'); }} data-testid="serie-close">Arrêter cette centaine</Button>}
        {r.done && !r.full && <Button kind="ghost small" icon="repeat" onClick={() => { reopenSerie(id); toast('Centaine reprise'); }}>Reprendre</Button>}
        {!confirmDel
          ? <Button kind="ghost small" icon="trash" onClick={() => setConfirmDel(true)}>Supprimer</Button>
          : <Button kind="ghost small" icon="trash" onClick={() => { removeSerie(id); close(); toast('Centaine supprimée · les dons restent dans le journal'); }} data-testid="serie-del">Oui, supprimer (les dons restent)</Button>}
      </div>
      <Button kind="coral full" onClick={close} data-testid="serie-ok">OK</Button>
    </div>
  );
}

function Tile({ x, n, set }) {
  const label = x.v >= 1 ? x.v + ' €' : String(x.v).replace('0.', '0,') + ' €';
  return (
    <div class={'dtile ' + x.kind + (n ? ' on' : '')}>
      <div class="face"><span class="val">{label}</span><span class="sub num">{n ? euro(Math.round(x.v * 100) * n) : ''}</span></div>
      <div class="ctl">
        <IconButton icon="minus" label={`Retirer un ${x.kind} de ${label}`} onClick={() => set(x.v, n - 1)} disabled={!n} />
        <input class="input dn" aria-label={`Nombre de ${x.kind}s de ${label}`} value={n || ''} placeholder="0" onInput={(e) => set(x.v, parseInt(e.currentTarget.value.replace(/\D/g, '') || '0', 10))} {...inputKinds.int} />
        <IconButton icon="plus" label={`Ajouter un ${x.kind} de ${label}`} onClick={() => set(x.v, n + 1)} />
      </div>
    </div>
  );
}

/** Toutes les centaines, pour Statistiques. */
export function SeriesCard() {
  const rows = series.value.slice().sort((a, b) => (a.done - b.done) || b.s.openedAt - a.s.openedAt);
  return (
    <div class="card" data-testid="stats-series">
      <div class="hrow between"><div class="card-title">Centaines</div><Button kind="small soft" icon="plus" onClick={openStartSerie}>Commencer</Button></div>
      {!rows.length
        ? <p class="tiny muted">Touchez « Commencer » quand vous ouvrez un carton de {SERIE_SIZE} : Nokk compte les calendriers de votre binôme, d'une tournée à l'autre, et fait le bilan à {SERIE_SIZE} (moyenne, 20 % / 80 %, billets).</p>
        : (
          <div class="list">
            {rows.map((r) => (
              <button class="row" key={r.s.id} onClick={() => openSerie(r.s.id)} data-testid="serie-row">
                <span class="grow">
                  <span class="t">{crewNames(r.crew) || '—'}{r.label ? ` · série ${r.label}` : ''}</span>
                  <span class="s">{r.done ? (r.full ? 'terminée' : 'arrêtée') + ' ' + day(r.endAt) : 'en cours'} · {euro(r.perCalendar)}/cal.</span>
                  <SerieProgress r={r} />
                </span>
                <span class="end right"><b>{r.calendars}/{r.size}</b><span class="tiny muted" style={{ display: 'block' }}>{euro(r.amount)}</span></span>
                <Icon name="chevR" class="chev" />
              </button>
            ))}
          </div>
        )}
    </div>
  );
}
