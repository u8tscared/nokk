// Statistiques : l'endroit unique où retrouver tous les chiffres de la tournée.
// Tout est recalculé depuis le journal des passages, comme les comptes.
import { useMemo, useState } from 'preact/hooks';
import { Icon } from '../ui/icons.jsx';
import { Avatar, DotIcon, Empty, Button } from '../ui/ui.jsx';
import { data, me } from '../lib/store.js';
import { formatEuro } from '../lib/model.js';
import { breakdown } from '../lib/compta.js';
import { go, allowed } from '../lib/nav.js';
import { feel } from '../lib/feedback.js';
import { settings } from '../lib/store.js';
import { journalFilter } from './Money.jsx';
import { SeriesCard, openSerie } from './Series.jsx';
import { mySerie } from '../lib/series.js';

const euro = (c) => formatEuro(c);
const plural = (n, one, many = one + 's') => `${n} ${n > 1 ? many : one}`;

function openJournal(filter) {
  feel('tap');
  journalFilter.value = filter;
  go('journal');
}

export function StatsScreen() {
  const d = data.value;
  const b = useMemo(() => breakdown(d), [d]);
  const passages = d.visits.filter((v) => !v.closed).length;
  const can = (r) => allowed(r, me.value, settings.value.simple);
  if (!passages) {
    return (
      <div class="page rise">
        <div class="page-head"><div><h1>Statistiques</h1><div class="sub">Tous les chiffres de la tournée, au même endroit</div></div></div>
        <div class="card"><Empty icon="chart" title="Pas encore de chiffres" text="Dès la première porte saisie, vous verrez ici les dons, les calendriers par personne et les absents à revoir." action={<Button kind="soft" onClick={() => go('carte')}>Aller sur la carte</Button>} /></div>
      </div>
    );
  }
  const results = [
    ['donne', 'Donné', b.all.donne, 'ok'],
    ['absent', 'Absent', b.all.absent, 'warn'],
    ['refus', 'Refus', b.all.refus, 'bad'],
    ['deja', 'Déjà pris', b.all.deja, 'muted'],
  ];
  const members = b.byMember.filter((m) => m.donne + m.absent + m.refus + m.deja > 0).sort((x, y) => y.given - x.given || y.share - x.share);
  if (b.unassigned) members.push(b.unassigned);
  const teams = b.byTeam.filter((t) => t.members.length > 1);
  // Mon binôme : celui de ce soir, sinon celui avec qui j'ai le plus tourné.
  const crew = (d.crew?.length ? d.crew : [d.meId]).filter(Boolean);
  const crewKey = [...crew].sort().join('+');
  const pair = teams.find((t) => t.key === crewKey) || teams.find((t) => t.ids.includes(d.meId)) || null;
  return (
    <div class="page rise" data-testid="stats">
      <div class="page-head">
        <div><h1>Statistiques</h1><div class="sub">Tout vient du journal · {plural(passages, 'passage')}</div></div>
        <Button kind="small soft" icon="list" onClick={() => openJournal('all')}>Journal</Button>
      </div>

      <div class="kpis">
        <div class="kpi main" data-testid="stats-calendars"><div class="tiny">Calendriers donnés</div><div class="big-num">{b.all.calendars}</div><div class="tiny">{euro(b.perCalendar)} par calendrier · {plural(b.all.count, 'don')}</div></div>
        <div class="kpi"><div class="tiny muted">Total collecté</div><div class="big-num">{euro(b.all.amount)}</div><div class="tiny muted">{euro(b.all.average)} par don · {b.all.rate} % des portes ouvertes donnent</div></div>
        <button class="kpi" onClick={() => openJournal('absent')} data-testid="stats-absents"><div class="tiny muted">Absents à revoir</div><div class="big-num">{b.toSee.people}</div><div class="tiny muted">{b.toSee.people === b.toSee.addresses ? 'personnes encore absentes' : `à ${plural(b.toSee.addresses, 'adresse')}`}</div></button>
      </div>

      {pair && <PairCard t={pair} />}

      <div class="cols-2">
        <div>
          <SeriesCard />
          <div class="card" data-testid="stats-members">
            <div class="card-title">Calendriers par personne</div>
            <div class="list">
              {members.map((m) => (
                <div class="row" key={m.id} data-testid={m.orphan ? 'stats-unassigned' : undefined}>
                  {m.orphan ? <DotIcon icon="user" tone="muted" sm /> : <Avatar m={m} />}
                  <span class="grow"><span class="t">{m.name}</span><span class="s">{plural(m.donne, 'don')} · {plural(m.absent, 'absent')}</span></span>
                  <span class="end right"><b>{plural(m.given, 'cal.', 'cal.')}</b><span class="tiny muted" style={{ display: 'block' }}>{euro(m.share)}</span></span>
                </div>
              ))}
            </div>
            <p class="tiny muted">Un don fait à deux compte pour moitié à chacun, et les parts tombent juste sur le total.{b.unassigned ? ' « Non attribué » : passages saisis sans nom, ou par un équipier retiré.' : ''}</p>
          </div>
          {teams.length > 0 && (
            <div class="card" data-testid="stats-teams">
              <div class="card-title">Par binôme</div>
              <div class="list">
                {teams.map((t) => (
                  <div class="row" key={t.key}>
                    <span class="avatars">{t.members.map((m) => <Avatar m={m} key={m.id} />)}</span>
                    <span class="grow"><span class="t">{t.members.map((m) => m.name.split(' ')[0]).join(' & ')}</span><span class="s">{plural(t.donne, 'don')} · {euro(t.amount)}{t.people.length > 1 ? ' · ' + t.people.map((p) => `${p.name.split(' ')[0]} ${p.given}`).join(' + ') : ''}</span></span>
                    <span class="end"><b>{plural(t.calendars, 'cal.', 'cal.')}</b></span>
                  </div>
                ))}
              </div>
            </div>
          )}
          <div class="card">
            <div class="card-title">Par jour</div>
            <div class="list">
              {b.days.slice().reverse().map((x) => (
                <div class="row" key={x.day}><span class="grow"><span class="t">{new Date(x.day).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}</span><span class="s">{plural(x.count, 'don')} · {plural(x.calendars, 'calendrier')}</span></span><span class="end">{euro(x.amount)}</span></div>
              ))}
            </div>
          </div>
        </div>
        <div>
          <div class="card" data-testid="stats-passages">
            <div class="card-title">Tous les passages</div>
            <div class="list">
              {results.map(([k, l, n, tone]) => (
                <button class="row" key={k} onClick={() => openJournal(k)} data-testid={'stats-result-' + k}>
                  <span class={'hdot st-' + k} />
                  <span class="grow t">{l}</span>
                  <span class="end"><b>{n}</b></span>
                  <Icon name="chevR" class="chev" />
                </button>
              ))}
            </div>
            <p class="tiny muted">Chaque passage compte, comme dans le journal : un absent revu puis qui donne fait 1 absent et 1 don. Les « absents à revoir » ne gardent que ceux qu'il faut encore revoir, logement par logement.</p>
          </div>
          <div class="card">
            <div class="card-title">Par secteur</div>
            <p class="tiny muted">Touchez un secteur pour voir qui a fait quoi.</p>
            <div class="list">
              {b.bySector.map((s) => <SectorRow s={s} key={s.id} />)}
            </div>
          </div>
          {(can('comptes') || can('exports')) && (
            <div class="card tight">
              <div class="list">
                {can('comptes') && <button class="row" onClick={() => go('comptes')}><DotIcon icon="cash" tone="ok" sm /><span class="grow"><span class="t">Comptes et caisses</span><span class="s">Ce qui a été remis, ce qui reste en poche</span></span><Icon name="chevR" class="chev" /></button>}
                {can('exports') && <button class="row" onClick={() => go('exports')}><DotIcon icon="file" tone="coral" sm /><span class="grow"><span class="t">Exporter le détail</span><span class="s">Bilan PDF, tableur ligne par ligne</span></span><Icon name="chevR" class="chev" /></button>}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// Un secteur : ses chiffres, et en le touchant, qui a fait quoi.
function SectorRow({ s }) {
  const [open, setOpen] = useState(false);
  const has = s.people.length > 0;
  return (
    <div class="sector-stat">
      <button class="row" onClick={() => { if (!has) return; feel('tick'); setOpen(!open); }} aria-expanded={has ? (open ? 'true' : 'false') : undefined} data-testid={'stats-sector-' + s.id}>
        <span class="grow"><span class="t">{s.name}{s.area ? ' · ' + s.area : ''}</span><span class="s">{plural(s.calendars, 'cal.', 'cal.')} · {plural(s.count, 'don')} · {s.toSee} à revoir</span></span>
        <span class="end">{euro(s.amount)}</span>
        {has && <Icon name={open ? 'chevD' : 'chevR'} class="chev" />}
      </button>
      {open && (
        <div class="list sector-people" data-testid={'stats-sector-people-' + s.id}>
          {s.people.map((m) => (
            <div class="row" key={m.id}>
              <Avatar m={m} />
              <span class="grow"><span class="t">{m.name}</span><span class="s">{plural(m.donne, 'don')} · {plural(m.absent, 'absent')}</span></span>
              <span class="end right"><b>{plural(m.given, 'cal.', 'cal.')}</b><span class="tiny muted" style={{ display: 'block' }}>{euro(m.share)}</span></span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// Le binôme en grand : le total à deux, la centaine en cours, et la part de chacun (qui tombe juste).
function PairCard({ t }) {
  const r = mySerie.value;
  const serie = r && r.crew.length === t.ids.length && r.crew.every((x) => t.ids.includes(x)) ? r : null;
  return (
    <div class="card pair-card" data-testid="stats-pair">
      <div class="hrow between">
        <span class="hrow"><span class="avatars">{t.members.map((m) => <Avatar m={m} key={m.id} />)}</span><span class="card-title">{t.members.map((m) => m.name.split(' ')[0]).join(' & ')}</span></span>
        <span class="tiny muted">ensemble</span>
      </div>
      <div class="hrow between pair-nums">
        <div><div class="big-num" data-testid="stats-pair-calendars">{t.calendars}</div><div class="tiny muted">calendriers à deux</div></div>
        <div class="right"><div class="big-num">{euro(t.amount)}</div><div class="tiny muted">{plural(t.count, 'don')}</div></div>
      </div>
      {t.people.length > 1 && <div class="small muted" data-testid="stats-pair-people">{t.people.map((p) => `${p.name.split(' ')[0]} ${p.given}`).join(' + ')} = {t.people.reduce((s, p) => s + p.given, 0)}</div>}
      {serie && (
        <button class="row pair-serie" onClick={() => { feel('tap'); openSerie(serie.s.id); }} data-testid="stats-pair-serie">
          <span class="grow"><span class="t">Centaine en cours</span><span class="s">encore {serie.left} · {euro(serie.amount)}</span></span>
          <span class="end"><b>{serie.calendars}/{serie.size}</b></span>
          <Icon name="chevR" class="chev" />
        </button>
      )}
    </div>
  );
}
