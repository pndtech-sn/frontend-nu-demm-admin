import { useEffect, useState } from 'react';
import { Route, User, Car, Building2, Package, Ticket, CreditCard, Bell, StickyNote, BarChart3, MapPin } from 'lucide-react';
import { apiHistorique, fmtDT } from '../services/api';
import { Modal, Spinner, StatusBadge } from './ui';

/**
 * Fiches complètes (lecture seule) d'un trajet et d'une réservation :
 * tout ce que le serveur connaît, rangé par rubrique. Le code de retrait des colis n'est jamais affiché.
 */

export const fcfa = n => `${Number(n || 0).toLocaleString('fr-FR')} F`;
export const joli = t => (t || '').replace(/^(\d{2})(\d{3})(\d{2})(\d{2})$/, '$1 $2 $3 $4');

/** Rubrique de l'app client (même calcul que le serveur) */
export const CATEGORIES = {
  PARTICULIER: ['🚕', 'Taxi-Bokko', '#0E9384'],
  BUS: ['🚌', 'Bus (entreprises)', '#1570EF'],
  ALLO: ['🚐', 'Allô Sénégal', '#DC6803'],
};
export const BadgeCategorie = ({ c }) => {
  const [i, l, couleur] = CATEGORIES[c] || ['❔', c || '—', '#667085'];
  return <span className="nd-badge" style={{ background: `${couleur}1a`, color: couleur, whiteSpace: 'nowrap' }}>{i} {l}</span>;
};

const PAIEMENT = {
  PAYE: ['badge-success', 'Avance payée'],
  EN_ATTENTE: ['badge-warn', 'Avance à payer'],
  SANS_ACOMPTE: ['badge-info', 'À payer au chauffeur'],
  ECHEC: ['badge-danger', 'Paiement échoué'],
};
export const BadgePaiement = ({ s }) => {
  const [c, l] = PAIEMENT[s] || ['badge-secondary', s || '—'];
  return <span className={`nd-badge ${c}`}>{l}</span>;
};

const STATUT_COLIS = { EN_ATTENTE: 'En attente du chauffeur', ACCEPTE: 'Accepté', REFUSE: 'Refusé', ANNULE: 'Annulé', REMIS: 'Remis au destinataire' };
const PORTEE = { URBAIN: 'Urbain', INTERURBAIN: 'Interurbain', INTERNATIONAL: 'International' };
const oui = b => (b ? 'Oui' : 'Non');
const duree = m => (!m ? null : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, '0')}` : ''}`);

function Ligne({ label, children }) {
  const vide = children == null || children === '' || children === false;
  return <div className="nd-detail-row" style={{ gap: 12 }}><span className="nd-detail-key">{label}</span><span className="nd-detail-val">{vide ? '—' : children}</span></div>;
}

function Section({ icone: Icone, titre, children, droite }) {
  return (
    <div className="nd-card" style={{ marginBottom: 14 }}>
      <div className="nd-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <span className="nd-card-title" style={{ display: 'flex', gap: 8, alignItems: 'center' }}><Icone size={16} /> {titre}</span>
        {droite}
      </div>
      <div className="nd-card-body">{children}</div>
    </div>
  );
}

function Personne({ p, nom, telephone, id }) {
  return <>
    <Ligne label="Nom">{p?.nom || nom}</Ligne>
    <Ligne label="Téléphone">{joli(p?.telephone || telephone)}</Ligne>
    <Ligne label="ID">{p?.id ?? id}</Ligne>
    {p && <Ligne label="Compte">{p.actif === false ? <span className="nd-badge badge-danger">désactivé</span> : <span className="nd-badge badge-success">actif</span>}</Ligne>}
    {p?.dateInscription && <Ligne label="Inscrit le">{fmtDT(p.dateInscription)}</Ligne>}
  </>;
}

function Vehicule({ v }) {
  if (!v) return <div className="nd-cell-sub">Aucun véhicule rattaché</div>;
  return <>
    <Ligne label="Immatriculation">{v.numeroImmatriculation && <code>{v.numeroImmatriculation}</code>}</Ligne>
    <Ligne label="Type">{v.type}</Ligne>
    <Ligne label="Marque / modèle">{[v.marque, v.modele].filter(Boolean).join(' ')}</Ligne>
    <Ligne label="Couleur">{v.couleur}</Ligne>
    <Ligne label="Année">{v.anneeFabrication}</Ligne>
    <Ligne label="Places">{v.nombrePlaces}</Ligne>
  </>;
}

