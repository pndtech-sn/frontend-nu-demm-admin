import { useMemo, useState } from 'react';
import LogoDecore, { ACCESSOIRES } from './AccessoireLogo';

/**
 * Fêtes et événements (section de « Contrôle des apps ») : le seul endroit où se règle l'habillage de fête des deux apps.
 *  - un calendrier (dates de début et de fin, thème animé, message) : le serveur choisit tout seul la fête du jour,
 *    rien à remettre à « Aucun » après ;
 *  - un thème forcé tout de suite (match des Lions, événement imprévu), prioritaire sur le calendrier.
 * « Revenir aux effets visuels » arrête la fête affichée (thème forcé arrêté, fête du calendrier marquée « annulée »,
 * réactivable) : les apps retrouvent le ciel réglé dans « Effets visuels ».
 * Les apps relisent ces réglages toutes les 30 secondes. Enregistré avec le bouton de « Contrôle des apps ».
 */

/** [id, nom, emoji, couleur 1, couleur 2, décor si « Animé »] — mêmes couleurs que dans les apps */
export const THEMES = [
  ['NOUVEL_AN', 'Nouvel An', '🎆', '#1E1B4B', '#7C3AED', "Feux d'artifice et étoiles"],
  ['NOEL', 'Noël', '🎄', '#14532D', '#B91C1C', 'Flocons de neige'],
  ['TABASKI', 'Tabaski', '🐑', '#065F46', '#B7791F', 'Croissant et étoiles dorés'],
  ['KORITE', 'Korité', '🌙', '#064E3B', '#CA8A04', 'Croissant et étoiles dorés'],
  ['RAMADAN', 'Ramadan', '🌙', '#1E3A8A', '#B7791F', 'Lanternes, croissant et étoiles'],
  ['TAMKHARIT', 'Tamkharit', '🌙', '#312E81', '#0F766E', 'Nuit étoilée et croissant'],
  ['MAGAL', 'Magal', '✨', '#713F12', '#D97706', 'Rayons de lumière dorée'],
  ['GAMOU', 'Gamou', '✨', '#14532D', '#CA8A04', 'Rayons verts et étoiles dorées'],
  ['INDEPENDANCE', '4 avril', '🇸🇳', '#00853F', '#E31B23', 'Ruban tricolore et étoile verte'],
  ['CAN', 'CAN / Lions', '⚽', '#00853F', '#E31B23', 'Confettis vert-jaune-rouge'],
  ['PAQUES', 'Pâques', '🐣', '#7C3AED', '#F59E0B', 'Fleurs pastel qui montent'],
  ['SAINT_VALENTIN', 'Saint-Valentin', '❤️', '#9F1239', '#E11D48', 'Cœurs qui montent'],
  ['FETE_DES_MERES', 'Fête des mères', '💐', '#9D174D', '#DB2777', 'Fleurs et cœurs'],
  ['OCTOBRE_ROSE', 'Octobre rose', '🎀', '#BE185D', '#EC4899', 'Ruban rose et étincelles'],
  ['NOVEMBRE_BLEU', 'Novembre bleu', '💙', '#1E3A8A', '#3B82F6', 'Ruban bleu et étincelles'],
];
const THEME = Object.fromEntries(THEMES.map(t => [t[0], t]));
/** Décor des barres du haut des apps pendant une fête (FETE_DECOR) */
const DECORS = [
  ['BANDE', '▬ Bande simple', 'Une fine bande fixe aux couleurs de la fête'],
  ['ANIME', '✨ Animé', 'Étoiles, flocons, feux d\'artifice, cœurs… qui bougent'],
  ['AUCUN', '∅ Aucun décor', 'Seulement la bannière du message'],
];
const MAX_MESSAGE = 90;

