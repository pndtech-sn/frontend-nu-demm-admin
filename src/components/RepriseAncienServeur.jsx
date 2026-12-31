import { useState } from 'react';
import { Upload, CheckCircle2 } from 'lucide-react';
import { apiImport, Audit } from '../services/api';
import { useToast } from '../context/AppContext';

/**
 * Reprise des données de l'ancien serveur, à la main depuis l'admin (super-admin) : on choisit reprise-nudemm.json,
 * on vérifie (rien n'est enregistré), on importe. Le fichier est envoyé par petits paquets, dans l'ordre des liens.
 * Relancer est sans risque : le serveur reconnaît ce qui est déjà repris.
 */
const NOMS = {
  flottes: 'Entreprises', users: 'Clients, chauffeurs et gérants', paiements_abonnement: 'Abonnements payés', vehicules: 'Véhicules',
  documents_chauffeur: 'Documents des chauffeurs', photos_profil: 'Photos de profil', commandes: 'Courses', livraisons: 'Livraisons',
  arrets_livraison: 'Arrêts de livraison', photos_livraison: 'Photos de livraison', trajets: 'Trajets', reservations: 'Réservations',
  envois_colis: 'Envois de colis', demandes_retrait: 'Retraits', demandes_recharge: 'Recharges', ecritures_financieres: 'Soldes des chauffeurs',
  paiements_en_ligne: 'Paiements en ligne', notations: 'Avis', contacts_urgence: "Contacts d'urgence", alertes_sos: 'Alertes SOS',
  notifications: 'Notifications',
};
/** Vérifiables seuls (les autres tables ont besoin des comptes déjà importés) */
const A_VERIFIER = ['flottes', 'users', 'vehicules'];
const TAILLE_PAQUET = 700_000;

/** Paquets de 100 lignes ou 700 Ko environ ; un gros document part seul */
export function paquets(lignes) {
  const res = [];
  let p = [], taille = 0;
  for (const l of lignes) {
    const t = JSON.stringify(l).length;
    if (p.length && (p.length >= 100 || taille + t > TAILLE_PAQUET)) { res.push(p); p = []; taille = 0; }
    p.push(l); taille += t;
  }
  if (p.length) res.push(p);
  return res;
}

