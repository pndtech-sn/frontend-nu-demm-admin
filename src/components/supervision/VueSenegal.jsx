import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { MapContainer, TileLayer, GeoJSON, Marker, CircleMarker, Tooltip, useMap } from 'react-leaflet';
import L from 'leaflet';
import { apiFiche } from '../../services/api';
import { SENEGAL } from '../carteIcones';
import { ETATS, centreRegion } from './etatRegions';

const Carte3D = lazy(() => import('./Carte3D'));

/** Valeur montrée par la hauteur (3D) et dans les étiquettes */
const MESURES = [
  ['DIRECT', 'Trajets en direct'],
  ['ATTENTE', 'Clients en attente'],
  ['DEMANDES', 'Demandes (7 jours)'],
];

/** La couleur de l'état est la pastille devant le nom : trier par « Région » range les urgences en premier */
const COLONNES = [
  ['etat', 'Région'], ['attente', 'En attente'], ['enCours', 'En cours'], ['libres', 'Libres / en ligne'], ['alertes', 'Alertes'],
];

function Cadrer({ contours, zone }) {
  const map = useMap();
  useEffect(() => {
    const c = contours.find(x => x.code === zone);
    map.flyToBounds(c ? [[c.cadre[1], c.cadre[0]], [c.cadre[3], c.cadre[2]]] : SENEGAL, { padding: [16, 16], duration: 0.7 });
  }, [zone, contours, map]);
  return null;
}

const etiquette = (nom, valeur, attenue) => L.divIcon({
  className: '',
  html: `<div class="sv-etiquette${attenue ? ' attenue' : ''}"><b>${nom}</b><span>${valeur}</span></div>`,
  iconSize: [0, 0],
});