function Entreprise({ e }) {
  return <>
    <Ligne label="Nom">{e.nom}</Ligne>
    <Ligne label="Téléphone">{joli(e.telephone)}</Ligne>
    <Ligne label="Ville">{e.ville}</Ligne>
    <Ligne label="Statut">{e.statut && <StatusBadge status={e.statut} />}</Ligne>
    <Ligne label="Abonnement jusqu'au">{e.abonnementJusquau && fmtDT(e.abonnementJusquau)}</Ligne>
  </>;
}

/** Infos du trajet lui-même (itinéraire, date, places, colis, visibilité) */
function InfosTrajet({ t }) {
  return <>
    <Section icone={Route} titre={`Trajet #${t.id}`} droite={<span style={{ display: 'flex', gap: 6 }}><BadgeCategorie c={t.categorie} /><StatusBadge status={t.statut || 'ACTIF'} /></span>}>
      <Ligne label="Départ">{t.lieuDepart}</Ligne>
      {(t.arrets || []).map((a, i) => <Ligne key={i} label={`Arrêt ${i + 1}`}>{a}</Ligne>)}
      <Ligne label="Destination">{t.lieuDestination}</Ligne>
      <Ligne label="Date de départ">{fmtDT(t.dateHeureDepart)}{t.passe && <> <span className="nd-badge badge-secondary">passé</span></>}</Ligne>
      <Ligne label="Durée approx.">{duree(t.dureeMinutes)}</Ligne>
      <Ligne label="Portée">{PORTEE[t.portee] || t.portee}</Ligne>
      <Ligne label="Région / département">{[t.region, t.departement].filter(Boolean).join(' · ')}</Ligne>
      <Ligne label="Dans l'app client">{t.visibleApp
        ? <span style={{ color: 'var(--nd-green)' }}>✓ visible</span>
        : <span style={{ color: 'var(--nd-red)', fontWeight: 600 }}>✕ caché : {t.raisonCache}</span>}</Ligne>
      <Ligne label="Passagers">{t.transportePassagers === false ? 'Non' : `${t.nombrePlacesDisponibles ?? '—'} libre(s) / ${t.nombrePlacesTotal ?? '—'} · ${t.prixParPlace ? fcfa(t.prixParPlace) : '—'} la place`}</Ligne>
      <Ligne label="Colis">{t.transporteColis
        ? [t.colisPrix ? `${fcfa(t.colisPrix)} le colis` : null, t.colisNombreMax ? `${t.colisNombreMax} max` : null, t.colisPoidsMax ? `${t.colisPoidsMax} kg max` : null].filter(Boolean).join(' · ') || 'Oui'
        : 'Non'}</Ligne>
      {t.serieId && <Ligne label="Trajet régulier">série {t.serieId}</Ligne>}
      <Ligne label="Rappel au chauffeur">{oui(t.rappelChauffeurEnvoye)}</Ligne>
      <Ligne label="Créé le">{fmtDT(t.creationDate)}</Ligne>
      <Ligne label="Modifié le">{fmtDT(t.miseaJourDate)}</Ligne>
    </Section>
    {t.notes && <Section icone={StickyNote} titre="Notes du chauffeur"><div style={{ whiteSpace: 'pre-wrap', fontSize: 13 }}>{t.notes}</div></Section>}
    <Section icone={User} titre="Chauffeur"><Personne p={t.chauffeur} nom={t.nomChauffeur} telephone={t.telephone} id={t.chauffeurId} /></Section>
    <Section icone={Car} titre="Véhicule"><Vehicule v={t.vehicule} /></Section>
    {t.entreprise && <Section icone={Building2} titre="Entreprise"><Entreprise e={t.entreprise} /></Section>}
  </>;
}

function ListePaiements({ liste }) {
  if (!liste?.length) return <div className="nd-cell-sub">Aucun paiement en ligne</div>;
  return liste.map(p => (
    <div key={p.id} className="nd-detail-row" style={{ alignItems: 'flex-start', gap: 12 }}>
      <span>
        <b>{fcfa(p.montant)}</b> · {p.moyen || '—'} {p.simulation && <span className="nd-badge badge-warn">simulation</span>}
        <div className="nd-cell-sub">Réf. <code>{p.reference}</code> · créé {fmtDT(p.creeLe)}{p.payeLe ? ` · payé ${fmtDT(p.payeLe)}` : ''}</div>
        {p.versementStatut && <div className="nd-cell-sub">Versement au chauffeur : {p.versementStatut}{p.montantVerse ? ` (${fcfa(p.montantVerse)})` : ''}{p.verseLe ? ` le ${fmtDT(p.verseLe)}` : ''}</div>}
        {p.remboursementStatut && <div className="nd-cell-sub">Remboursement : {p.remboursementStatut}{p.montantRembourse ? ` (${fcfa(p.montantRembourse)})` : ''}</div>}
      </span>
      <StatusBadge status={p.statut} />
    </div>
  ));
}

