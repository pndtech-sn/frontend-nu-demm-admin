import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiControle, Audit, Auth, getBaseUrl, setBaseUrl } from '../services/api';
import { Spinner } from '../components/ui';
import { useToast } from '../context/AppContext';
import RepriseAncienServeur from '../components/RepriseAncienServeur';

/**
 * Paramètres : le sommaire de tous les réglages. Chaque réglage se modifie à UN seul endroit (sa page) ;
 * ici on le retrouve par la recherche et on y va en un clic. Avant, la même valeur se modifiait ici ET sur sa
 * page (Contrôle des apps, Finances…), ce qui prêtait à confusion.
 * Seul réglage propre à cette page : l'adresse du serveur utilisée par cet ordinateur.
 */

/**
 * Sujets, dans l'ordre où un responsable les cherche : [module (droits), titre, description, [[test de clé, libellé, lien]]].
 * Chaque ligne mène directement à l'onglet où le réglage se modifie.
 */
const C = o => `/controle?onglet=${o}`;
const PAGES = [
  ['controle', '⏸ Disponibilité des apps', "Mettre une app en pause, obliger une mise à jour", [
    [k => /^(MAINTENANCE_(CLIENT|CHAUFFEUR|MESSAGE))$/.test(k), 'Mettre une app en pause (maintenance) et son message', C('DISPO')],
    [k => /^(VERSION_MIN_|MAJ_AUTO_|LIEN_(PLAY|APPLE)_)/.test(k), 'Version minimale, mise à jour obligatoire, liens des stores', C('DISPO')],
  ]],
  ['controle', '🚖 Courses et chauffeurs', 'Comment une demande trouve un chauffeur, prix négociés, documents', [
    [k => k === 'DELAI_REPONSE_CHAUFFEUR', 'Temps pour accepter une demande', C('COURSES')],
    [k => k.startsWith('RECHERCHE_'), 'Distance de recherche des chauffeurs (par service et par région)', C('COURSES')],
    [k => k.startsWith('HAUSSE_') || k.startsWith('OFFRE'), 'Prix négociés (hausses du client, offres des chauffeurs)', C('COURSES')],
    [k => k === 'DOCUMENTS_OBLIGATOIRES', 'Documents obligatoires des chauffeurs', C('COURSES')],
  ]],
  ['controle', '📦 Livraison et Cargo', 'Remise des colis, suppléments, assurance', [
    [k => ['REMISE_SECURISEE', 'COLIS_SMS_DESTINATAIRE'].includes(k), 'Code de remise, SMS au destinataire', C('LIVRAISON')],
    [k => ['FRAIS_ARRET', 'PRIX_AIDE_CHARGEMENT'].includes(k) || k.startsWith('ASSURANCE_'), 'Arrêts en plus, manutentionnaires, assurance du colis', C('LIVRAISON')],
  ]],
  ['controle', '🔐 Connexion et sécurité', 'Code SMS, durée des sessions, sécurité des administrateurs', [
    [k => k.startsWith('OTP_'), 'Code SMS à la connexion, numéros de démonstration, compteur de SMS', C('CONNEXION')],
    [k => k.startsWith('SESSION_') || k.startsWith('DECONNEXION_FORCEE_'), 'Durée des sessions, déconnecter tout le monde', '/sessions', 'sessions'],
    [k => k === 'ALERTE_INACTIVITE_JOURS', "Alerte d'inactivité des comptes", '/sessions', 'sessions'],
    [k => k === 'ADMIN_DOUBLE_VERIF', 'Double vérification des administrateurs', '/sessions', 'sessions'],
  ]],
  ['controle', '🎨 Apparence des apps', 'Ciel animé, fêtes, logo décoré', [
    [k => k === 'CIEL_MODE' || k.startsWith('ECLAIRS_'), 'Effets du ciel (éclairs, soleil, pluie)', C('APPARENCE')],
    [k => k === 'THEME_FETE' || k.startsWith('FETE'), 'Fêtes : calendrier, thème du moment, décor, logo, messages', C('APPARENCE')],
  ]],
  ['contenus', '☎ Textes et service client', 'Coordonnées du service client, pages Conditions, FAQ, À propos', [
    [() => false, 'Téléphone, WhatsApp, e-mail et horaires du service client', '/contenus'],
  ]],
  ['tarifs', '🏷 Prix des courses', 'Grilles de prix, prix par région, majorations', [
    [k => k === 'TARIF_REGIONS', 'Prix par région', '/tarifs'],
    [k => k.startsWith('MAJORATION_'), 'Majorations (heures de pointe, pluie, forte demande)', '/tarifs'],
  ]],
  ['finances', '💳 Paiements en ligne', 'Wave, Orange Money, réservation sans paiement, mode test', [
    [k => k.startsWith('PAIEMENT_') || k === 'RESERVATION_SANS_PAIEMENT', 'Paiement en ligne, Wave, Orange Money, temps pour payer', '/finances?onglet=PAIEMENTS'],
    [k => k.startsWith('MODE_TEST_'), 'Mode test et numéros des testeurs', '/finances?onglet=PAIEMENTS'],
  ]],
  ['finances', '💰 Argent des chauffeurs et annulations', 'Commission, solde, retraits, défis, fidélité, parrainage, pénalités', [
    [k => k.startsWith('ECO_'), 'Commission, solde prépayé, retraits, défis, fidélité, parrainage', '/finances?onglet=REGLAGES'],
    [k => k.startsWith('ANNUL_') || k.startsWith('PENALITE_'), "Frais d'annulation et pénalités", '/finances?onglet=REGLAGES'],
  ]],
  ['entreprises', '🚌 Entreprises de transport', "Prix des abonnements, jours d'essai, rappels", [
    [k => k.startsWith('ABONNEMENT_'), 'Abonnements : essai, délai de grâce, rappels, remises', '/entreprises'],
  ]],
  ['wolof-ndiaye', '🎙 Assistant vocal Wolof Ndiaye', 'Assistant vocal des deux apps', [
    [k => k.startsWith('VOIX_'), 'Assistant dans chaque app, réponses à voix haute, secours', '/wolof-ndiaye'],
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
  const sansPage = useMemo(() => cles.filter(k => !INTERNES(k) && !PAGES.some(([, , , l]) => l.some(([f]) => f(k)))), [cles]);

  if (!config) return <Spinner center />;

  const q = recherche.trim().toLowerCase();
  const correspond = (...textes) => !q || textes.some(t => String(t || '').toLowerCase().includes(q));

  return (
    <div className="fade-in">
      <style>{CSS}</style>
      <div className="nd-page-header">
        <div className="nd-page-header-left">
          <h1>Paramètres</h1>
          <p>Tous les réglages, rangés par sujet. Cliquez sur une ligne pour aller directement au bon endroit, ou cherchez un mot.</p>
        </div>
        <div className="nd-page-header-actions">
          <div className="nd-search-box"><span>🔍</span><input autoFocus placeholder="Ex. OTP, commission, Tabaski, WhatsApp…" value={recherche} onChange={e => setRecherche(e.target.value)} /></div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(330px, 1fr))', gap: 16 }}>
        {PAGES.map(([module, titre, description, liste]) => {
          const lignes = liste.filter(([f, libelle]) => correspond(titre, description, libelle) || (q && cles.some(k => f(k) && k.toLowerCase().includes(q))));
          if (!lignes.length) return null;
          return (
            <div key={titre} className="nd-card" style={{ display: 'flex', flexDirection: 'column' }}>
              <div className="nd-card-header"><span className="nd-card-title">{titre}</span></div>
              <div className="nd-card-body" style={{ display: 'flex', flexDirection: 'column', gap: 10, flex: 1 }}>
                <small className="nd-cell-sub">{description}</small>
                <div style={{ display: 'grid', gap: 6 }}>
                  {lignes.map(([, libelle, lien, droit]) => (
                    Auth.can(droit || module)
                      ? <Link key={libelle} to={lien} className="pm-lien">{libelle} <span aria-hidden>→</span></Link>
                      : <span key={libelle} className="pm-lien pm-ferme" title="Page réservée à d'autres rôles">{libelle} 🔒</span>
                  ))}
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

      {Auth.role() === 'SUPER_ADMIN' && <RepriseAncienServeur />}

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

const CSS = `
.pm-lien{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 10px;border-radius:10px;border:1px solid var(--nd-border);color:inherit;text-decoration:none;font-size:13px}
a.pm-lien:hover{border-color:var(--nd-primary);background:rgba(124,58,237,.06);color:var(--nd-primary)}
.pm-ferme{opacity:.6;cursor:not-allowed}
`;
