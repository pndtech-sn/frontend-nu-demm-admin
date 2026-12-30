/**
 * Présentation commune des réglages (Contrôle des apps) : chaque réglage a le même format, compréhensible sans
 * connaître le projet :
 *  - un titre en langage simple et l'app concernée (app client, app chauffeur, les deux) ;
 *  - ce que le réglage change, en une ou deux phrases ;
 *  - la valeur par défaut (envoyée par le serveur) et « Rétablir » quand la valeur est différente.
 */

const CIBLES = {
  CLIENT: ['📱 App client', '#2563eb'],
  CHAUFFEUR: ['🚖 App chauffeur', '#15803d'],
  LES_DEUX: ['📱 🚖 Les deux apps', '#7c3aed'],
  ADMIN: ['🖥 Administration', '#b45309'],
};

/** Petite étiquette : quelle app ce réglage change */
export function Cible({ apps }) {
  const c = CIBLES[apps];
  if (!c) return null;
  return <span className="rg-cible" style={{ color: c[1], borderColor: `${c[1]}55`, background: `${c[1]}0f` }}>{c[0]}</span>;
}

/** « Par défaut : 30 secondes · Rétablir », seulement quand la valeur a été changée (et que le défaut n'est pas vide) */
export function Defaut({ form, set, defauts, cle, texte }) {
  const d = defauts?.[cle];
  if (d === undefined || d === '') return null;
  const v = form[cle] ?? '';
  if (v === '' || String(v) === String(d)) return null;
  return (
    <small className="rg-defaut">
      Par défaut : <b>{texte ? texte(d) : d}</b>
      <button type="button" className="rg-retablir" onClick={() => set(cle, d)}>Rétablir</button>
    </small>
  );
}

/** Réglage chiffré (ou texte) : titre, app, champ + unité, explication, valeur par défaut */
export function Champ({ form, set, defauts, cle, titre, aide, unite, min, max, apps, type = 'number', placeholder, largeur = 110, desactive = false, children }) {
  const nombre = type === 'number';
  return (
    <div className="rg-champ">
      <div className="rg-tete"><label htmlFor={`rg-${cle}`}>{titre}</label><Cible apps={apps} /></div>
      <div className="rg-saisie">
        <input id={`rg-${cle}`} className="nd-input" type={type} min={min} max={max} disabled={desactive}
          style={{ maxWidth: largeur }} placeholder={placeholder ?? defauts?.[cle] ?? ''}
          value={form[cle] ?? ''} onChange={e => set(cle, nombre ? e.target.value.trim() : e.target.value)} />
        {unite && <span className="nd-cell-sub">{unite}</span>}
      </div>
      {aide && <small className="rg-aide">{aide}{nombre && min !== undefined && max !== undefined ? ` (de ${min} à ${max})` : ''}</small>}
      {children}
      <Defaut form={form} set={set} defauts={defauts} cle={cle} texte={unite && nombre ? d => `${d} ${unite}` : undefined} />
    </div>
  );
}

/** Réglage oui / non : titre, app, explication, interrupteur, valeur par défaut */
export function Bascule({ form, set, defauts, cle, titre, etiquette, aide, apps, danger = false, desactive = false, children }) {
  const actif = form[cle] === 'true';
  return (
    <div className="rg-bascule">
      <div className="rg-texte">
        <div className="rg-tete"><b>{titre}</b><Cible apps={apps} /></div>
        {aide && <small className="rg-aide">{aide}</small>}
        {children}
        <Defaut form={form} set={set} defauts={defauts} cle={cle} texte={d => (d === 'true' ? 'activé' : 'désactivé')} />
      </div>
      <button type="button" className={`cp-switch${actif ? ' on' : ''}${danger ? ' danger' : ''}`} disabled={desactive}
        onClick={() => set(cle, !actif)} aria-pressed={actif} aria-label={typeof titre === 'string' ? titre : etiquette}>
        <span />
      </button>
    </div>
  );
}

/** Bloc de réglages d'un même sujet, avec une phrase qui dit à quoi il sert */
export function Bloc({ icone, titre, resume, droite, children }) {
  return (
    <div className="nd-card rg-bloc">
      <div className="nd-card-header">
        <span className="nd-card-title">{icone} {titre}</span>
        {droite}
      </div>
      <div className="nd-card-body">
        {resume && <p className="rg-resume">{resume}</p>}
        {children}
      </div>
    </div>
  );
}

export const CSS_REGLAGES = `
.rg-bloc{margin-top:16px}
.rg-resume{margin:0 0 14px;color:var(--nd-text-muted);font-size:13px;line-height:1.5}
.rg-grille{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:18px 16px}
.rg-champ{display:flex;flex-direction:column;gap:5px}
.rg-tete{display:flex;flex-direction:column;align-items:flex-start;gap:5px}
.rg-tete label,.rg-tete b{font-weight:600;font-size:14px;line-height:1.35}
.rg-grille .rg-tete label,.rg-grille .rg-tete b{min-height:2.7em;display:flex;align-items:flex-end}
.rg-saisie{display:flex;align-items:center;gap:8px}
.rg-aide{color:var(--nd-text-muted);font-size:12px;line-height:1.45}
.rg-defaut{color:var(--nd-text-muted);font-size:11.5px;display:flex;align-items:center;gap:8px}
.rg-retablir{border:none;background:none;color:var(--nd-primary);font-weight:600;font-size:11.5px;cursor:pointer;padding:0;text-decoration:underline}
.rg-cible{font-size:10.5px;font-weight:700;padding:1px 7px;border-radius:999px;border:1px solid;white-space:nowrap}
.rg-bascule{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:12px 0;border-top:1px solid var(--nd-border)}
.rg-bascule:first-of-type{border-top:none;padding-top:0}
.rg-texte{display:flex;flex-direction:column;gap:4px;max-width:760px}
.rg-sous-titre{font-weight:700;font-size:13px;margin:18px 0 10px;color:var(--nd-text)}
.rg-onglets{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:8px;margin:4px 0 6px}
.rg-onglet{display:flex;flex-direction:column;align-items:flex-start;gap:2px;text-align:left;padding:10px 14px;border-radius:12px;border:2px solid var(--nd-border);background:var(--nd-surface);color:inherit;cursor:pointer;position:relative}
.rg-onglet small{color:var(--nd-text-muted);font-size:11px;font-weight:500}
.rg-onglet.actif{border-color:var(--nd-primary);background:rgba(124,58,237,.07)}
.rg-onglet .rg-point{position:absolute;top:8px;right:10px;width:8px;height:8px;border-radius:50%;background:#f59e0b}
`;
