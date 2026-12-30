import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiControle, Audit, Auth } from '../services/api';
import FermerSessions from '../components/FermerSessions';
import CompteurSms from '../components/CompteurSms';
import DoubleVerifAdmins from '../components/DoubleVerifAdmins';
import ReglagesFetes, { erreurFetes, feteVisible, revenirAuxEffets } from '../components/ReglagesFetes';
import { Bascule, Bloc, Champ, CSS_REGLAGES, Cible, Defaut } from '../components/Reglage';
import { Spinner } from '../components/ui';
import { useToast } from '../context/AppContext';

/**
 * Contrôle des apps : tous les réglages des apps client et chauffeur, rangés en 5 onglets par sujet
 * (lien direct : /controle?onglet=COURSES). Chaque réglage dit ce qu'il change, quelle app il touche et sa valeur
 * par défaut. Un seul bouton « Enregistrer » pour toute la page ; un point orange signale un onglet modifié.
 * Mode « sessions » : page Sessions & connexion (menu Utilisateurs).
 */

/** [clé, libellé, min, max, unité] — durée comptée depuis la dernière utilisation (apps) */
const SESSIONS = [
  ['SESSION_CLIENT_JOURS', 'des clients', 1, 365, 'jours'],
  ['SESSION_CHAUFFEUR_JOURS', 'des chauffeurs', 1, 365, 'jours'],
  ['SESSION_ADMIN_HEURES', 'de l\'administration', 1, 72, 'heures'],
];
/** Règles du code SMS : [clé, libellé, min, max, unité, aide] */
const OTP = [
  ['OTP_VALIDITE_MINUTES', 'Durée de validité du code', 1, 30, 'minutes', 'Après ce temps, le code reçu ne marche plus'],
  ['OTP_DELAI_RENVOI_SECONDES', 'Attente avant de redemander un code', 30, 600, 'secondes', 'Évite les envois répétés'],
  ['OTP_MAX_PAR_HEURE', 'Codes envoyés à un même numéro', 1, 20, 'par heure', 'Au-delà, le numéro doit attendre'],
  ['OTP_MAX_PAR_IP_HEURE', 'Codes demandés depuis un même réseau', 5, 200, 'par heure', 'Plus haut si beaucoup de clients partagent un même wifi'],
  ['OTP_MAX_ESSAIS', 'Essais pour taper le bon code', 3, 10, 'essais', 'Après, il faut demander un nouveau code'],
];
/** Seuil de l'alerte « compte inactif » (fiches clients / chauffeurs, tableau de bord) */
const ALERTE = ['ALERTE_INACTIVITE_JOURS', 1, 365];
/** Prix négociés : [clé, libellé, min, max, unité, aide] */
const PRIX = [
  ['HAUSSE_MAX', 'Nombre de fois où le client peut augmenter son prix', 0, 10, 'fois', '0 = le client ne peut pas augmenter son prix'],
  ['HAUSSE_PLAFOND_POURCENT', 'Prix le plus haut possible', 110, 500, '% du prix de départ', '200 % = au plus le double du prix proposé par l\'app'],
  ['OFFRE_DUREE_SECONDES', 'Temps laissé au client pour répondre à une offre', 30, 600, 'secondes', 'Après, l\'offre du chauffeur disparaît'],
];
/** Recherche des chauffeurs : [clé, libellé, min, max, unité, aide] */
const RECHERCHE = [
  ['RECHERCHE_RAYON_DEPART_KM', 'Distance de départ', 1, 20, 'km', 'La demande est d\'abord montrée aux chauffeurs à moins de cette distance du client'],
  ['RECHERCHE_PAS_KM', 'Distance ajoutée à chaque élargissement', 1, 20, 'km', 'Sans réponse, la zone grandit de cette distance'],
  ['RECHERCHE_PALIER_SECONDES', 'Attente avant chaque élargissement', 10, 300, 'secondes', 'Temps laissé aux chauffeurs proches avant d\'élargir'],
  ['RECHERCHE_EXPIRATION_MINUTES', 'Durée maximale de la recherche', 1, 60, 'minutes', 'Ensuite, le client est invité à augmenter son prix'],
];
const RAYONS_MAX = [
  ['RECHERCHE_RAYON_MAX_COURSE_KM', '🚗 Courses (voiture, taxi, moto-taxi)'],
  ['RECHERCHE_RAYON_MAX_LIVRAISON_KM', '📦 Livraisons (moto)'],
  ['RECHERCHE_RAYON_MAX_CARGO_KM', '🚚 Cargo (3 roues, fourgonnette, camion)'],
];
const LIVRAISON = [
  ['PRIX_AIDE_CHARGEMENT', 'Prix d\'un manutentionnaire (cargo)', 0, 50000, 'F', 'Ajouté au prix pour chaque manutentionnaire demandé (3 au plus)'],
  ['FRAIS_ARRET', 'Supplément par arrêt en plus', 0, 20000, 'F', 'Tournée : pour chaque adresse en plus de la destination (3 au plus)'],
  ['ASSURANCE_POURCENT', 'Prix de l\'assurance du colis', 0, 20, '% de la valeur', 'Payé par le client qui choisit d\'assurer son colis'],
  ['ASSURANCE_MIN', 'Prix minimum de l\'assurance', 0, 20000, 'F', 'Même pour un colis de faible valeur'],
  ['ASSURANCE_VALEUR_MAX', 'Valeur maximale assurée', 1000, 10000000, 'F', 'Au-delà, la valeur déclarée est plafonnée'],
];
/** « TAMBACOUNDA:25, KEDOUGOU:30 » valide ? (région, puis 1 à 100 km) */
const rayonsRegionsValides = s => !s || s.split(/[,;]+/).every(p => !p.trim() || /^\s*[A-Za-zÀ-ÿ' -]+\s*[:=]\s*\d{1,3}\s*(km)?\s*$/i.test(p));

const APPS = [
  { id: 'CLIENT', icone: '📱', nom: 'App client' },
  { id: 'CHAUFFEUR', icone: '🚖', nom: 'App chauffeur' },
];

/** Les 5 onglets de Contrôle des apps : [id, icône, nom, phrase d'explication, réglages qu'il contient] */
export const ONGLETS_CONTROLE = [
  ['DISPO', '⏸', 'Disponibilité des apps', 'Mettre une app en pause et obliger les mises à jour',
    k => /^(MAINTENANCE_|VERSION_MIN_|MAJ_AUTO_|LIEN_(PLAY|APPLE)_)/.test(k)],
  ['COURSES', '🚖', 'Courses et chauffeurs', 'Comment une demande trouve un chauffeur, prix négociés, documents',
    k => /^(DELAI_REPONSE_CHAUFFEUR|RECHERCHE_|HAUSSE_|OFFRE|DOCUMENTS_OBLIGATOIRES)/.test(k)],
  ['LIVRAISON', '📦', 'Livraison et Cargo', 'Remise des colis, suppléments, assurance',
    k => /^(REMISE_SECURISEE|COLIS_SMS_DESTINATAIRE|FRAIS_ARRET|PRIX_AIDE_CHARGEMENT|ASSURANCE_)/.test(k)],
  ['CONNEXION', '🔐', 'Connexion par SMS', 'Code SMS à l\'inscription et à la connexion',
    k => k.startsWith('OTP_')],
  ['APPARENCE', '🎨', 'Apparence', 'Ciel animé et fêtes dans les deux apps',
    k => /^(CIEL_MODE|ECLAIRS_|THEME_FETE|FETE)/.test(k)],
];
const ongletDe = cle => ONGLETS_CONTROLE.find(o => o[4](cle))?.[0];

/** « 2026-11-18T14:05:00 » → « 18/11 à 14:05 » */
const quand = iso => {
  if (!iso) return '';
  const d = new Date(iso);
  return isNaN(d) ? iso : `${d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })} à ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
};

/** mode « apps » (Contrôle des apps) ou « sessions » (Sessions & connexion, menu Utilisateurs) */
export default function ControleApp({ mode = 'apps' }) {
  const sessions = mode === 'sessions';
  const toast = useToast();
  const [config, setConfig] = useState(null);
  const [defauts, setDefauts] = useState({});
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);
  const [onglet, setOngletEtat] = useState(() => {
    const o = new URLSearchParams(window.location.search).get('onglet');
    return ONGLETS_CONTROLE.some(([id]) => id === o) ? o : 'DISPO';
  });
  /** Change d'onglet et garde l'adresse à jour (lien partageable, retour arrière) */
  const setOnglet = o => {
    setOngletEtat(o);
    const u = new URL(window.location.href);
    u.searchParams.set('onglet', o);
    window.history.replaceState(window.history.state, '', u.pathname + u.search);
  };

  const charger = async () => {
    try { const c = await apiControle.config(); setConfig(c); setForm(c); }
    catch (e) { toast(e.message, 'error'); }
  };
  const set = (k, v) => setForm(f => ({ ...f, [k]: String(v) }));
  const [verification, setVerification] = useState(false);
  /** Relit les stores sans toucher aux modifications pas encore enregistrées ([discret] : sans message) */
  const verifierStores = async (discret = false) => {
    setVerification(true);
    try {
      const c = await apiControle.verifierStores();
      const lues = Object.fromEntries(Object.entries(c).filter(([k]) => k.startsWith('VERSION_STORE_') || k === 'VERSIONS_VERIFIEES_LE'));
      setConfig(x => (x ? { ...x, ...lues } : x));
      setForm(f => ({ ...f, ...lues }));
      if (!discret) toast('Versions des stores vérifiées', 'success');
    } catch (e) { if (!discret) toast(e.message, 'error'); }
    finally { setVerification(false); }
  };
  // À l'ouverture : la configuration, les valeurs par défaut, puis les versions des stores relues tout de suite
  useEffect(() => {
    charger().then(() => { if (!sessions) verifierStores(true); });
    apiControle.defauts().then(d => setDefauts(d || {})).catch(() => {}); // ancien serveur : pas de « Par défaut »
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const on = k => form[k] === 'true';
  const modifiees = config ? Object.keys(form).filter(k => form[k] !== config[k]) : [];
  const modifie = modifiees.length > 0;
  const p = { form, set, defauts }; // props communes des réglages

  /** Avertit et ouvre l'onglet du réglage à corriger */
  const alerte = (message, cle) => {
    const o = cle && ongletDe(cle);
    if (o && !sessions) setOnglet(o);
    toast(message, 'warning');
  };

  const enregistrer = async () => {
    for (const a of APPS) {
      if (!/^\d+(\.\d+){0,2}$/.test(form[`VERSION_MIN_${a.id}`] || '')) {
        alerte(`Version minimale ${a.nom} invalide (ex : 1.0.0)`, `VERSION_MIN_${a.id}`); return;
      }
    }
    {
      const [cle, min, max] = ALERTE;
      const n = Number(form[cle] || 30);
      if (!Number.isInteger(n) || n < min || n > max) {
        alerte(`Alerte d'inactivité : entre ${min} et ${max} jours`, cle); return;
      }
    }
    for (const [cle, nom, min, max] of PRIX) {
      const n = Number(form[cle]);
      if (!Number.isInteger(n) || n < min || n > max) {
        alerte(`${nom} : entre ${min} et ${max}`, cle); return;
      }
    }
    for (const [cle, nom, min, max] of [...RECHERCHE, ...OTP, ...RAYONS_MAX.map(([c, n]) => [c, `Rayon maximal ${n}`, 1, 100])]) {
      if (form[cle] === undefined || form[cle] === '') continue;
      const n = Number(form[cle]);
      if (!Number.isInteger(n) || n < min || n > max) {
        alerte(`${nom} : entre ${min} et ${max}`, cle); return;
      }
    }
    const fetes = erreurFetes(form);
    if (fetes) { alerte(fetes, 'FETES_CALENDRIER'); return; }
    if (!rayonsRegionsValides(form.RECHERCHE_RAYON_REGIONS)) {
      alerte('Rayon par région : « REGION:km », séparés par des virgules (ex. TAMBACOUNDA:25)', 'RECHERCHE_RAYON_REGIONS'); return;
    }
    for (const [cle, nom, min, max] of SESSIONS) {
      const n = Number(form[cle]);
      if (!Number.isInteger(n) || n < min || n > max) {
        alerte(`Durée de session ${nom} : entre ${min} et ${max}`, cle); return;
      }
    }
    const coupe = APPS.filter(a => on(`MAINTENANCE_${a.id}`) && config[`MAINTENANCE_${a.id}`] !== 'true');
    if (coupe.length && !window.confirm(`Activer la maintenance pour : ${coupe.map(a => a.nom).join(', ')} ?\nLes utilisateurs ne pourront plus utiliser l'app.`)) return;
    setSaving(true);
    try {
      const c = await apiControle.modifierConfig(form);
      setConfig(c); setForm(c);
      Audit.log('CONTROLE_APP', modifiees.join(', '));
      toast('Enregistré — appliqué dans les apps en moins de 5 minutes (immédiatement à la réouverture)', 'success');
    } catch (e) { toast(e.message, 'error'); }
    finally { setSaving(false); }
  };

  if (!config) return <Spinner center />;

  const enTete = (
    <div className="nd-page-header">
      <div className="nd-page-header-left">
        <h1>{sessions ? 'Sessions & connexion' : 'Contrôle des apps'}</h1>
        <p>{sessions
          ? "Combien de temps clients, chauffeurs et administrateurs restent connectés, et quand un compte est signalé inactif"
          : 'Tous les réglages des apps client et chauffeur, rangés par sujet. Un seul bouton « Enregistrer » pour toute la page.'}</p>
      </div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        {modifie && <span className="nd-cell-sub">{modifiees.length} modification(s) non enregistrée(s)</span>}
        {modifie && <button className="nd-btn nd-btn-ghost" onClick={() => setForm(config)}>Annuler</button>}
        <button className="nd-btn nd-btn-primary" disabled={saving || !modifie} onClick={enregistrer}>
          {saving ? 'Enregistrement...' : '💾 Enregistrer'}
        </button>
      </div>
    </div>
  );

  if (sessions) {
    return (
      <div className="fade-in">
        <style>{CSS_REGLAGES}</style>
        {enTete}
        <div className="nd-card" style={{ marginTop: 16 }}>
          <div className="nd-card-header"><span className="nd-card-title">Durée des sessions</span></div>
          <div className="nd-card-body">
            <small className="nd-cell-sub" style={{ display: 'block', marginBottom: 12 }}>
              Apps : l'utilisateur reste connecté tant qu'il se sert de l'app ; il est déconnecté après ce nombre de jours
              sans l'ouvrir. Administration : durée fixe après la connexion. Une durée raccourcie s'applique tout de suite,
              même aux sessions déjà ouvertes.
            </small>
            <div className="nd-grid-3" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
              {SESSIONS.map(([cle, nom, min, max, unite]) => (
                <div key={cle} className="nd-form-group">
                  <label>Session {nom}</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <input className="nd-input" type="number" min={min} max={max} style={{ maxWidth: 110 }}
                      value={form[cle] || ''} onChange={e => set(cle, e.target.value.trim())} />
                    <span className="nd-cell-sub">{unite}</span>
                  </div>
                  <Defaut {...p} cle={cle} texte={d => `${d} ${unite}`} />
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="nd-card" style={{ marginTop: 16 }}>
          <div className="nd-card-header"><span className="nd-card-title">Alerte d'inactivité</span></div>
          <div className="nd-card-body">
            <small className="nd-cell-sub" style={{ display: 'block', marginBottom: 12 }}>
              Un client ou un chauffeur qui n'a pas ouvert l'app depuis ce nombre de jours est signalé « inactif »
              (badge rouge dans les listes, filtre « Inactifs », tableau de bord).
            </small>
            <div className="nd-form-group">
              <label>Signaler après</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input className="nd-input" type="number" min={ALERTE[1]} max={ALERTE[2]} style={{ maxWidth: 110 }}
                  value={form[ALERTE[0]] || ''} placeholder="30" onChange={e => set(ALERTE[0], e.target.value.trim())} />
                <span className="nd-cell-sub">jours sans activité</span>
              </div>
              <Defaut {...p} cle={ALERTE[0]} texte={d => `${d} jours`} />
            </div>
          </div>
        </div>

        {['SUPER_ADMIN', 'ADMIN'].includes(Auth.role()) && <DoubleVerifAdmins form={form} set={set} />}

        {Auth.role() === 'SUPER_ADMIN' && <FermerSessions />}
      </div>
    );
  }

  const admin = ['SUPER_ADMIN', 'ADMIN'].includes(Auth.role());
  const nbModifiees = id => modifiees.filter(k => ongletDe(k) === id).length;
  const ongletActif = ONGLETS_CONTROLE.find(o => o[0] === onglet);

  return (
    <div className="fade-in">
      <style>{CSS_REGLAGES}</style>
      {enTete}

      <div className="rg-onglets" role="tablist">
        {ONGLETS_CONTROLE.map(([id, icone, nom, phrase]) => (
          <button key={id} type="button" role="tab" aria-selected={onglet === id}
            className={`rg-onglet${onglet === id ? ' actif' : ''}`} onClick={() => setOnglet(id)}>
            <b>{icone} {nom}</b>
            <small>{phrase}</small>
            {nbModifiees(id) > 0 && <span className="rg-point" title={`${nbModifiees(id)} modification(s) non enregistrée(s)`} />}
          </button>
        ))}
      </div>
      <p className="nd-cell-sub" style={{ margin: '8px 0 0' }}>{ongletActif?.[3]}.</p>

      {/* ═══ 1. Disponibilité des apps ═══ */}
      {onglet === 'DISPO' && <>
        <Bloc icone="⏸" titre="Mettre une app en pause (maintenance)"
          resume="Pendant une maintenance, l'app affiche votre message au lieu de l'accueil : personne ne peut commander ni travailler. À utiliser pour une panne ou une grosse mise à jour du serveur.">
          {APPS.map(a => (
            <Bascule key={a.id} {...p} cle={`MAINTENANCE_${a.id}`} danger apps={a.id} etiquette={`${a.nom} en maintenance`}
              titre={<>{a.nom} en maintenance {on(`MAINTENANCE_${a.id}`)
                ? <span className="nd-badge badge-danger">● En pause</span> : <span className="nd-badge badge-success">● En service</span>}</>}
              aide={on(`MAINTENANCE_${a.id}`) ? 'Les utilisateurs voient le message ci-dessous.' : 'L\'app fonctionne normalement.'} />
          ))}
          <div className="rg-champ" style={{ marginTop: 12 }}>
            <div className="rg-tete"><label htmlFor="rg-MAINTENANCE_MESSAGE">Message affiché pendant la maintenance</label><Cible apps="LES_DEUX" /></div>
            <textarea id="rg-MAINTENANCE_MESSAGE" className="nd-input" rows={3} value={form.MAINTENANCE_MESSAGE || ''}
              onChange={e => set('MAINTENANCE_MESSAGE', e.target.value)} />
            <Defaut {...p} cle="MAINTENANCE_MESSAGE" />
          </div>
        </Bloc>

        <Bloc icone="🔄" titre="Versions et mises à jour"
          resume="Quand une nouvelle version est publiée sur le Play Store ou l'App Store, l'app propose de se mettre à jour. Vous pouvez aussi obliger les anciennes versions à se mettre à jour pour continuer."
          droite={<button className="nd-btn nd-btn-outline nd-btn-sm" disabled={verification} onClick={() => verifierStores()}>
            {verification ? 'Vérification…' : 'Vérifier les stores maintenant'}</button>}>
          <div className="nd-grid-2">
            {APPS.map(a => (
              <div key={a.id} className="rg-appli">
                <div className="rg-sous-titre" style={{ marginTop: 0 }}>{a.icone} {a.nom}</div>
                <div style={{ display: 'grid', gap: 4, fontSize: 13, marginBottom: 12 }}>
                  <span className="nd-cell-sub">Version publiée sur les stores (lue toute seule) :</span>
                  {[['IOS', '🍎 App Store'], ['ANDROID', '🤖 Play Store']]
                    .filter(([pl]) => form[`VERSION_STORE_${a.id}_${pl}`]) // seulement les stores où l'app est publiée
                    .map(([pl, nom]) => (
                      <div key={pl}>
                        {nom} : <b>{form[`VERSION_STORE_${a.id}_${pl}`]}</b>
                        <span className="nd-cell-sub"> · parue le {quand(form[`VERSION_STORE_${a.id}_${pl}_DEPUIS`])}</span>
                      </div>
                    ))}
                  {verification && <span className="nd-cell-sub">Vérification des stores…</span>}
                </div>
                <Champ {...p} cle={`VERSION_MIN_${a.id}`} type="text" apps={a.id} titre="Version minimale acceptée"
                  aide="Les versions plus anciennes sont bloquées et doivent se mettre à jour (ex. 1.1.2)" />
                <Bascule {...p} cle={`MAJ_AUTO_${a.id}`} apps={a.id} titre="Rendre chaque nouvelle version obligatoire"
                  aide="Activé : une version publiée sur un store devient obligatoire après le délai réglé plus bas (avant, l'app propose seulement « Nouvelle version disponible »). Désactivé : la mise à jour est toujours proposée, jamais imposée." />
                <Champ {...p} cle={`LIEN_PLAY_${a.id}`} type="url" largeur={9999} apps={a.id} titre="Lien Play Store"
                  placeholder="https://play.google.com/store/apps/details?id=..." aide="Ouvert par le bouton « Mettre à jour » sur Android" />
                <div style={{ height: 12 }} />
                <Champ {...p} cle={`LIEN_APPLE_${a.id}`} type="url" largeur={9999} apps={a.id} titre="Lien App Store"
                  placeholder="https://apps.apple.com/sn/app/id..." aide="Ouvert par le bouton « Mettre à jour » sur iPhone" />
              </div>
            ))}
          </div>
          <div style={{ marginTop: 18 }}>
            <Champ {...p} cle="MAJ_AUTO_DELAI_HEURES" min={0} max={168} unite="heures" apps="LES_DEUX"
              titre="Délai avant qu'une nouvelle version devienne obligatoire"
              aide="Laisse le temps au store de proposer la mise à jour à tout le monde. Pendant ce délai, l'app affiche « Nouvelle version disponible »" />
            <small className="nd-cell-sub" style={{ display: 'block', marginTop: 8 }}>
              Le serveur lit toutes les 30 minutes la version visible par le public sur les stores (les versions de test ne comptent pas).
              Dernière vérification : {quand(form.VERSIONS_VERIFIEES_LE) || 'jamais'}.
            </small>
          </div>
        </Bloc>
      </>}

      {/* ═══ 2. Courses et chauffeurs ═══ */}
      {onglet === 'COURSES' && <>
        <Bloc icone="⏱️" titre="Temps pour accepter une demande"
          resume="Dans l'app chauffeur, la demande la plus proche s'affiche devant avec un compte à rebours. Sans réponse à la fin, elle passe au chauffeur suivant (les autres chauffeurs la voient toujours).">
          <Champ {...p} cle="DELAI_REPONSE_CHAUFFEUR" min={0} max={300} unite="secondes" apps="CHAUFFEUR"
            titre="Temps de réponse du chauffeur" aide="0 = pas de compte à rebours : la demande reste jusqu'à ce que le chauffeur l'accepte ou l'ignore" />
        </Bloc>

        <Bloc icone="📡" titre="Distance de recherche des chauffeurs"
          resume="Une demande est d'abord montrée aux chauffeurs proches du client, puis la zone s'élargit petit à petit jusqu'à la distance maximale. Seuls les chauffeurs dans la zone voient la demande et reçoivent l'alerte.">
          <div className="rg-grille">
            {RECHERCHE.map(([cle, nom, min, max, unite, aide]) => (
              <Champ key={cle} {...p} cle={cle} titre={nom} min={min} max={max} unite={unite} aide={aide} apps="LES_DEUX" />
            ))}
          </div>
          <div className="rg-sous-titre">Distance maximale, par service</div>
          <div className="rg-grille">
            {RAYONS_MAX.map(([cle, nom]) => {
              const n = k => Number(form[k]) || Number(defauts[k]) || 2;
              const depart = n('RECHERCHE_RAYON_DEPART_KM'), pas = n('RECHERCHE_PAS_KM');
              const palier = Number(form.RECHERCHE_PALIER_SECONDES) || Number(defauts.RECHERCHE_PALIER_SECONDES) || 30;
              const expiration = Number(form.RECHERCHE_EXPIRATION_MINUTES) || Number(defauts.RECHERCHE_EXPIRATION_MINUTES) || 5;
              const max = Number(form[cle]) || 10;
              const paliers = max > depart ? Math.ceil((max - depart) / pas) : 0;
              const secondes = paliers * palier;
              const trop = secondes > expiration * 60;
              const etapes = [];
              for (let r = Math.min(depart, max); etapes.length < 8; r = Math.min(r + pas, max)) {
                etapes.push(r);
                if (r >= max) break;
              }
              const suite = etapes.join(' → ') + (etapes[etapes.length - 1] < max ? ` → … ${max}` : '');
              return (
                <Champ key={cle} {...p} cle={cle} titre={nom} min={1} max={100} unite="km" apps="LES_DEUX"
                  aide={`Zone : ${suite} km, atteinte en ${secondes < 60 ? `${secondes} s` : `${Math.floor(secondes / 60)} min${secondes % 60 ? ` ${secondes % 60} s` : ''}`}`}>
                  {trop && <small style={{ display: 'block', color: '#d97706' }}>
                    ⚠️ Plus long que la durée maximale de la recherche ({expiration} min) : la demande s'arrêtera avant {max} km.</small>}
                </Champ>
              );
            })}
          </div>
          <div style={{ marginTop: 18 }}>
            <Champ {...p} cle="RECHERCHE_RAYON_REGIONS" type="text" largeur={420} apps="LES_DEUX" placeholder="ex. TAMBACOUNDA:25, KEDOUGOU:30"
              titre="Distance maximale propre à une région (facultatif)"
              aide="Pour les régions où les chauffeurs sont loin les uns des autres. Dans une région listée, cette distance remplace celle des services. Vide = la même distance partout">
              {!rayonsRegionsValides(form.RECHERCHE_RAYON_REGIONS) && (
                <small style={{ display: 'block', color: '#dc2626' }}>Format attendu : REGION:km, séparés par des virgules</small>)}
            </Champ>
          </div>
        </Bloc>

        <Bloc icone="💬" titre="Prix négociés"
          resume="Quand aucun chauffeur n'accepte, le client peut augmenter son prix. Les chauffeurs peuvent aussi proposer leur propre prix ; le client accepte ou refuse.">
          <Bascule {...p} cle="OFFRES_CHAUFFEUR" apps="CHAUFFEUR" titre="Les chauffeurs peuvent proposer un prix"
            aide="Activé : bouton « Proposer un prix » sur chaque demande dans l'app chauffeur." />
          <div className="rg-grille" style={{ marginTop: 12 }}>
            {PRIX.map(([cle, nom, min, max, unite, aide]) => (
              <Champ key={cle} {...p} cle={cle} titre={nom} min={min} max={max} unite={unite} aide={aide} apps="CLIENT" />
            ))}
          </div>
        </Bloc>

        <Bloc icone="🪪" titre="Documents des chauffeurs"
          resume="Les chauffeurs envoient leurs documents depuis l'app ; l'équipe les vérifie dans « Documents chauffeurs ».">
          <Bascule {...p} cle="DOCUMENTS_OBLIGATOIRES" apps="CHAUFFEUR" titre="Documents validés obligatoires pour travailler"
            aide="Activé : un chauffeur ne reçoit pas de demandes tant que ses documents ne sont pas validés (permis, carte grise et assurance pour une voiture ou un véhicule cargo ; une seule pièce au choix pour une moto ou un moto-taxi Jakarta). Désactivé : les documents sont demandés, sans bloquer.">
            {on('DOCUMENTS_OBLIGATOIRES') && config.DOCUMENTS_OBLIGATOIRES !== 'true' && (
              <div className="nd-alert nd-alert-warn" style={{ marginTop: 6 }}>
                ⚠ Vérifiez d'abord que vos chauffeurs actifs ont des documents validés, sinon ils ne recevront plus de demandes.
              </div>)}
          </Bascule>
        </Bloc>
      </>}

      {/* ═══ 3. Livraison et Cargo ═══ */}
      {onglet === 'LIVRAISON' && <>
        <Bloc icone="🔑" titre="Remise du colis"
          resume="Ce qui protège le client et le livreur au moment de la remise.">
          <Bascule {...p} cle="REMISE_SECURISEE" apps="CHAUFFEUR" titre="Code de remise obligatoire"
            aide="Activé : pour terminer, le livreur tape le code à 4 chiffres reçu par le destinataire, et confirme l'encaissement (espèces, Wave, Orange Money) quand c'est le destinataire qui paie. Tous les arrêts d'une tournée doivent être livrés. À activer quand tous les livreurs ont la dernière version de l'app chauffeur." />
          <Bascule {...p} cle="COLIS_SMS_DESTINATAIRE" apps="LES_DEUX" titre="SMS au destinataire d'un colis (Allô Sénégal)"
            aide="Quand le chauffeur accepte un colis, le destinataire reçoit par SMS le trajet et le code de retrait (1 SMS par colis accepté). Marche même si le code SMS de connexion est désactivé." />
        </Bloc>
        <Bloc icone="📦" titre="Suppléments et assurance"
          resume="Montants ajoutés au prix d'une livraison ou d'un transport de marchandises, selon les options choisies par le client.">
          <div className="rg-grille">
            {LIVRAISON.map(([cle, nom, min, max, unite, aide]) => (
              <Champ key={cle} {...p} cle={cle} titre={nom} min={min} max={max} unite={unite} aide={aide} apps="CLIENT" largeur={130} />
            ))}
          </div>
        </Bloc>
      </>}

      {/* ═══ 4. Connexion par SMS ═══ */}
      {onglet === 'CONNEXION' && <>
        <Bloc icone="🔐" titre="Code SMS à l'inscription et à la connexion"
          resume={`Un code à 6 chiffres est envoyé par SMS (Orange, expéditeur « NuDemm ») : valable ${form.OTP_VALIDITE_MINUTES || defauts.OTP_VALIDITE_MINUTES || 5} minute(s), ${form.OTP_MAX_ESSAIS || defauts.OTP_MAX_ESSAIS || 5} essais au plus.`}>
          <Bascule {...p} cle="OTP_OBLIGATOIRE" apps="LES_DEUX" titre="Code SMS obligatoire"
            aide="Activé : un code est envoyé par SMS et il faut le taper pour se connecter ou s'inscrire (les anciennes versions des apps sont invitées à se mettre à jour). Désactivé : aucun SMS, connexion sans code. À activer quand tout le monde a mis l'app à jour (montez aussi la « version minimale » dans Disponibilité des apps).">
            {on('OTP_OBLIGATOIRE') && config.OTP_OBLIGATOIRE !== 'true' && (
              <div className="nd-alert nd-alert-warn" style={{ marginTop: 6 }}>
                ⚠ Les utilisateurs qui ont encore une ancienne version ne pourront plus se connecter tant qu'ils n'auront pas mis l'app à jour.
              </div>)}
          </Bascule>
          <div className="rg-sous-titre">Limites contre les abus</div>
          <p className="rg-resume">Plus strict = moins de SMS payés, mais un client qui ne reçoit pas son code attend plus longtemps.</p>
          <div className="rg-grille">
            {OTP.map(([cle, nom, min, max, unite, aide]) => (
              <Champ key={cle} {...p} cle={cle} titre={nom} min={min} max={max} unite={unite} aide={aide} apps="LES_DEUX" />
            ))}
          </div>
          <div className="rg-sous-titre">Compte de démonstration (relecture par Apple et Google)</div>
          <div className="rg-grille">
            <Champ {...p} cle="OTP_DEMO_TELEPHONES" type="text" largeur={300} apps="LES_DEUX" placeholder="772995725"
              titre="Numéros de démonstration" aide="Aucun SMS n'est envoyé à ces numéros : ils se connectent avec le code ci-contre. Séparés par des virgules" />
            <Champ {...p} cle="OTP_DEMO_CODE" type="text" largeur={160} apps="LES_DEUX"
              titre="Code de démonstration" aide="4 à 8 chiffres, à donner aux relecteurs d'Apple et de Google. Vide = démonstration désactivée" />
          </div>
          <CompteurSms />
        </Bloc>
        <Bloc icone="⏳" titre="Durée des sessions et sécurité des administrateurs"
          resume="Combien de temps on reste connecté, quand un compte est signalé inactif, double vérification des administrateurs : ces réglages sont sur la page Sessions & connexion.">
          {Auth.can('sessions')
            ? <Link to="/sessions" className="nd-btn nd-btn-outline nd-btn-sm">Ouvrir Sessions & connexion →</Link>
            : <small className="nd-cell-sub">Page réservée à d'autres rôles</small>}
        </Bloc>
      </>}

      {/* ═══ 5. Apparence ═══ */}
      {onglet === 'APPARENCE' && <>
        <Bloc icone="✨" titre="Ciel animé des apps"
          resume="Animation discrète sur les barres du haut, les menus et le centre de notifications des deux apps. Les apps relisent ces réglages toutes les 30 secondes : pas besoin de les fermer.">
          {feteVisible(form) && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '10px 12px', borderRadius: 10,
              background: 'rgba(124,58,237,.08)', border: '1px solid rgba(124,58,237,.25)', marginBottom: 12 }}>
              <span>🎉 <b>{feteVisible(form).nom}</b> s'affiche en ce moment : son décor remplace le soleil, la lune et la pluie.</span>
              {admin && (
                <button type="button" className="nd-btn nd-btn-primary nd-btn-sm" onClick={() => revenirAuxEffets(form, set)}>↩ Revenir aux effets visuels</button>)}
            </div>
          )}
          <div className="rg-champ" style={{ marginBottom: 14 }}>
            <div className="rg-tete"><label htmlFor="rg-CIEL_MODE">Effets du ciel</label><Cible apps="LES_DEUX" /></div>
            <select id="rg-CIEL_MODE" className="nd-input" style={{ maxWidth: 420 }} value={form.CIEL_MODE || 'AUTO'}
              onChange={e => set('CIEL_MODE', e.target.value)}>
              <option value="AUTO">Automatique : éclairs + soleil le jour, lune et étoiles la nuit</option>
              <option value="ECLAIRS">Éclairs seulement</option>
              <option value="ASTRES">Soleil / lune et étoiles seulement (sans éclairs)</option>
              <option value="PLUIE">Pluie (gouttes qui tombent, sans éclairs)</option>
              <option value="ORAGE">Orage : pluie + éclairs</option>
              <option value="AUCUN">Aucun effet</option>
            </select>
            <Defaut {...p} cle="CIEL_MODE" texte={d => ({ AUTO: 'Automatique', AUCUN: 'Aucun effet' }[d] || d)} />
          </div>
          <div className="rg-grille">
            <Champ {...p} cle="ECLAIRS_BARRES_SECONDES" min={1} max={60} unite="secondes" apps="LES_DEUX"
              titre="Un éclair sur les barres du haut toutes les" aide="Plus petit = plus fréquent (en moyenne)" />
            <Champ {...p} cle="ECLAIRS_NOTIFS_SECONDES" min={1} max={60} unite="secondes" apps="LES_DEUX"
              titre="Un éclair dans les notifications toutes les" aide="Plus petit = plus fréquent (en moyenne)" />
          </div>
        </Bloc>

        <ReglagesFetes form={form} set={set} modifiable={admin} />
      </>}
    </div>
  );
}
