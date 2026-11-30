// Choisir l'emplacement d'une porte sur la carte : on fait glisser la carte sous le repère,
// ou « C'est ici » pour prendre sa position. Sert à l'ajout d'une porte et pour en déplacer une.
import { useEffect, useRef, useState } from 'preact/hooks';
import maplibregl from 'maplibre-gl';
import { Icon } from '../ui/icons.jsx';
import { Button, IconButton, toast } from '../ui/ui.jsx';
import { buildStyle, tokens } from '../lib/mapstyle.js';
import { data, position } from '../lib/store.js';
import { centroid, sectorRings } from '../lib/geo.js';
import { openSheet } from '../lib/nav.js';
import { feel } from '../lib/feedback.js';
import { startGeo } from '../lib/geoloc.js';

const fc = (features) => ({ type: 'FeatureCollection', features });

/**
 * @param {object} o
 * @param {object} o.sector  secteur de la porte (contour et portes voisines pour se repérer)
 * @param {string} o.label   ce qu'on place, ex. « 19 rue des Lilas »
 * @param {[number,number]} [o.at]  point de départ (porte à déplacer)
 * @param {[number,number]} [o.near] point de départ si l'on n'a pas de position
 * @param {string} [o.doorId] porte déplacée (cachée parmi les voisines)
 * @param {(p:[number,number]) => void} o.onPick
 */
export function openPlacePicker(o) {
  openSheet(({ close }) => <PlacePicker {...o} close={close} />, { label: 'Choisir l\'emplacement', class: 'creator-sheet', noFocus: true });
}

function PlacePicker({ sector, label, at, near, doorId, onPick, close, confirm = 'Valider l\'emplacement' }) {
  const box = useRef();
  const mapRef = useRef();
  const [moving, setMoving] = useState(false);
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    const t = tokens();
    const pos = position.value && Date.now() - (position.value.ts || 0) < 120000 ? position.value.p : null;
    const start = at || pos || near || (sector?.polygon?.length ? centroid(sector.polygon) : [2.35, 46.6]);
    const map = new maplibregl.Map({
      container: box.current, style: buildStyle(t, { names: true }), center: start, zoom: at ? 18.2 : 17.6,
      attributionControl: false, pitchWithRotate: false, dragRotate: false, touchPitch: false, maxZoom: 20, fadeDuration: 120,
    });
    mapRef.current = map;
    window.__nokkPickMap = map;
    map.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: '© OpenStreetMap' }), 'bottom-right');
    map.touchZoomRotate.disableRotation();
    map.on('error', () => {});
    map.on('style.load', () => {
      const doors = data.value.doors.filter((d) => d.sectorId === sector?.id && d.id !== doorId);
      map.addSource('psector', { type: 'geojson', data: fc(sector?.polygon?.length > 2 ? [{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: sectorRings(sector.polygon, sector.holes) } }] : []) });
      const pts = fc(doors.map((d) => ({ type: 'Feature', properties: { num: String(d.num) }, geometry: { type: 'Point', coordinates: d.p } })));
      // Deux sources : si les lettres ne chargent pas (hors ligne), les points restent visibles.
      map.addSource('pdoors', { type: 'geojson', data: pts });
      map.addSource('pdoors-label', { type: 'geojson', data: pts });
      map.addSource('pme', { type: 'geojson', data: fc(position.value ? [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: position.value.p } }] : []) });
      map.addLayer({ id: 'pme', type: 'circle', source: 'pme', paint: { 'circle-radius': 7, 'circle-color': t.info || '#2f6fd6', 'circle-stroke-color': '#fff', 'circle-stroke-width': 2.5 } });
      map.addLayer({ id: 'psector', type: 'line', source: 'psector', paint: { 'line-color': t.coral, 'line-width': 2, 'line-dasharray': [3, 2], 'line-opacity': 0.7 } });
      map.addLayer({ id: 'pdoors', type: 'circle', source: 'pdoors', paint: { 'circle-radius': 5, 'circle-color': t.paper, 'circle-stroke-color': t.ink, 'circle-stroke-width': 1.3 } });
      map.addLayer({ id: 'pdoors-num', type: 'symbol', source: 'pdoors-label', minzoom: 16.5, layout: { 'text-field': ['get', 'num'], 'text-font': ['Noto Sans Bold'], 'text-size': 12, 'text-offset': [0, -1.2], 'text-allow-overlap': false }, paint: { 'text-color': t.ink, 'text-halo-color': t.paper, 'text-halo-width': 1.6 } });
    });
    map.on('movestart', () => setMoving(true));
    map.on('moveend', () => setMoving(false));
    return () => { map.remove(); mapRef.current = null; window.__nokkPickMap = null; };
  }, []);

  async function here() {
    setLocating(true);
    let p = position.value?.p;
    if (!p || Date.now() - (position.value.ts || 0) > 60000) {
      const ok = await startGeo();
      p = ok ? position.value?.p : null;
    }
    setLocating(false);
    if (!p) { toast('Position introuvable. Glissez la carte pour placer le repère.', { error: true }); return; }
    feel('tick');
    mapRef.current?.getSource('pme')?.setData(fc([{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: p } }]));
    mapRef.current?.easeTo({ center: p, zoom: Math.max(mapRef.current.getZoom(), 18), duration: 600 });
  }

  function done() {
    const map = mapRef.current;
    if (!map) return;
    const c = map.getCenter();
    feel('ok');
    close();
    onPick([c.lng, c.lat]);
  }

  return (
    <div class="creator place-picker" data-testid="place-picker">
      <div ref={box} class="creator-map" data-free aria-label="Carte pour placer la porte" role="region" />
      <div class={'pick-pin' + (moving ? ' up' : '')} aria-hidden="true"><Icon name="door" size={18} /><i /></div>
      <div class="creator-top">
        <div class="creator-hint">
          <Icon name="target" />
          <span>Glissez la carte pour mettre le repère sur <b>{label}</b></span>
        </div>
        <IconButton icon="x" label="Fermer" onClick={close} />
      </div>
      <div class="creator-bottom">
        <div class="creator-bar">
          <Button kind="ghost small" icon="locate" disabled={locating} onClick={here} data-testid="pick-here">{locating ? 'Position…' : 'Ma position'}</Button>
          <Button kind="coral small" onClick={done} data-testid="pick-done">{confirm}</Button>
        </div>
      </div>
    </div>
  );
}
