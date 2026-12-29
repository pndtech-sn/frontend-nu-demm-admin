import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiControle, Audit, Auth, getBaseUrl, setBaseUrl } from '../services/api';
import { Spinner } from '../components/ui';
import { useToast } from '../context/AppContext';

/**
 * Paramètres : le sommaire de tous les réglages. Chaque réglage se modifie à UN seul endroit (sa page) ;
 * ici on le retrouve par la recherche et on y va en un clic. Avant, la même valeur se modifiait ici ET sur sa
 * page (Contrôle des apps, Finances…), ce qui prêtait à confusion.
 * Seul réglage propre à cette page : l'adresse du serveur utilisée par cet ordinateur.
 */

/** [module (droits), titre, description, lien, [[test de clé, libellé]]] */
const PAGES = [
  ['controle', '📱 Contrôle des apps', 'Maintenance, versions, effets du ciel, fêtes, demandes, recherche, prix, livraison, code SMS', '/controle', [
    [k => /^(MAINTENANCE_(CLIENT|CHAUFFEUR|MESSAGE))$/.test(k), 'Maintenance des apps et message'],
    [k => /^(VERSION_MIN_|MAJ_AUTO_|LIEN_(PLAY|APPLE)_)/.test(k), 'Version minimale, mise à jour obligatoire, liens des stores'],
    [k => k === 'CIEL_MODE' || k.startsWith('ECLAIRS_'), 'Effets du ciel (éclairs, soleil, pluie)'],
    [k => ['THEME_FETE', 'FETE_MESSAGE', 'FETE_DECOR'].includes(k) || k.startsWith('FETES_'), 'Fêtes : calendrier (Nouvel An, Tabaski, Octobre rose…), thème forcé, décor, messages'],
    [k => k === 'DELAI_REPONSE_CHAUFFEUR', 'Temps pour accepter une demande'],
    [k => k.startsWith('RECHERCHE_'), 'Recherche des chauffeurs (rayons par service et par région)'],
    [k => k.startsWith('HAUSSE_') || k.startsWith('OFFRE'), 'Prix négociés (hausses du client, offres des chauffeurs)'],
    [k => ['REMISE_SECURISEE', 'COLIS_SMS_DESTINATAIRE', 'FRAIS_ARRET', 'PRIX_AIDE_CHARGEMENT'].includes(k) || k.startsWith('ASSURANCE_'), 'Livraison et Cargo (code de remise, SMS, arrêts, assurance)'],
    [k => k.startsWith('OTP_'), 'Code SMS à la connexion, numéros de démonstration'],
    [k => k === 'DOCUMENTS_OBLIGATOIRES', 'Documents obligatoires des chauffeurs'],
  ]],
  ['sessions', '🔐 Sessions & connexion', 'Durée des sessions, comptes inactifs, double vérification des admins', '/sessions', [
    [k => k.startsWith('SESSION_'), 'Durée des sessions (clients, chauffeurs, admins)'],
    [k => k === 'ALERTE_INACTIVITE_JOURS', "Alerte d'inactivité"],
    [k => k === 'ADMIN_DOUBLE_VERIF', 'Double vérification des administrateurs'],
  ]],
  ['contenus', '☎ Textes des apps', 'Coordonnées du service client, pages Conditions, FAQ, À propos', '/contenus', [
    [() => false, 'Téléphone, WhatsApp, e-mail et horaires du service client'],
  ]],
  ['finances', '💳 Paiements en ligne', 'Wave, Orange Money, réservation sans paiement, mode test', '/finances?onglet=PAIEMENTS', [
    [k => k.startsWith('PAIEMENT_') || k === 'RESERVATION_SANS_PAIEMENT', 'Paiement en ligne, Wave, Orange Money, temps pour payer'],
    [k => k.startsWith('MODE_TEST_'), 'Mode test et numéros des testeurs'],
  ]],
  ['finances', '💰 Modèle économique et annulations', 'Commission, solde, défis, fidélité, parrainage, frais et pénalités', '/finances?onglet=REGLAGES', [
    [k => k.startsWith('ECO_'), 'Commission, solde prépayé, retraits, défis, fidélité, parrainage'],
    [k => k.startsWith('ANNUL_') || k.startsWith('PENALITE_'), "Frais d'annulation et pénalités"],
  ]],
  ['tarifs', '🏷 Tarifs', 'Grilles de prix, prix par région, majorations', '/tarifs', [
    [k => k === 'TARIF_REGIONS', 'Prix par région'],
    [k => k.startsWith('MAJORATION_'), 'Majorations (heures de pointe, pluie, forte demande)'],
  ]],
  ['entreprises', '🚌 Entreprises de transport', "Prix des abonnements, jours d'essai, rappels", '/entreprises', [
    [k => k.startsWith('ABONNEMENT_'), "Abonnements : essai, grâce, rappels, remises"],
  ]],
  ['wolof-ndiaye', '🎙 Wolof Ndiaye', 'Assistant vocal des deux apps', '/wolof-ndiaye', [
    [k => k.startsWith('VOIX_'), 'Assistant dans chaque app, réponses à voix haute, secours Gemini'],
  ]],
];
/** Écrits par le serveur lui-même (versions lues sur les stores…) : pas de page */
const INTERNES = k => k.startsWith('VERSION_STORE_') || k === 'VERSIONS_VERIFIEES_LE' || k.startsWith('LIEN_STORE_');

