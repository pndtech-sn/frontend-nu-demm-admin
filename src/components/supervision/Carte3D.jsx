import { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { ETATS, centreRegion } from './etatRegions';

/**
 * Vue 3D sur une vraie carte (rues, quartiers, noms de lieux, bâtiments en relief quand on zoome) :
 * - chaque région est une zone transparente bordée de la couleur de son état (on voit la carte à travers) ;
 * - une colonne au centre de chaque région monte selon la valeur choisie (trajets en direct, clients en attente,
 *   demandes des 7 derniers jours) ;
 * - chaque course en direct est un point à sa vraie position (orange = attend un chauffeur, vert = en cours, rouge = problème).
 * Carte : OpenFreeMap (données OpenStreetMap, gratuite, sans clé). Si elle ne répond pas : tuiles OpenStreetMap simples.
 */
const CARTE_DETAILLEE = 'https://tiles.openfreemap.org/styles/liberty';
const CARTE_SIMPLE = {
  version: 8,
  sources: {
    osm: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 19,
      attribution: '© OpenStreetMap' },
  },
  layers: [{ id: 'osm', type: 'raster', source: 'osm' }],
};

/** Tout le Sénégal [ouest, sud], [est, nord] */
const BORNES = [[-17.6, 12.25], [-11.3, 16.75]];
const VUE = { padding: 30, pitch: 52, bearing: -12 };
const HAUTEUR_MAX = 60000; // mètres : la colonne de la région la plus chargée, vue de tout le Sénégal
/** Plus on s'approche, plus les colonnes sont basses : la carte reste lisible */
const HAUTEUR_SELON_ZOOM = ['interpolate', ['linear'], ['zoom'],
  6, ['get', 'hauteur'], 9, ['*', ['get', 'hauteur'], 0.25], 12, ['*', ['get', 'hauteur'], 0.03]];

const centre = centreRegion;
/** Au-delà, on est dans une ville : plus de colonnes, place aux rues, aux bâtiments et aux courses */
const ZOOM_COLONNES = 9.2;

/** Carré autour d'un point (colonne) : demi-côté en degrés */
function carre([lng, lat], d) {
  const e = d / Math.cos((lat * Math.PI) / 180);
  return [[[lng - e, lat - d], [lng + e, lat - d], [lng + e, lat + d], [lng - e, lat + d], [lng - e, lat - d]]];
}

function donnees(contours, etats, valeur, zone, items) {
  const max = Math.max(1, ...contours.map(c => valeur(c.code)));
  const prop = c => {
    const v = valeur(c.code);
    return {
      code: c.code, nom: c.nom, valeur: v,
      couleur: ETATS[etats[c.code]?.etat || 'GRIS'].couleur,
      hauteur: v ? 2500 + (v / max) * HAUTEUR_MAX : 0,
      autre: zone && zone !== c.code ? 1 : 0,
    };
  };
  return {
    regions: { type: 'FeatureCollection', features: contours.map(c => ({ type: 'Feature', properties: prop(c),
      geometry: { type: 'MultiPolygon', coordinates: c.polygones } })) },
    colonnes: { type: 'FeatureCollection', features: contours.map(c => ({ type: 'Feature', properties: prop(c),
      geometry: { type: 'Polygon', coordinates: carre(centre(c), 0.045) } })).filter(f => f.properties.hauteur > 0) },
    courses: { type: 'FeatureCollection', features: items.map(it => {
      const p = it.driver || it.pickup;
      if (!p) return null;
      const couleur = it.alertes?.length ? '#dc2626' : it.status === 'EN_ATTENTE' ? '#f59e0b' : '#16a34a';
      return { type: 'Feature', properties: { couleur }, geometry: { type: 'Point', coordinates: [p.lng, p.lat] } };
    }).filter(Boolean) },
  };
}

const webglPossible = () => {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); }
  catch { return false; }
};

/** La carte détaillée répond-elle ? (sinon on prend les tuiles simples) */
async function styleCarte() {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 4000);
    const r = await fetch(CARTE_DETAILLEE, { signal: ctrl.signal });
    clearTimeout(t);
    if (r.ok) return await r.json();
  } catch { /* hors ligne ou bloquée */ }
  return CARTE_SIMPLE;
}

