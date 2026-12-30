import { useState } from 'react';
import { Upload, Download, CheckCircle2, AlertTriangle } from 'lucide-react';
import { apiImport, Audit } from '../services/api';
import { Modal } from './ui';
import { telechargerCsv } from './TriPeriode';
import { useToast } from '../context/AppContext';

/**
 * Import en masse depuis un fichier CSV (Excel : « Enregistrer sous → CSV »), en 3 temps :
 *   1. choisir le fichier (les colonnes sont reconnues par leur titre, dans n'importe quel ordre) ;
 *   2. « Vérifier » : le serveur contrôle chaque ligne sans rien enregistrer ;
 *   3. « Importer » : création (ou mise à jour si cochée) ligne par ligne.
 * Les fichiers exportés depuis les mêmes pages se réimportent tels quels.
 */

/** Titre de colonne → clé envoyée au serveur (comparaison sans accents ni ponctuation) */
const COLONNES = {
  nom: ['nom', 'nom complet', 'name', 'prenom et nom', 'prenom nom', 'chauffeur', 'client'],
  prenom: ['prenom', 'prenoms'],
  telephone: ['telephone', 'tel', 'numero', 'numero de telephone', 'phone', 'portable'],
  email: ['email', 'e mail', 'mail', 'adresse email'],
  permis: ['n permis', 'no permis', 'numero de permis', 'numero permis', 'permis', 'permis de conduire'],
  expirationPermis: ['expiration permis', 'date expiration permis', 'expiration du permis', 'date d expiration du permis', 'permis expire le'],
  typeVehicule: ['type de vehicule', 'type vehicule', 'vehicule type', 'type'],
  marque: ['marque'],
  modele: ['modele'],
  couleur: ['couleur'],
  annee: ['annee', 'annee de fabrication'],
  immatriculation: ['immatriculation', 'plaque', 'numero d immatriculation', 'n immatriculation'],
  places: ['places', 'nombre de places', 'nb places'],
  telephoneChauffeur: ['telephone du chauffeur', 'telephone chauffeur', 'tel chauffeur'],
};

const GENRES = {
  chauffeurs: {
    titre: 'Importer des chauffeurs et leur véhicule',
    cles: ['nom', 'telephone', 'email', 'permis', 'expirationPermis', 'typeVehicule', 'marque', 'modele', 'couleur', 'annee', 'immatriculation', 'places'],
    obligatoires: ['nom', 'telephone'],
    aide: 'Une ligne par chauffeur. Le véhicule est facultatif : s\'il est rempli, le type et l\'immatriculation sont obligatoires.',
    modele: [['Nom', 'Moussa Diop', 'Awa Ndiaye'], ['Téléphone', '771234567', '781112233'], ['Email', '', 'awa@exemple.sn'],
      ['N° permis', 'SN123456', ''], ['Expiration permis', '31/05/2028', ''], ['Type de véhicule', 'Voiture course', 'Moto-taxi (Jakarta)'],
      ['Marque', 'Toyota', 'TVS'], ['Modèle', 'Corolla', ''], ['Couleur', 'Blanc', 'Rouge'], ['Année', '2018', '2022'],
      ['Places', '4', '1'], ['Immatriculation', 'DK-1234-AB', 'TH-567-C']],
  },
  clients: {
    titre: 'Importer des clients',
    cles: ['nom', 'telephone', 'email'],
    obligatoires: ['nom', 'telephone'],
    aide: 'Une ligne par client : nom (ou prénom + nom), téléphone, e-mail facultatif.',
    modele: [['Nom', 'Fatou Sow', 'Ibrahima Fall'], ['Téléphone', '770001122', '+221 76 555 44 33'], ['Email', 'fatou@exemple.sn', '']],
  },
  vehicules: {
    titre: 'Importer des véhicules',
    cles: ['typeVehicule', 'marque', 'modele', 'couleur', 'annee', 'immatriculation', 'places', 'telephoneChauffeur'],
    obligatoires: ['typeVehicule', 'immatriculation'],
    aide: 'Une ligne par véhicule. Mettez le téléphone d\'un chauffeur déjà inscrit pour lui rattacher le véhicule (son ancien véhicule est détaché).',
    modele: [['Type', 'Taxi-Bokko', 'Camion'], ['Marque', 'Peugeot', 'Isuzu'], ['Modèle', '406', ''], ['Couleur', 'Jaune', 'Blanc'],
      ['Année', '2010', '2015'], ['Places', '4', '3'], ['Immatriculation', 'DK-4321-BC', 'KL-889-A'], ['Téléphone du chauffeur', '771234567', '']],
  },
};