/** Paiement, embarquement, rappels d'une réservation */
function InfosReservation({ r }) {
  return <>
    <Section icone={Ticket} titre={`Réservation #${r.id}`} droite={<StatusBadge status={r.statut || 'CONFIRMEE'} />}>
      <Ligne label="Billet">{r.codeBillet && <code>{r.codeBillet}</code>}</Ligne>
      <Ligne label="Places">{r.nombrePlaces}</Ligne>
      <Ligne label="Montant total">{fcfa(r.montantTotal)}</Ligne>
      <Ligne label="Réservé le">{fmtDT(r.dateReservation)}</Ligne>
      <Ligne label="Embarqué">{r.embarque ? `✅ ${fmtDT(r.embarqueLe)}${r.embarquePar ? ` (par ${r.embarquePar})` : ''}` : 'Non'}</Ligne>
      <Ligne label="Modifiée le">{fmtDT(r.miseaJourDate)}</Ligne>
    </Section>
    <Section icone={CreditCard} titre="Paiement" droite={<BadgePaiement s={r.paiementStatut} />}>
      <Ligne label="Payé en ligne">{oui(r.paiementEnLigne)}</Ligne>
      <Ligne label="Montant payé">{r.montantPaye ? fcfa(r.montantPaye) : null}</Ligne>
      <Ligne label="Reste au chauffeur">{fcfa(Math.max(0, (r.montantTotal || 0) - (r.paiementStatut === 'PAYE' ? r.montantPaye || 0 : 0)))}</Ligne>
      <Ligne label="Moyen">{r.moyenPaiement}</Ligne>
      <Ligne label="Transaction">{r.transactionId && <code>{r.transactionId}</code>}</Ligne>
      <Ligne label="Date du paiement">{r.datePaiement && fmtDT(r.datePaiement)}</Ligne>
      <div style={{ marginTop: 10 }}><div className="nd-detail-key" style={{ marginBottom: 4 }}>Paiements en ligne</div><ListePaiements liste={r.paiements} /></div>
    </Section>
    <Section icone={Bell} titre="Rappels envoyés au client">
      <Ligne label="La veille">{oui(r.rappelVeilleEnvoye)}</Ligne>
      <Ligne label="1 h avant">{oui(r.rappelHeureEnvoye)}</Ligne>
    </Section>
    {r.notes && <Section icone={StickyNote} titre="Notes du client"><div style={{ whiteSpace: 'pre-wrap', fontSize: 13 }}>{r.notes}</div></Section>}
  </>;
}

function useFiche(id, charger) {
  const [fiche, setFiche] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (id == null) return undefined;
    let actif = true;
    setFiche(null); setErr('');
    charger(id).then(f => actif && setFiche(f)).catch(e => actif && setErr(e.message));
    return () => { actif = false; };
  }, [id, charger]);
  return { fiche, err };
}

function Etat({ fiche, err }) {
  if (err) return <div className="nd-alert nd-alert-danger">⚠ {err}</div>;
  if (!fiche) return <div style={{ display: 'flex', justifyContent: 'center', padding: 30 }}><Spinner /></div>;
  return null;
}