export default function VueSenegal({ contours, etats, items, zone, onZone, onVoir, dark }) {
  const [vue, setVue] = useState(() => { try { return localStorage.getItem('nd-supervision-vue') || '2D'; } catch { return '2D'; } });
  const [mesure, setMesure] = useState('DIRECT');
  const [demandes, setDemandes] = useState(null);
  const [tri, setTri] = useState(['etat', 1]);

  const changerVue = v => { setVue(v); try { localStorage.setItem('nd-supervision-vue', v); } catch { /* stockage bloqué */ } };

  // Demandes des 7 derniers jours par région (seulement si on les affiche)
  useEffect(() => {
    if (mesure !== 'DEMANDES' || demandes) return;
    apiFiche.carte(7).then(d => {
      const parNom = {};
      (d?.regions || []).forEach(r => { parNom[r.region] = r.demandes; });
      setDemandes(parNom);
    }).catch(() => setDemandes({}));
  }, [mesure, demandes]);

  const valeur = useMemo(() => code => {
    const e = etats[code];
    if (!e) return 0;
    if (mesure === 'ATTENTE') return e.attente;
    if (mesure === 'DEMANDES') return demandes?.[e.nom] ?? 0;
    return e.activite;
  }, [etats, mesure, demandes]);
  const libelle = MESURES.find(m => m[0] === mesure)[1];

  const lignes = useMemo(() => {
    const [cle, sens] = tri;
    return Object.values(etats).sort((a, b) => {
      if (cle === 'nom') return a.nom.localeCompare(b.nom) * sens;
      if (cle === 'etat') return (ETATS[a.etat].rang - ETATS[b.etat].rang) * sens || b.activite - a.activite || a.nom.localeCompare(b.nom);
      if (cle === 'alertes') return (b.sos + b.problemes - a.sos - a.problemes) * sens || a.nom.localeCompare(b.nom);
      if (cle === 'attente') return (b.attente - a.attente || b.attenteMax - a.attenteMax) * sens || a.nom.localeCompare(b.nom);
      return (b[cle] - a[cle]) * sens || a.nom.localeCompare(b.nom);
    });
  }, [etats, tri]);

  const style = code => {
    const e = etats[code];
    const choisie = zone === code;
    return {
      color: choisie ? '#1e1b4b' : ETATS[e?.etat || 'GRIS'].couleur,
      weight: choisie ? 3 : 1.2,
      fillColor: ETATS[e?.etat || 'GRIS'].couleur,
      fillOpacity: zone && !choisie ? 0.12 : e?.etat === 'GRIS' ? 0.18 : 0.38,
    };
  };
  // Clé qui change avec les états : la couche des régions est redessinée avec les bonnes couleurs
  const cleCouleurs = contours.map(c => `${c.code}${etats[c.code]?.etat}`).join() + zone;
  const nomZone = contours.find(c => c.code === zone)?.nom;

  return (
    <div className="sv-vue">
      <div className="nd-card sv-vue-carte">
        <div className="sv-vue-barre">
          <div className="sv-chips" style={{ padding: 0 }}>
            <button type="button" className={`sv-chip ${vue === '2D' ? 'active' : ''}`} onClick={() => changerVue('2D')}>🗺 2D</button>
            <button type="button" className={`sv-chip ${vue === '3D' ? 'active' : ''}`} onClick={() => changerVue('3D')}>🧊 3D</button>
          </div>
          <select className="nd-input nd-select" style={{ width: 200 }} value={mesure} onChange={e => setMesure(e.target.value)} aria-label="Valeur affichée">
            {MESURES.map(([id, nom]) => <option key={id} value={id}>{nom}</option>)}
          </select>
          {zone
            ? <button type="button" className="nd-btn nd-btn-outline nd-btn-sm" onClick={() => onZone('')}>↩ Tout le Sénégal</button>
            : <span className="nd-cell-sub">Cliquez sur une région pour la choisir</span>}
        </div>
        {!contours.length ? <div className="sv-carte-vide">Chargement des régions…</div>
          : vue === '3D' ? (
            <Suspense fallback={<div className="sv-carte-vide">Chargement de la vue 3D…</div>}>
              <Carte3D contours={contours} etats={etats} items={items} valeur={valeur} libelle={libelle}
                zone={zone} onZone={c => onZone(c === zone ? '' : c)} dark={dark} />
            </Suspense>
          ) : (
            <MapContainer className="sv-vue-leaflet" bounds={SENEGAL} scrollWheelZoom zoomSnap={0.25}>
              <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="© OpenStreetMap" opacity={dark ? 0.5 : 0.8} />
              <Cadrer contours={contours} zone={zone} />
              {contours.map(c => (
                <GeoJSON key={c.code + cleCouleurs} data={{ type: 'MultiPolygon', coordinates: c.polygones }} style={() => style(c.code)}
                  eventHandlers={{ click: () => onZone(c.code === zone ? '' : c.code) }}>
                  <Tooltip sticky>
                    <b>{c.nom}</b> · {ETATS[etats[c.code]?.etat || 'GRIS'].texte}<br />
                    {etats[c.code]?.attente ?? 0} en attente · {etats[c.code]?.enCours ?? 0} en cours<br />
                    {etats[c.code]?.libres ?? 0} chauffeur(s) libre(s) / {etats[c.code]?.enLigne ?? 0} en ligne
                  </Tooltip>
                </GeoJSON>
              ))}
              {contours.map(c => (
                <Marker key={'e' + c.code} interactive={false}
                  position={[centreRegion(c)[1], centreRegion(c)[0]]}
                  icon={etiquette(c.nom, valeur(c.code), zone && zone !== c.code)} />
              ))}
              {items.map(it => {
                const p = it.driver || it.pickup;
                if (!p) return null;
                const couleur = it.alertes?.length ? '#dc2626' : it.status === 'EN_ATTENTE' ? '#f59e0b' : '#16a34a';
                return <CircleMarker key={`${it.kind}-${it.id}`} center={[p.lat, p.lng]} radius={it.status === 'EN_ATTENTE' ? 6 : 4.5}
                  pathOptions={{ color: '#fff', weight: 1.5, fillColor: couleur, fillOpacity: 1 }} />;
              })}
            </MapContainer>
          )}
        <div className="sv-vue-legende">
          {Object.entries(ETATS).map(([k, e]) => <span key={k}><i style={{ background: e.couleur }} />{e.texte}</span>)}
          <span className="sv-vue-sep" />
          <span><i className="rond" style={{ background: '#f59e0b' }} />Client en attente</span>
          <span><i className="rond" style={{ background: '#16a34a' }} />Trajet en cours</span>
          <span><i className="rond" style={{ background: '#dc2626' }} />Problème</span>
          {vue === '3D' && <span className="nd-cell-sub">Colonnes = {libelle.toLowerCase()} · clic droit + glisser pour tourner · zoomez sur une ville pour voir les bâtiments</span>}
        </div>
      </div>

      <div className="nd-card sv-vue-table">
        <div className="nd-card-header">
          <span className="nd-card-title">Régions en direct{nomZone ? ` · ${nomZone}` : ''}</span>
          <span className="nd-cell-sub">Cliquez sur un titre pour trier</span>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table className="nd-table sv-regions">
            <thead>
              <tr>
                {COLONNES.map(([cle, nom]) => (
                  <th key={cle} onClick={() => setTri(([c, s]) => [cle, c === cle ? -s : 1])} style={{ cursor: 'pointer' }}
                    aria-sort={tri[0] === cle ? (tri[1] === 1 ? 'ascending' : 'descending') : undefined}>
                    {nom}{tri[0] === cle ? (tri[1] === 1 ? ' ▾' : ' ▴') : ''}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {lignes.map(r => (
                <tr key={r.code} className={zone === r.code ? 'choisie' : ''} onClick={() => onZone(r.code === zone ? '' : r.code)}>
                  <td title={ETATS[r.etat].texte}>
                    <span className="sv-point" style={{ background: ETATS[r.etat].couleur }} /><b>{r.nom}</b>
                    {r.etat !== 'GRIS' && <small className="sv-etat-mot" style={{ color: ETATS[r.etat].couleur }}>{ETATS[r.etat].texte}</small>}
                  </td>
                  <td className={r.attente ? (r.attenteMax >= 5 ? 'rouge' : 'fort') : 'zero'}>
                    {r.attente}{r.attente ? <small> · {r.attenteMax} min</small> : ''}
                  </td>
                  <td className={r.enCours ? '' : 'zero'}>
                    {r.enCours ? <button type="button" className="sv-lien" title="Voir les trajets de la région"
                      onClick={e => { e.stopPropagation(); onVoir(r.code); }}>{r.enCours} →</button> : 0}
                  </td>
                  <td className={r.manque ? 'rouge' : r.enLigne ? '' : 'zero'}>{r.libres}<small> / {r.enLigne}</small></td>
                  <td className={r.sos || r.problemes ? 'rouge' : 'zero'}>
                    {r.sos ? `🆘 ${r.sos}` : ''}{r.sos && r.problemes ? ' · ' : ''}{r.problemes ? `⚠ ${r.problemes}` : ''}{!r.sos && !r.problemes ? '—' : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