const LIBELLES = { nom: 'Nom', prenom: 'Prénom', telephone: 'Téléphone', email: 'E-mail', permis: 'N° permis', expirationPermis: 'Expiration permis',
  typeVehicule: 'Type de véhicule', marque: 'Marque', modele: 'Modèle', couleur: 'Couleur', annee: 'Année', immatriculation: 'Immatriculation',
  places: 'Places', telephoneChauffeur: 'Téléphone du chauffeur' };

const STATUTS = {
  A_CREER: ['badge-success', 'à créer'], A_METTRE_A_JOUR: ['badge-info', 'à mettre à jour'],
  CREE: ['badge-success', 'créé'], MIS_A_JOUR: ['badge-info', 'mis à jour'],
  IGNORE: ['badge-secondary', 'déjà inscrit'], ERREUR: ['badge-danger', 'erreur'],
};

export const normaliserTitre = t => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[°º]/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();

/** Lecture CSV : séparateur « ; », « , » ou tabulation (deviné sur la 1re ligne), guillemets, BOM d'Excel */
export function lireCsv(texte) {
  const t = texte.replace(/^\uFEFF/, '');
  const premiere = t.split(/\r?\n/, 1)[0] || '';
  const sep = [';', ',', '\t'].map(s => [s, premiere.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
  const lignes = [];
  let ligne = [], champ = '', guillemets = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (guillemets) {
      if (c === '"' && t[i + 1] === '"') { champ += '"'; i++; }
      else if (c === '"') guillemets = false;
      else champ += c;
    } else if (c === '"') guillemets = true;
    else if (c === sep) { ligne.push(champ); champ = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      ligne.push(champ); lignes.push(ligne); ligne = []; champ = '';
    } else champ += c;
  }
  if (champ !== '' || ligne.length) { ligne.push(champ); lignes.push(ligne); }
  return lignes.filter(l => l.some(c => c.trim() !== ''));
}

/** Tableau lu → objets {nom, telephone, …} + colonnes reconnues / ignorées */
export function interpreter(tableau, genre) {
  const { cles } = GENRES[genre];
  const permises = new Set([...cles, ...(genre === 'clients' ? ['prenom'] : [])]);
  const [entete = [], ...corps] = tableau;
  const correspondance = entete.map(titre => {
    const n = normaliserTitre(titre);
    // Véhicules : la colonne « Téléphone » de l'export est celle du chauffeur propriétaire
    if (genre === 'vehicules' && COLONNES.telephone.includes(n)) return 'telephoneChauffeur';
    const cle = Object.keys(COLONNES).find(k => COLONNES[k].includes(n));
    return cle && permises.has(cle) ? cle : null;
  });
  // Une même clé reconnue deux fois : la première colonne gagne
  const vues = new Set();
  const finale = correspondance.map(c => (c && !vues.has(c) ? (vues.add(c), c) : null));
  const lignes = corps.map(cellules => {
    const o = {};
    finale.forEach((cle, i) => { if (cle && (cellules[i] || '').trim()) o[cle] = cellules[i].trim(); });
    if (o.prenom) { o.nom = [o.prenom, o.nom].filter(Boolean).join(' '); delete o.prenom; }
    return o;
  });
  return {
    lignes,
    reconnues: [...vues].map(k => LIBELLES[k] || k),
    ignorees: entete.filter((_, i) => !finale[i]).filter(t => t.trim()),
    manquantes: GENRES[genre].obligatoires.filter(k => !vues.has(k) && !(k === 'nom' && vues.has('prenom'))).map(k => LIBELLES[k]),
  };
}

export default function ImportComptes({ genre, onTermine }) {
  const toast = useToast();
  const conf = GENRES[genre];
  const [ouvert, setOuvert] = useState(false);
  const [fichier, setFichier] = useState(null);       // { nom, lignes, reconnues, ignorees, manquantes }
  const [mettreAJour, setMettreAJour] = useState(false);
  const [rapport, setRapport] = useState(null);       // réponse du serveur
  const [enCours, setEnCours] = useState(false);
  const [filtre, setFiltre] = useState('');

  const fermer = () => { setOuvert(false); setFichier(null); setRapport(null); setMettreAJour(false); setFiltre(''); };

  const choisir = async e => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setRapport(null);
    if (!/\.(csv|txt)$/i.test(f.name)) { toast('Fichier CSV attendu (dans Excel : Fichier → Enregistrer sous → CSV)', 'error'); return; }
    let texte = await f.text();
    // Fichier enregistré en Windows-1252 par un ancien Excel : les accents deviennent « � »
    if (texte.includes('\uFFFD')) texte = new TextDecoder('windows-1252').decode(await f.arrayBuffer());
    const lu = interpreter(lireCsv(texte), genre);
    setFichier({ nom: f.name, ...lu });
  };

  const envoyer = async verifier => {
    setEnCours(true);
    try {
      const r = await apiImport[genre]({ lignes: fichier.lignes, verifier, mettreAJour });
      setRapport(r);
      setFiltre('');
      if (!verifier) {
        const c = r.compte || {};
        toast(`${c.CREE || 0} créé(s), ${c.MIS_A_JOUR || 0} mis à jour, ${c.ERREUR || 0} erreur(s)`, c.ERREUR ? 'warning' : 'success');
        Audit.log(`IMPORT_${genre.toUpperCase()}`, `${fichier.nom} : ${c.CREE || 0} créé(s), ${c.MIS_A_JOUR || 0} mis à jour, ${c.IGNORE || 0} ignoré(s), ${c.ERREUR || 0} erreur(s)`);
        onTermine?.();
      }
    } catch (e) { toast(e.message, 'error'); }
    finally { setEnCours(false); }
  };

  const modele = () => telechargerCsv(`modele-import-${genre}`, conf.modele.map(([titre], i) => [titre, l => conf.modele[i][l + 1]]), [0, 1]);
  const c = rapport?.compte || {};
  const aEnregistrer = (c.A_CREER || 0) + (c.A_METTRE_A_JOUR || 0);
  const lignesRapport = (rapport?.lignes || []).filter(l => !filtre || l.statut === filtre);
  const termine = rapport && !rapport.verification;
  const trop = fichier && fichier.lignes.length > 2000;

  return (
    <>
      <button className="nd-btn nd-btn-outline" onClick={() => setOuvert(true)} title={conf.titre}><Upload size={14} /> Importer</button>
      <Modal open={ouvert} wide title={conf.titre} onClose={fermer}
        footer={<>
          <button className="nd-btn nd-btn-outline" onClick={fermer}>{termine ? 'Fermer' : 'Annuler'}</button>
          {fichier && !termine && !rapport && (
            <button className="nd-btn nd-btn-primary" disabled={enCours || !fichier.lignes.length || fichier.manquantes.length > 0 || trop} onClick={() => envoyer(true)}>
              {enCours ? <><div className="nd-spinner-sm" /> Vérification…</> : `Vérifier ${fichier.lignes.length} ligne(s)`}
            </button>)}
          {rapport?.verification && (
            <button className="nd-btn nd-btn-primary" disabled={enCours || !aEnregistrer} onClick={() => envoyer(false)}>
              {enCours ? <><div className="nd-spinner-sm" /> Import…</> : `Importer ${aEnregistrer} ligne(s)`}
            </button>)}
        </>}>
        {!termine && <>
          <div className="nd-alert nd-alert-info" style={{ display: 'block', lineHeight: 1.6 }}>
            {conf.aide}<br />
            Colonnes reconnues : <b>{conf.cles.map(k => LIBELLES[k]).join(', ')}</b> (dans n'importe quel ordre ; les autres colonnes sont ignorées).
            Un fichier exporté depuis cette page se réimporte tel quel.
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <label className="nd-btn nd-btn-primary" style={{ cursor: 'pointer' }}>
              <Upload size={14} /> {fichier ? 'Choisir un autre fichier' : 'Choisir le fichier CSV'}
              <input type="file" accept=".csv,.txt,text/csv" onChange={choisir} style={{ display: 'none' }} aria-label="Fichier à importer" />
            </label>
            <button type="button" className="nd-btn nd-btn-outline" onClick={modele}><Download size={14} /> Télécharger le modèle</button>
            <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13 }}>
              <input type="checkbox" checked={mettreAJour} onChange={e => { setMettreAJour(e.target.checked); setRapport(null); }} />
              {genre === 'vehicules' ? 'Compléter les véhicules déjà enregistrés (même plaque)' : 'Compléter les comptes déjà inscrits (même téléphone)'}
            </label>
          </div>
        </>}

        {fichier && !rapport && (
          <div className="nd-card"><div className="nd-card-body">
            <div><b>{fichier.nom}</b> : {fichier.lignes.length} ligne(s)</div>
            <div className="nd-cell-sub">Colonnes reconnues : {fichier.reconnues.join(', ') || 'aucune'}</div>
            {fichier.ignorees.length > 0 && <div className="nd-cell-sub">Colonnes ignorées : {fichier.ignorees.join(', ')}</div>}
            {fichier.manquantes.length > 0 && <div className="nd-alert nd-alert-danger" style={{ marginTop: 8 }}><AlertTriangle size={14} /> Colonne(s) obligatoire(s) absente(s) : {fichier.manquantes.join(', ')}</div>}
            {trop && <div className="nd-alert nd-alert-danger" style={{ marginTop: 8 }}><AlertTriangle size={14} /> 2000 lignes au maximum par import : coupez le fichier en plusieurs.</div>}
          </div></div>
        )}

        {rapport && <>
          <div className={`nd-alert ${termine ? 'nd-alert-success' : 'nd-alert-info'}`} style={{ display: 'block' }}>
            {termine ? <><CheckCircle2 size={14} /> Import terminé : </> : <>Vérification (rien n'est encore enregistré) : </>}
            {Object.entries(c).map(([s, n]) => `${n} ${(STATUTS[s] || ['', s])[1]}`).join(' · ')}
            {!termine && !aEnregistrer && <div style={{ marginTop: 4 }}>Aucune ligne à enregistrer.</div>}
          </div>
          <div className="sv-chips">
            <button type="button" className={`sv-chip ${!filtre ? 'active' : ''}`} onClick={() => setFiltre('')}>Toutes ({rapport.lignes.length})</button>
            {Object.entries(c).map(([s, n]) => (
              <button key={s} type="button" className={`sv-chip ${filtre === s ? 'active' : ''}`} onClick={() => setFiltre(s)}>{(STATUTS[s] || ['', s])[1]} ({n})</button>
            ))}
          </div>
          <div className="nd-table-wrap" style={{ maxHeight: 360, overflow: 'auto' }}>
            <table className="nd-table">
              <thead><tr><th>Ligne</th><th>{genre === 'vehicules' ? 'Véhicule' : 'Nom'}</th><th>Résultat</th><th>Détail</th></tr></thead>
              <tbody>
                {lignesRapport.map(l => {
                  const [cl, lib] = STATUTS[l.statut] || ['badge-secondary', l.statut];
                  return <tr key={l.ligne}>
                    <td className="nd-table-id">{l.ligne + 1}</td>
                    <td>{l.nom || '—'}</td>
                    <td><span className={`nd-badge ${cl}`}>{lib}</span></td>
                    <td><small>{l.message}{l.id ? ` (#${l.id})` : ''}</small></td>
                  </tr>;
                })}
              </tbody>
            </table>
          </div>
          <div className="nd-cell-sub">Le numéro de ligne est celui du fichier (la ligne 1 contient les titres).</div>
        </>}
      </Modal>
    </>
  );
}