/** Fiche complète d'un trajet : infos, chauffeur, véhicule, entreprise, totaux, réservations, colis */
export function FicheTrajet({ id, onClose, onVoirReservation }) {
  const { fiche: t, err } = useFiche(id, apiHistorique.ficheTrajet);
  const tot = t?.totaux || {};
  return (
    <Modal open={id != null} wide title={t ? `Trajet #${t.id} · ${t.lieuDepart || '—'} → ${t.lieuDestination || '—'}` : 'Fiche du trajet'} onClose={onClose}>
      <Etat fiche={t} err={err} />
      {t && <>
        <InfosTrajet t={t} />
        <Section icone={BarChart3} titre="Totaux">
          <Ligne label="Réservations">{`${tot.reservations || 0}${tot.reservationsAnnulees ? ` (+${tot.reservationsAnnulees} annulée(s))` : ''}`}</Ligne>
          <Ligne label="Places vendues">{`${tot.placesVendues || 0} / ${t.nombrePlacesTotal || 0}`}</Ligne>
          <Ligne label="Passagers embarqués">{tot.embarques || 0}</Ligne>
          <Ligne label="Montant des réservations">{fcfa(tot.montantReservations)}</Ligne>
          <Ligne label="Avances payées en ligne">{fcfa(tot.avancesPayees)}</Ligne>
          <Ligne label="Colis confiés">{`${tot.colis || 0} · ${fcfa(tot.montantColis)}`}</Ligne>
        </Section>
        <Section icone={Ticket} titre={`Réservations (${t.reservations?.length || 0})`}>
          {!t.reservations?.length ? <div className="nd-cell-sub">Aucune réservation</div> : t.reservations.map(r => (
            <div key={r.id} className="nd-detail-row" style={{ alignItems: 'flex-start', gap: 12 }}>
              <span>
                <b>#{r.id}</b> {r.codeBillet && <code>{r.codeBillet}</code>} · {r.nomClient || `Client ${r.clientId}`} {r.telephoneClient && `(${joli(r.telephoneClient)})`}
                <div className="nd-cell-sub">{r.nombrePlaces} place(s) · {fcfa(r.montantTotal)} · réservé {fmtDT(r.dateReservation)}{r.embarque ? ' · ✅ embarqué' : ''}</div>
              </span>
              <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center' }}>
                <BadgePaiement s={r.paiementStatut} /><StatusBadge status={r.statut} />
                {onVoirReservation && <button type="button" className="nd-btn nd-btn-ghost nd-btn-sm" onClick={() => onVoirReservation(r.id)}>Détails</button>}
              </span>
            </div>
          ))}
        </Section>
        <Section icone={Package} titre={`Colis confiés (${t.colis?.length || 0})`}>
          {!t.colis?.length ? <div className="nd-cell-sub">Aucun colis</div> : t.colis.map(c => (
            <div key={c.id} className="nd-detail-row" style={{ alignItems: 'flex-start', gap: 12 }}>
              <span>
                <b>#{c.id}</b> {c.description || 'Colis'}{c.taille ? ` · ${c.taille}` : ''}{c.poidsKg ? ` · ${c.poidsKg} kg` : ''} · <b>{fcfa(c.prix)}</b>
                <div className="nd-cell-sub">De {c.expediteurNom || `client ${c.expediteurId}`} {c.expediteurTelephone && `(${joli(c.expediteurTelephone)})`} → {c.nomDestinataire || '—'} {c.telephoneDestinataire && `(${joli(c.telephoneDestinataire)})`}</div>
                <div className="nd-cell-sub">Payé par {c.payeur === 'DESTINATAIRE' ? 'le destinataire' : "l'expéditeur"}{c.montantPayeEnLigne ? ` · ${fcfa(c.montantPayeEnLigne)} en ligne` : ''} · envoyé {fmtDT(c.creeLe)}{c.remisLe ? ` · remis ${fmtDT(c.remisLe)}` : ''}</div>
                {c.motifRefus && <div className="nd-cell-sub" style={{ color: 'var(--nd-red)' }}>Motif : {c.motifRefus}</div>}
              </span>
              <span className="nd-badge badge-secondary" style={{ whiteSpace: 'nowrap' }}>{STATUT_COLIS[c.statut] || c.statut}</span>
            </div>
          ))}
        </Section>
      </>}
    </Modal>
  );
}

/** Fiche complète d'une réservation : billet, paiement, embarquement, rappels, client et trajet */
export function FicheReservation({ id, onClose }) {
  const { fiche: r, err } = useFiche(id, apiHistorique.ficheReservation);
  return (
    <Modal open={id != null} wide title={r ? `Réservation #${r.id}${r.codeBillet ? ` · billet ${r.codeBillet}` : ''}` : 'Fiche de la réservation'} onClose={onClose}>
      <Etat fiche={r} err={err} />
      {r && <>
        <InfosReservation r={r} />
        <Section icone={MapPin} titre="Client"><Personne p={r.client} nom={r.nomClient} telephone={r.telephoneClient} id={r.clientId} /></Section>
        {r.trajet ? <InfosTrajet t={r.trajet} /> : <div className="nd-alert nd-alert-warn">Le trajet #{r.trajetId} n'existe plus.</div>}
      </>}
    </Modal>
  );
}