export default function Parametres() {
  const toast = useToast();
  const [config, setConfig] = useState(null);
  const [recherche, setRecherche] = useState('');
  const [baseUrl, setBaseUrlState] = useState(getBaseUrl());

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { apiControle.config().then(setConfig).catch(e => toast(e.message, 'error')); }, []);

  const cles = useMemo(() => Object.keys(config || {}), [config]);
  /** Réglages du serveur rangés sur aucune page : à signaler (ne devrait pas arriver) */
  const sansPage = useMemo(() => cles.filter(k => !INTERNES(k) && !PAGES.some(([, , , , l]) => l.some(([f]) => f(k)))), [cles]);

  if (!config) return <Spinner center />;

  const q = recherche.trim().toLowerCase();
  const correspond = (...textes) => !q || textes.some(t => String(t || '').toLowerCase().includes(q));

  return (
    <div className="fade-in">
      <div className="nd-page-header">
        <div className="nd-page-header-left">
          <h1>Paramètres</h1>
          <p>Où se règle chaque chose : un réglage = une seule page. Cherchez, puis ouvrez la page.</p>
        </div>
        <div className="nd-page-header-actions">
          <div className="nd-search-box"><span>🔍</span><input autoFocus placeholder="Ex. OTP, commission, Tabaski, WhatsApp…" value={recherche} onChange={e => setRecherche(e.target.value)} /></div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(330px, 1fr))', gap: 16 }}>
        {PAGES.map(([module, titre, description, lien, liste]) => {
          const lignes = liste.filter(([f, libelle]) => correspond(titre, description, libelle) || (q && cles.some(k => f(k) && k.toLowerCase().includes(q))));
          if (!lignes.length) return null;
          const acces = Auth.can(module);
          return (
            <div key={lien} className="nd-card" style={{ display: 'flex', flexDirection: 'column' }}>
              <div className="nd-card-header"><span className="nd-card-title">{titre}</span></div>
              <div className="nd-card-body" style={{ display: 'flex', flexDirection: 'column', gap: 10, flex: 1 }}>
                <small className="nd-cell-sub">{description}</small>
                <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 4, fontSize: 13 }}>
                  {lignes.map(([, libelle]) => <li key={libelle}>{libelle}</li>)}
                </ul>
                <div style={{ marginTop: 'auto' }}>
                  {acces
                    ? <Link to={lien} className="nd-btn nd-btn-primary nd-btn-sm">Ouvrir →</Link>
                    : <small className="nd-cell-sub">Page réservée à d'autres rôles</small>}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {sansPage.length > 0 && (
        <div className="nd-alert nd-alert-warn" style={{ marginTop: 16 }}>
          Réglages du serveur sans page dans l'admin : {sansPage.map(k => <code key={k} style={{ marginRight: 6 }}>{k}</code>)}
        </div>
      )}

      <div className="nd-card" style={{ marginTop: 16 }}>
        <div className="nd-card-header"><span className="nd-card-title">🖥 Cet ordinateur</span></div>
        <div className="nd-card-body">
          <div className="nd-settings-label">Adresse du serveur utilisée par cet admin</div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <input className="nd-input" value={baseUrl} onChange={e => setBaseUrlState(e.target.value)} style={{ maxWidth: 420 }} />
            <button className="nd-btn nd-btn-outline" onClick={() => { setBaseUrl(baseUrl.trim()); Audit.log('UPDATE_SETTINGS', 'URL du serveur modifiée'); toast('Adresse enregistrée sur cet ordinateur', 'success'); }}>Enregistrer</button>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 14 }}>
            <button className="nd-btn nd-btn-outline" style={{ color: 'var(--nd-primary)', borderColor: 'var(--nd-primary)' }}
              onClick={() => { ['nd2_token', 'nd2_user', 'nd2_base_url', 'nd2_audit'].forEach(k => localStorage.removeItem(k)); window.location.reload(); }}>⚠ Vider le cache (déconnexion)</button>
          </div>
        </div>
      </div>
    </div>
  );
}