export default function Carte3D({ contours, etats, items, valeur, libelle, zone, onZone }) {
  const boite = useRef(null);
  const carte = useRef(null);
  const etiquettes = useRef([]);
  const derniers = useRef({});
  const [erreur, setErreur] = useState(webglPossible() ? null : 'Cet ordinateur ne peut pas afficher la 3D (WebGL désactivé).');
  derniers.current = { contours, etats, items, valeur, zone, onZone, libelle };

  // Création de la carte (une fois)
  useEffect(() => {
    if (erreur || !boite.current) return undefined;
    let map, fini = false;
    styleCarte().then(style => {
      if (fini || !boite.current) return;
      try {
        map = new maplibregl.Map({ container: boite.current, style, bounds: BORNES, fitBoundsOptions: VUE,
          pitch: VUE.pitch, bearing: VUE.bearing, maxPitch: 75, attributionControl: { compact: true } });
      } catch (e) { setErreur('La vue 3D ne peut pas s\'afficher ici : ' + e.message); return; }
      carte.current = map;
      map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
      const bulle = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 8 });
      map.on('load', () => {
        const d = derniers.current, x = donnees(d.contours, d.etats, d.valeur, d.zone, d.items);
        // Nos couches passent sous les noms de lieux de la carte (qui restent lisibles)
        const avant = map.getStyle().layers.find(l => l.type === 'symbol')?.id;
        map.addSource('regions', { type: 'geojson', data: x.regions });
        map.addSource('colonnes', { type: 'geojson', data: x.colonnes });
        map.addSource('courses', { type: 'geojson', data: x.courses });
        map.addLayer({ id: 'regions-fond', type: 'fill', source: 'regions', paint: {
          'fill-color': ['get', 'couleur'],
          'fill-opacity': ['case', ['==', ['get', 'autre'], 1], 0.05, ['interpolate', ['linear'], ['zoom'], 6, 0.34, 10, 0.1, 13, 0.04]],
        } }, avant);
        map.addLayer({ id: 'regions-bord', type: 'line', source: 'regions', paint: {
          'line-color': ['get', 'couleur'], 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 2, 10, 3.5],
          'line-opacity': ['case', ['==', ['get', 'autre'], 1], 0.35, 0.95],
        } }, avant);
        map.addLayer({ id: 'colonnes-3d', type: 'fill-extrusion', source: 'colonnes', maxzoom: ZOOM_COLONNES, paint: {
          'fill-extrusion-color': ['get', 'couleur'],
          'fill-extrusion-height': HAUTEUR_SELON_ZOOM,
          'fill-extrusion-base': 0,
          'fill-extrusion-opacity': 0.88,
        } });
        map.addLayer({ id: 'courses', type: 'circle', source: 'courses', paint: {
          'circle-color': ['get', 'couleur'],
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 6, 4, 12, 8, 16, 11],
          'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2,
          'circle-pitch-alignment': 'map',
        } });
        const choisir = e => { const f = e.features?.[0]; if (f) derniers.current.onZone(f.properties.code); };
        map.on('click', 'regions-fond', choisir);
        map.on('click', 'colonnes-3d', choisir);
        map.on('mousemove', 'regions-fond', e => {
          const f = e.features?.[0]; if (!f) return;
          map.getCanvas().style.cursor = 'pointer';
          const r = derniers.current.etats[f.properties.code];
          bulle.setLngLat(e.lngLat).setHTML(
            `<b>${f.properties.nom}</b> · ${ETATS[r?.etat || 'GRIS'].texte}<br>${derniers.current.libelle} : <b>${f.properties.valeur}</b>`
            + (r ? `<br>${r.attente} en attente · ${r.enCours} en cours<br>${r.libres} chauffeur(s) libre(s) / ${r.enLigne} en ligne` : '')
          ).addTo(map);
        });
        map.on('mouseleave', 'regions-fond', () => { map.getCanvas().style.cursor = ''; bulle.remove(); });
        majEtiquettes();
        if (d.zone) cadrer(d.zone, 0);
      });
      map.on('error', e => {
        if (e?.error?.message && /webgl|context/i.test(e.error.message)) setErreur('La vue 3D ne peut pas s\'afficher : ' + e.error.message);
      });
    });
    return () => { fini = true; etiquettes.current.forEach(m => m.remove()); map?.remove(); carte.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Nom + valeur de chaque région, au pied de sa colonne */
  function majEtiquettes() {
    const map = carte.current; if (!map) return;
    etiquettes.current.forEach(m => m.remove());
    const d = derniers.current;
    etiquettes.current = d.contours.map(c => {
      const el = document.createElement('div');
      el.className = 'sv3d-etiquette' + (d.zone && d.zone !== c.code ? ' attenue' : '');
      el.innerHTML = `<b>${c.nom}</b><span>${d.valeur(c.code)}</span>`;
      // Lu au moment du clic (la région déjà choisie peut avoir changé depuis)
      el.addEventListener('click', e => { e.stopPropagation(); derniers.current.onZone(c.code); });
      return new maplibregl.Marker({ element: el, anchor: 'top', offset: [0, 6] }).setLngLat(centre(c)).addTo(map);
    });
  }

  function cadrer(code, duree = 900) {
    const map = carte.current; if (!map) return;
    const c = derniers.current.contours.find(x => x.code === code);
    if (c) map.fitBounds([[c.cadre[0], c.cadre[1]], [c.cadre[2], c.cadre[3]]], { ...VUE, padding: 40, duration: duree });
    else map.fitBounds(BORNES, { ...VUE, duration: duree });
  }

  // Mise à jour des données à chaque rafraîchissement
  useEffect(() => {
    const map = carte.current;
    if (!map || !map.getSource('regions')) return;
    const x = donnees(contours, etats, valeur, zone, items);
    map.getSource('regions').setData(x.regions);
    map.getSource('colonnes').setData(x.colonnes);
    map.getSource('courses').setData(x.courses);
    majEtiquettes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contours, etats, items, valeur, zone]);

  // Zone choisie : la caméra s'y pose
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (carte.current?.getSource('regions')) cadrer(zone); }, [zone]);

  if (erreur) return <div className="sv-carte-vide">🧊 {erreur} Utilisez la vue 2D.</div>;
  return <div ref={boite} className="sv3d" aria-label="Vue 3D des régions sur la carte" />;
}