export default function RepriseAncienServeur() {
  const toast = useToast();
  const [fichier, setFichier] = useState(null);
  const [res, setRes] = useState({});           // table → { AJOUTE, COMPLETE, DEJA, ERREUR, erreurs }
  const [etape, setEtape] = useState('');       // '' | VERIFICATION | VERIFIE | IMPORT | TERMINE
  const [courante, setCourante] = useState('');
  const occupe = etape === 'VERIFICATION' || etape === 'IMPORT';
  const nbErreurs = Object.values(res).reduce((n, b) => n + b.ERREUR, 0);

  const choisir = async e => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setRes({}); setEtape(''); setFichier(null);
    try {
      const d = JSON.parse(await f.text());
      if (d.format !== 'nudemm-reprise-1' || !Array.isArray(d.tables)) throw new Error();
      setFichier({ nom: f.name, exporteLe: d.exporteLe, tables: d.tables });
    } catch { toast('Ce fichier n\'est pas un fichier de reprise (reprise-nudemm.json)', 'error'); }
  };

  const lancer = async verifier => {
    if (!verifier && !window.confirm('Importer les données de l\'ancien serveur ?\n\nRien n\'est effacé ici : les comptes déjà inscrits sont complétés, le reste est ajouté.')) return;
    setEtape(verifier ? 'VERIFICATION' : 'IMPORT');
    const bilan = {};
    setRes({});
    for (const { nom, lignes } of fichier.tables.filter(t => !verifier || A_VERIFIER.includes(t.nom))) {
      setCourante(nom);
      const b = { AJOUTE: 0, COMPLETE: 0, DEJA: 0, ERREUR: 0, erreurs: [] };
      for (const p of paquets(lignes)) {
        try {
          const r = await apiImport.ancienServeur({ table: nom, lignes: p, verifier });
          if (!r) return;                       // session fermée : retour à la connexion
          Object.entries(r.compte).forEach(([k, n]) => { b[k] += n; });
          b.erreurs.push(...r.erreurs);
        } catch (err) { b.ERREUR += p.length; b.erreurs.push(err.message); }
        bilan[nom] = { ...b, erreurs: [...b.erreurs] };
        setRes({ ...bilan });
      }
      // Sans les comptes, rien ne peut être relié : on s'arrête là
      if (!verifier && nom === 'users' && b.ERREUR === lignes.length) break;
    }
    setCourante('');
    setEtape(verifier ? 'VERIFIE' : 'TERMINE');
    const total = k => Object.values(bilan).reduce((s, b) => s + b[k], 0);
    if (!verifier) {
      Audit.log('REPRISE_ANCIEN_SERVEUR', `${total('AJOUTE')} ajouté(s), ${total('COMPLETE')} complété(s), ${total('ERREUR')} erreur(s)`);
      toast(`${total('AJOUTE')} ajouté(s), ${total('COMPLETE')} complété(s), ${total('ERREUR')} erreur(s)`, total('ERREUR') ? 'warning' : 'success');
    }
  };

  return (
    <div className="nd-card" style={{ marginTop: 16 }}>
      <div className="nd-card-header"><span className="nd-card-title">📥 Reprendre l'ancien serveur</span></div>
      <div className="nd-card-body" style={{ display: 'grid', gap: 12 }}>
        <small className="nd-cell-sub">
          Importe clients, chauffeurs, véhicules et tout ce qui leur est lié depuis le fichier <b>reprise-nudemm.json</b>.
          Rien n'est effacé : un compte déjà inscrit est complété, le reste est ajouté. Vous pouvez relancer l'import, il ne crée pas de doublon.
        </small>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <label className="nd-btn nd-btn-outline" style={{ cursor: occupe ? 'not-allowed' : 'pointer' }}>
            <Upload size={14} /> {fichier ? 'Changer de fichier' : 'Choisir le fichier'}
            <input type="file" accept=".json,application/json" disabled={occupe} onChange={choisir} style={{ display: 'none' }} aria-label="Fichier de reprise" />
          </label>
          {fichier && <button className="nd-btn nd-btn-outline" disabled={occupe} onClick={() => lancer(true)}>Vérifier</button>}
          {fichier && <button className="nd-btn nd-btn-primary" disabled={occupe || !['VERIFIE', 'TERMINE'].includes(etape)} onClick={() => lancer(false)}>
            {etape === 'TERMINE' ? 'Relancer l\'import' : 'Importer'}</button>}
          {occupe && <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}><span className="nd-spinner-sm" /> {NOMS[courante] || courante}… ne fermez pas cette page</span>}
        </div>
        {etape === 'VERIFIE' && <div className="nd-alert nd-alert-info" style={{ display: 'block' }}>
          Vérification terminée, rien n'est enregistré. « Déjà là » et « complétés » sont des comptes ou véhicules présents sur ce serveur. Vous pouvez importer.</div>}
        {etape === 'TERMINE' && (nbErreurs
          ? <div className="nd-alert nd-alert-warn" style={{ display: 'block' }}>Import incomplet : {nbErreurs} ligne(s) refusée(s), voir la colonne « Erreurs ». Vous pouvez relancer l'import, seules les lignes manquantes seront ajoutées.</div>
          : <div className="nd-alert nd-alert-success" style={{ display: 'block' }}><CheckCircle2 size={14} /> Import terminé, tout est repris.</div>)}
        {fichier && (
          <div className="nd-table-wrap">
            <table className="nd-table">
              <thead><tr><th>Données</th><th>Dans le fichier</th><th>{etape === 'VERIFIE' || etape === 'VERIFICATION' ? 'À ajouter' : 'Ajoutés'}</th><th>Complétés</th><th>Déjà là</th><th>Erreurs</th></tr></thead>
              <tbody>
                {fichier.tables.map(({ nom, lignes }) => {
                  const b = res[nom];
                  return <tr key={nom}>
                    <td>{NOMS[nom] || nom}</td><td>{lignes.length}</td>
                    <td>{b ? b.AJOUTE : '—'}</td><td>{b ? b.COMPLETE : '—'}</td><td>{b ? b.DEJA : '—'}</td>
                    <td style={{ color: b?.ERREUR ? 'var(--nd-red)' : undefined }}>{b ? b.ERREUR : '—'}
                      {b?.erreurs.length > 0 && <details><summary>Voir</summary>{b.erreurs.slice(0, 20).map((x, i) => <div key={i} className="nd-cell-sub">{x}</div>)}</details>}</td>
                  </tr>;
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