/** Date du jour à Dakar (AAAA-MM-JJ) */
const aujourdhui = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Africa/Dakar' });
const joli = d => (d ? new Date(`${d}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }) : '');
const plusUnAn = d => { const [a, m, j] = d.split('-'); return `${Number(a) + 1}-${m}-${j}`; };

/** Même choix que le serveur : la fête en cours la plus récemment commencée (à égalité, la plus courte) */
const feteDuJour = (liste, jour) => liste
  .filter(f => !f.annulee && f.debut && f.fin && f.debut <= jour && jour <= f.fin)
  .sort((a, b) => (a.debut === b.debut ? a.fin.localeCompare(b.fin) : b.debut.localeCompare(a.debut)))[0];

function lireCalendrier(json) {
  try { const l = JSON.parse(json || '[]'); return Array.isArray(l) ? l : []; } catch { return []; }
}

/** Fête que voient les apps en ce moment (avec les modifications pas encore enregistrées), ou null */
export function feteVisible(form) {
  const force = form.THEME_FETE || 'AUCUN';
  if (force !== 'AUCUN') return { theme: force, message: form.FETE_MESSAGE || '', nom: THEME[force]?.[1] || force, force: true };
  if (form.FETES_AUTO === 'false') return null;
  const f = feteDuJour(lireCalendrier(form.FETES_CALENDRIER), aujourdhui());
  return f ? { theme: f.theme, message: f.message, nom: f.nom, fin: f.fin, force: false } : null;
}

/**
 * Arrête la fête affichée et rend aux apps leur ciel habituel (« Effets visuels ») : thème forcé arrêté et fête
 * du calendrier en cours marquée « annulée » (elle reste dans le calendrier et peut être réactivée).
 */
export function revenirAuxEffets(form, set) {
  set('THEME_FETE', 'AUCUN');
  set('FETE_MESSAGE', '');
  const jour = aujourdhui();
  const liste = lireCalendrier(form.FETES_CALENDRIER);
  const enCours = f => !f.annulee && f.debut <= jour && jour <= f.fin;
  if (liste.some(enCours)) set('FETES_CALENDRIER', JSON.stringify(liste.map(f => (enCours(f) ? { ...f, annulee: true } : f))));
}

/** Aperçu de la bannière telle qu'elle apparaît dans les apps */
function Apercu({ theme, message, petit = false }) {
  const t = THEME[theme];
  if (!t) return null;
  return (
    <div className={`fe-banniere${petit ? ' petit' : ''}`} style={{ background: `linear-gradient(90deg, ${t[3]}, ${t[4]})` }}>
      <span className="fe-emoji">{t[2]}</span>
      <span className="fe-msg">{message || <em style={{ opacity: .75 }}>Sans message : pas de bannière, seulement le décor</em>}</span>
    </div>
  );
}

/** Aperçu de la barre du haut d'une app avec le décor choisi */
function ApercuBarre({ theme, decor }) {
  const t = THEME[theme];
  if (!t) return null;
  return (
    <div className="fe-barre">
      <span>Ñu Demm</span>
      {decor === 'BANDE' && <i className="fe-barre-bande" style={{ background: `linear-gradient(90deg, ${t[3]}, ${t[4]}, ${t[3]})` }} />}
      {decor === 'ANIME' && <i className="fe-barre-anime" aria-hidden>{t[2]} ✦ · ✦ {t[2]} · ✦</i>}
    </div>
  );
}

function TuileTheme({ id, actif, onClick }) {
  const t = THEME[id];
  return (
    <button type="button" className={`fe-tuile${actif ? ' actif' : ''}`} onClick={onClick}
      style={{ background: `linear-gradient(135deg, ${t[3]}, ${t[4]})` }} title={`Décor animé : ${t[5]} · logo : ${ACCESSOIRES[id] || 'sans accessoire'}`}>
      <span className="fe-tuile-emoji">{t[2]}</span>
      <b>{t[1]}</b>
    </button>
  );
}

/** Erreur à montrer avant d'enregistrer « Contrôle des apps » (null = tout va bien) */
export function erreurFetes(form) {
  if ((form.FETE_MESSAGE || '').length > MAX_MESSAGE) return `Fêtes : message de ${MAX_MESSAGE} caractères au plus`;
  for (const [i, f] of lireCalendrier(form.FETES_CALENDRIER).entries()) {
    const e = erreurFete(f);
    if (e) return `Fêtes : ${f.nom || `fête n° ${i + 1}`} : ${e}`;
  }
  return null;
}

function erreurFete(f) {
  if (!f.nom?.trim()) return 'nom obligatoire';
  if (!f.debut || !f.fin) return 'dates obligatoires';
  if (f.fin < f.debut) return 'la fin est avant le début';
  if ((new Date(f.fin) - new Date(f.debut)) / 864e5 > 62) return '62 jours au plus';
  if ((f.message || '').length > MAX_MESSAGE) return `message de ${MAX_MESSAGE} caractères au plus`;
  return null;
}

export default function ReglagesFetes({ form, set, modifiable = true }) {
  const [voirPassees, setVoirPassees] = useState(false);
  const force = form.THEME_FETE || 'AUCUN';
  const message = form.FETE_MESSAGE || '';
  const auto = form.FETES_AUTO !== 'false';
  const decor = DECORS.some(([d]) => d === form.FETE_DECOR) ? form.FETE_DECOR : 'BANDE';
  const liste = useMemo(() => lireCalendrier(form.FETES_CALENDRIER), [form.FETES_CALENDRIER]);
  const setListe = maj => set('FETES_CALENDRIER', JSON.stringify(typeof maj === 'function' ? maj(liste) : maj));
  const setForce = v => { set('THEME_FETE', v); if (v === 'AUCUN') set('FETE_MESSAGE', ''); };

  const jour = aujourdhui();
  const enCours = feteDuJour(liste, jour);
  const prochaine = [...liste].filter(f => !f.annulee && f.debut > jour).sort((a, b) => a.debut.localeCompare(b.debut))[0];
  const annuleeDuJour = liste.find(f => f.annulee && f.debut <= jour && jour <= f.fin);
  const logo = form.FETE_LOGO !== 'false';

  // Ce que voient les apps (avec les modifications pas encore enregistrées)
  const visible = force !== 'AUCUN'
    ? { theme: force, message, source: 'Thème forcé (prioritaire sur le calendrier)' }
    : auto && enCours
      ? { theme: enCours.theme, message: enCours.message, source: `Calendrier : ${enCours.nom}, jusqu'au ${joli(enCours.fin)}` }
      : null;

  const changer = (i, champ, v) => setListe(l => l.map((f, k) => (k === i ? { ...f, [champ]: v } : f)));
  const ajouter = (modele = {}) => setListe(l => [...l, { nom: '', theme: 'NOUVEL_AN', debut: jour, fin: jour, message: '', ...modele }]);
  const statut = f => (f.fin < jour ? 'passee' : f.debut > jour ? 'avenir' : 'encours');
  const erreurs = liste.map(erreurFete);

  const triees = liste.map((f, i) => ({ f, i })).sort((a, b) => (a.f.debut || '').localeCompare(b.f.debut || ''));
  const passees = triees.filter(x => statut(x.f) === 'passee');
  const affichees = voirPassees ? triees : triees.filter(x => statut(x.f) !== 'passee');

  return (
    <div id="fetes" className="fe-page" style={{ marginTop: 16 }}>
      <style>{CSS}</style>
      {/* En ce moment */}
      <div className="nd-card fe-maintenant">
        <div className="nd-card-header">
          <span className="nd-card-title">🎉 Fêtes : en ce moment dans les apps</span>
          {visible ? <span className="nd-badge badge-success">● Fête affichée</span> : <span className="nd-badge badge-secondary">Aucune fête</span>}
        </div>
        <div className="nd-card-body">
          {visible ? (
            <>
              <div className="fe-telephone">
                <ApercuBarre theme={visible.theme} decor={decor} />
                {visible.message && <Apercu theme={visible.theme} message={visible.message} />}
                {logo && <div className="fe-logo-apercu"><LogoDecore fete={visible.theme} taille={110} /><small className="nd-cell-sub">Logo des apps : {ACCESSOIRES[visible.theme]}</small></div>}
              </div>
              <small className="nd-cell-sub">{visible.source}</small>
              {modifiable && (
                <div style={{ marginTop: 10 }}>
                  <button type="button" className="nd-btn nd-btn-primary" onClick={() => revenirAuxEffets(form, set)}>↩ Revenir aux effets visuels</button>
                  <small className="nd-cell-sub" style={{ display: 'block', marginTop: 4 }}>
                    Arrête cette fête tout de suite{force === 'AUCUN' ? ' (elle reste dans le calendrier, marquée « annulée », et peut être réactivée)' : ''} :
                    les apps reprennent le ciel réglé dans « Effets visuels » et le logo normal. Puis « 💾 Enregistrer ».
                  </small>
                </div>
              )}
            </>
          ) : (
            <p className="nd-cell-sub" style={{ margin: 0 }}>
              Ciel normal dans les apps (« Effets visuels »).
              {annuleeDuJour && <> La fête <b>{THEME[annuleeDuJour.theme]?.[2]} {annuleeDuJour.nom}</b> est annulée.{' '}
                {modifiable && <button type="button" className="nd-btn nd-btn-outline nd-btn-sm"
                  onClick={() => setListe(l => l.map(f => (f.annulee && f.debut <= jour && jour <= f.fin ? { ...f, annulee: false } : f)))}>Réactiver</button>}</>}
              {prochaine && auto && <> Prochaine fête : <b>{THEME[prochaine.theme]?.[2]} {prochaine.nom}</b>, le {joli(prochaine.debut)}.</>}
            </p>
          )}
          <div className="nd-form-group" style={{ marginTop: 16 }}>
            <label>Décor sur les barres du haut des apps</label>
            <div className="fe-decors">
              {DECORS.map(([id, nom, aide]) => (
                <button key={id} type="button" disabled={!modifiable} className={`fe-decor${decor === id ? ' actif' : ''}`}
                  onClick={() => set('FETE_DECOR', id)}>
                  <b>{nom}</b><small>{aide}</small>
                </button>
              ))}
            </div>
            <small className="nd-cell-sub">La bannière du message reste toujours une bande simple, sans animation (versions 1.1.2 et plus des apps).</small>
          </div>
          <div className="nd-form-group" style={{ marginTop: 12 }}>
            <label className="fe-interrupteur">
              <input type="checkbox" checked={logo} disabled={!modifiable} onChange={e => set('FETE_LOGO', String(e.target.checked))} />
              <span>Décorer le logo des apps pendant les fêtes (comme Snapchat)</span>
            </label>
            <small className="nd-cell-sub">
              Un accessoire se pose sur le « Ñ » du logo : écran de lancement, connexion, inscription, notifications. Bonnet à Noël,
              chapeau au Nouvel An, croissant à la Tabaski et à la Korité, drapeau le 4 avril… (versions des apps qui suivent la 1.1.2).
            </small>
          </div>
          <small className="nd-cell-sub" style={{ display: 'block', marginTop: 8 }}>Aperçu avec vos modifications ; elles partent dans les apps avec « 💾 Enregistrer » en haut de la page.</small>
        </div>
      </div>

      {/* Thème forcé */}
      <div className="nd-card" style={{ marginTop: 16 }}>
        <div className="nd-card-header">
          <span className="nd-card-title">⚡ Forcer un thème maintenant</span>
          {force !== 'AUCUN' && <button className="nd-btn nd-btn-outline nd-btn-sm" disabled={!modifiable} onClick={() => setForce('AUCUN')}>Arrêter le thème forcé</button>}
        </div>
        <div className="nd-card-body">
          <small className="nd-cell-sub" style={{ display: 'block', marginBottom: 12 }}>
            Pour un événement imprévu (victoire des Lions, annonce…). Il passe avant le calendrier et reste jusqu'à ce que vous l'arrêtiez.
          </small>
          <div className="fe-grille">
            {THEMES.map(([id]) => <TuileTheme key={id} id={id} actif={force === id} onClick={() => modifiable && setForce(force === id ? 'AUCUN' : id)} />)}
          </div>
          {force !== 'AUCUN' && (
            <div className="nd-form-group" style={{ marginTop: 14 }}>
              <label>Message affiché dans les apps</label>
              <input className="nd-input" maxLength={MAX_MESSAGE} disabled={!modifiable} value={message} placeholder="Ex. Bravo les Lions ! 🦁"
                onChange={e => set('FETE_MESSAGE', e.target.value)} />
              <small className="nd-cell-sub">{message.length}/{MAX_MESSAGE} caractères · vide = décor seulement, sans bannière</small>
            </div>
          )}
        </div>
      </div>

      {/* Calendrier */}
      <div className="nd-card" style={{ marginTop: 16 }}>
        <div className="nd-card-header">
          <span className="nd-card-title">📅 Calendrier des fêtes</span>
          <label className="fe-interrupteur">
            <input type="checkbox" checked={auto} disabled={!modifiable} onChange={e => set('FETES_AUTO', String(e.target.checked))} />
            <span>{auto ? 'Automatique : activé' : 'Automatique : coupé'}</span>
          </label>
        </div>
        <div className="nd-card-body">
          <small className="nd-cell-sub" style={{ display: 'block', marginBottom: 12 }}>
            Chaque fête s'affiche toute seule du premier au dernier jour (heure de Dakar), puis le ciel redevient normal.
            Les dates des fêtes musulmanes sont approximatives : ajustez-les après l'annonce officielle.
          </small>
          {affichees.length === 0 && <p className="nd-cell-sub">Aucune fête à venir.</p>}
          <div className="fe-liste">
            {affichees.map(({ f, i }) => {
              const t = THEME[f.theme] || THEMES[0];
              const st = statut(f);
              return (
                <div key={i} className={`fe-ligne ${st}${f.annulee ? ' annulee' : ''}`} style={{ borderLeftColor: t[4] }}>
                  <div className="fe-ligne-tete">
                    <span className="fe-pastille" style={{ background: `linear-gradient(135deg, ${t[3]}, ${t[4]})` }}>{t[2]}</span>
                    <input className="nd-input fe-nom" placeholder="Nom de la fête" maxLength={40} disabled={!modifiable}
                      value={f.nom} onChange={e => changer(i, 'nom', e.target.value)} />
                    {f.annulee && st !== 'passee' && <span className="nd-badge badge-secondary">Annulée</span>}
                    {st === 'encours' && !f.annulee && <span className="nd-badge badge-success">En cours</span>}
                    {st === 'avenir' && <span className="nd-badge badge-info">À venir</span>}
                    {st === 'passee' && <span className="nd-badge badge-secondary">Passée</span>}
                    {erreurs[i] && <span className="nd-badge badge-danger">{erreurs[i]}</span>}
                    <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
                      {modifiable && st !== 'passee' && <button type="button" className="nd-btn nd-btn-ghost nd-btn-sm"
                        title={f.annulee ? 'Remettre cette fête dans les apps' : 'Ne pas afficher cette fête (les apps gardent leur ciel habituel)'}
                        onClick={() => changer(i, 'annulee', !f.annulee)}>{f.annulee ? 'Réactiver' : 'Annuler'}</button>}
                      {modifiable && <button type="button" className="nd-btn nd-btn-ghost nd-btn-sm" title="Ajouter la même fête l'année suivante"
                        onClick={() => ajouter({ ...f, nom: f.nom.replace(/\d{4}/, y => String(Number(y) + 1)), debut: plusUnAn(f.debut), fin: plusUnAn(f.fin), message: (f.message || '').replace(/\d{4}/, y => String(Number(y) + 1)) })}>+1 an</button>}
                      {modifiable && <button type="button" className="nd-btn nd-btn-ghost nd-btn-sm" title="Supprimer"
                        onClick={() => window.confirm(`Supprimer « ${f.nom || 'cette fête'} » ?`) && setListe(l => l.filter((_, k) => k !== i))}>🗑</button>}
                    </div>
                  </div>
                  <div className="fe-ligne-champs">
                    <label>Thème
                      <select className="nd-input nd-select" disabled={!modifiable} value={f.theme} onChange={e => changer(i, 'theme', e.target.value)}>
                        {THEMES.map(([id, nom, em]) => <option key={id} value={id}>{em} {nom}</option>)}
                      </select>
                    </label>
                    <label>Du
                      <input className="nd-input" type="date" disabled={!modifiable} value={f.debut} onChange={e => changer(i, 'debut', e.target.value)} />
                    </label>
                    <label>Au
                      <input className="nd-input" type="date" disabled={!modifiable} value={f.fin} onChange={e => changer(i, 'fin', e.target.value)} />
                    </label>
                    <label className="fe-message">Message ({(f.message || '').length}/{MAX_MESSAGE})
                      <input className="nd-input" maxLength={MAX_MESSAGE} disabled={!modifiable} value={f.message || ''} placeholder="Ex. Bonne fête de Tabaski ! Déwénati 🐑"
                        onChange={e => changer(i, 'message', e.target.value)} />
                    </label>
                  </div>
                  <Apercu theme={f.theme} message={f.message} petit />
                </div>
              );
            })}
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
            {modifiable && <button type="button" className="nd-btn nd-btn-outline" onClick={() => ajouter()}>➕ Ajouter une fête</button>}
            {passees.length > 0 && <button type="button" className="nd-btn nd-btn-ghost" onClick={() => setVoirPassees(v => !v)}>
              {voirPassees ? 'Cacher les fêtes passées' : `Voir les fêtes passées (${passees.length})`}</button>}
          </div>
        </div>
      </div>
    </div>
  );
}

const CSS = `
.fe-banniere{display:flex;align-items:center;gap:10px;padding:8px 14px;border-radius:12px;color:#fff;font-weight:700;font-size:14px;line-height:1.25}
.fe-banniere.petit{padding:6px 12px;font-size:13px;margin-top:10px}
.fe-emoji{font-size:18px;flex:none}
.fe-msg{position:relative;z-index:1}
.fe-barre{position:relative;overflow:hidden;height:44px;border-radius:12px;background:#4C1D95;color:#fff;font-weight:700;display:flex;align-items:center;padding:0 14px;margin-bottom:10px}
.fe-barre-bande{position:absolute;left:0;right:0;bottom:0;height:4px}
.fe-barre-anime{position:absolute;right:14px;font-style:normal;letter-spacing:6px;opacity:.9}
.fe-decors{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;max-width:720px}
.fe-decor{display:flex;flex-direction:column;gap:2px;text-align:left;padding:10px 12px;border-radius:12px;border:2px solid var(--nd-border);background:var(--nd-surface);color:inherit;cursor:pointer}
.fe-decor small{color:var(--nd-text-muted);font-size:11px}
.fe-decor.actif{border-color:var(--nd-primary);background:rgba(124,58,237,.08)}
.fe-telephone{max-width:420px;padding:14px;border-radius:26px;background:var(--nd-surface2);border:1px solid var(--nd-border);margin-bottom:8px}
.fe-grille{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.fe-tuile{display:flex;flex-direction:column;align-items:flex-start;gap:2px;padding:12px;border-radius:14px;border:3px solid transparent;color:#fff;text-align:left;cursor:pointer;transition:transform .15s,box-shadow .15s}
.fe-tuile:hover{transform:translateY(-2px);box-shadow:0 8px 18px rgba(0,0,0,.18)}
.fe-tuile.actif{border-color:#fff;box-shadow:0 0 0 3px var(--nd-primary),0 10px 22px rgba(0,0,0,.25)}
.fe-tuile-emoji{font-size:24px}
.fe-tuile small{opacity:.85;font-size:11px;line-height:1.2}
.fe-interrupteur{display:flex;align-items:center;gap:8px;font-weight:600;cursor:pointer}
.fe-liste{display:grid;gap:12px}
.fe-ligne{border:1px solid var(--nd-border);border-left:5px solid;border-radius:12px;padding:12px;background:var(--nd-surface)}
.fe-ligne.passee,.fe-ligne.annulee{opacity:.6}
.fe-logo-apercu{display:flex;align-items:center;gap:12px;margin-top:12px;padding:10px;border-radius:14px;background:#fff}
.fe-ligne.encours{box-shadow:0 0 0 2px rgba(34,197,94,.35)}
.fe-ligne-tete{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px}
.fe-pastille{width:34px;height:34px;border-radius:10px;display:grid;place-items:center;font-size:18px;flex:none}
.fe-nom{max-width:260px;font-weight:700}
.fe-ligne-champs{display:grid;grid-template-columns:minmax(160px,1fr) 150px 150px minmax(220px,2fr);gap:10px}
.fe-ligne-champs label{display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--nd-text-muted);font-weight:600}
@media (max-width:900px){.fe-ligne-champs{grid-template-columns:1fr 1fr}.fe-message{grid-column:1/-1}}
`;
