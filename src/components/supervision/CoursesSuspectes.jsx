import { useEffect, useState } from 'react';
import { apiAdmin, fmtDT, money } from '../../services/api';
import { Spinner } from '../ui';
import { useToast } from '../../context/AppContext';

const ONGLETS = [['A_VERIFIER', 'À vérifier'], ['FRAUDE', 'Fraudes'], ['NORMALE', 'Normales'], ['TOUS', 'Toutes']];
const km = v => (v == null ? '—' : `${String(v).replace('.', ',')} km`);

/**
 * Courses et livraisons qui ressemblent à de fausses courses (un ami commande, le chauffeur « termine » sans bouger
 * pour gonfler ses défis). Une alerte rouge ne compte pas pour les défis tant qu'elle n'est pas déclarée « Normale ».
 */
export default function CoursesSuspectes({ onFiche, onChange }) {
  const toast = useToast();
  const [statut, setStatut] = useState('A_VERIFIER');
  const [liste, setListe] = useState(null);
  const [notes, setNotes] = useState({});

  const charger = () => apiAdmin.suspectes(statut).then(setListe).catch(e => { toast(e.message, 'error'); setListe([]); });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setListe(null); charger(); }, [statut]);

  const trancher = async (s, decision) => {
    const note = (notes[s.id] || '').trim();
    if (decision === 'FRAUDE' && !note) { toast('Expliquez en une phrase pourquoi c\'est une fraude', 'warning'); return; }
    try {
      await apiAdmin.trancher(s.id, { statut: decision, note });
      toast(decision === 'NORMALE' ? 'Course déclarée normale : elle compte pour les défis'
        : decision === 'FRAUDE' ? 'Fraude enregistrée : la course ne comptera jamais pour les défis' : 'Alerte rouverte', 'success');
      charger();
      onChange?.();
    } catch (e) { toast(e.message, 'error'); }
  };

  return (
    <div className="nd-card">
      <div className="nd-card-header" style={{ flexWrap: 'wrap', gap: 10 }}>
        <span className="nd-card-title">🚩 Courses suspectes</span>
        <div className="sv-chips" style={{ padding: 0 }}>
          {ONGLETS.map(([id, nom]) => (
            <button key={id} type="button" className={`sv-chip ${statut === id ? 'active' : ''}`} onClick={() => setStatut(id)}>{nom}</button>
          ))}
        </div>
      </div>
      <div className="nd-card-body">
        <p className="sv-susp-aide">
          À la fin de chaque course et livraison, le serveur compare le trajet demandé avec la distance que le chauffeur a
          réellement parcourue. Une alerte <b style={{ color: '#dc2626' }}>rouge</b> (chauffeur presque immobile, terminée loin
          de la destination, trajet impossible) <b>ne compte pas pour les défis</b> tant que vous ne l'avez pas déclarée
          « Normale ». Une alerte <b style={{ color: '#f59e0b' }}>orange</b> (même client souvent, GPS coupé) compte, mais mérite un coup d'œil.
          Décidez avant le lundi 1 h : c'est l'heure du versement des bonus de la semaine.
        </p>
        {liste == null ? <Spinner center /> : !liste.length ? (
          <div className="sv-carte-vide" style={{ minHeight: 120 }}>✅ Aucune course dans cette rubrique.</div>
        ) : (
          <div className="sv-susp-liste">
            {liste.map(s => (
              <div key={s.id} className={`sv-susp ${s.gravite === 'HAUTE' ? 'haute' : 'moyenne'}`}>
                <div className="sv-susp-tete">
                  <b>{s.type === 'COURSE' ? '🚗 Course' : '📦 Livraison'} #{s.refId}</b>
                  <span className={`sv-etat ${s.gravite === 'HAUTE' ? 'rouge' : 'orange'}`}>
                    {s.gravite === 'HAUTE' ? '● Ne compte pas pour les défis' : '● À surveiller'}
                  </span>
                  {s.statut !== 'A_VERIFIER' && <span className="sv-etat">{s.statut === 'FRAUDE' ? '⛔ Fraude' : '✓ Normale'}{s.traitePar ? ` · ${s.traitePar}` : ''}</span>}
                  <span className="nd-cell-sub" style={{ marginLeft: 'auto' }}>{fmtDT(s.finTrajet)}{s.region ? ` · ${s.region}` : ''}</span>
                </div>
                <ul className="sv-susp-motifs">{s.motifs.map((m, i) => <li key={i}>{m}</li>)}</ul>
                <div className="sv-susp-chiffres">
                  <span>Trajet prévu <b>{km(s.distancePrevueKm)}</b></span>
                  <span>Parcouru <b>{km(s.distanceMesureeKm)}</b></span>
                  <span>Durée <b>{s.dureeMin == null ? '—' : `${s.dureeMin} min`}</b></span>
                  <span>Positions GPS <b>{s.pointsGps ?? 0}</b></span>
                  {s.prix != null && <span>Prix <b>{money(s.prix)}</b></span>}
                </div>
                <div className="sv-susp-trajet nd-cell-sub">{s.depart || '—'} → {s.destination || '—'}</div>
                <div className="sv-susp-personnes">
                  {s.chauffeur && <button type="button" className="nd-btn nd-btn-outline nd-btn-sm" onClick={() => onFiche(s.chauffeur.id)}>
                    🚗 {s.chauffeur.nom || 'Chauffeur'} {s.chauffeur.telephone ? `· ${s.chauffeur.telephone}` : ''}
                  </button>}
                  {s.client && <button type="button" className="nd-btn nd-btn-outline nd-btn-sm" onClick={() => onFiche(s.client.id)}>
                    👤 {s.client.nom || 'Client'} {s.client.telephone ? `· ${s.client.telephone}` : ''}
                  </button>}
                  {s.fraudesDuChauffeur > 0 && <span className="sv-etat rouge">⛔ {s.fraudesDuChauffeur} fraude{s.fraudesDuChauffeur > 1 ? 's' : ''} déjà confirmée{s.fraudesDuChauffeur > 1 ? 's' : ''} pour ce chauffeur</span>}
                </div>
                {s.note && <div className="sv-susp-note">📝 {s.note}</div>}
                <div className="sv-susp-actions">
                  {s.statut === 'A_VERIFIER' ? <>
                    <input className="nd-input" placeholder="Note (obligatoire pour une fraude) : appel au chauffeur, explication…"
                      value={notes[s.id] || ''} onChange={e => setNotes(n => ({ ...n, [s.id]: e.target.value }))} />
                    <button type="button" className="nd-btn nd-btn-outline nd-btn-sm" onClick={() => trancher(s, 'NORMALE')}>✓ Normale</button>
                    <button type="button" className="nd-btn nd-btn-danger nd-btn-sm" onClick={() => trancher(s, 'FRAUDE')}>⛔ Fraude</button>
                  </> : <button type="button" className="nd-btn nd-btn-ghost nd-btn-sm" onClick={() => trancher(s, 'A_VERIFIER')}>↺ Rouvrir</button>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
