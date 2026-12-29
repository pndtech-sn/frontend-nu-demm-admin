import { MENU_SECTIONS, ICONES } from './layout/Sidebar';

/**
 * Cases à cocher des modules de l'admin, rangées comme le menu.
 * value : modules cochés ; onChange(liste) ; permis : modules que l'on peut donner (null = tous) ;
 * role : modules du rôle (repérés « du rôle » pour voir ce qui change).
 */
const SECTIONS = MENU_SECTIONS.filter(s => s.label !== 'Mon entreprise');
const TOUS = SECTIONS.flatMap(s => s.items.map(m => m.id));

export default function ChoixModules({ value, onChange, permis = null, role = [] }) {
  const peut = id => !permis || permis.includes(id);
  const basculer = id => onChange(value.includes(id) ? value.filter(x => x !== id) : [...value, id]);
  const tout = oui => onChange(oui ? TOUS.filter(peut) : value.filter(id => !peut(id)));
  return (
    <div className="cm">
      <style>{CSS}</style>
      <div className="cm-tete">
        <small>{value.length} module{value.length > 1 ? 's' : ''} coché{value.length > 1 ? 's' : ''}</small>
        <span>
          <button type="button" onClick={() => tout(true)}>tout cocher</button>
          <button type="button" onClick={() => tout(false)}>tout décocher</button>
        </span>
      </div>
      {SECTIONS.map(s => (
        <div key={s.label} className="cm-section">
          <div className="cm-titre">{s.label}</div>
          <div className="cm-grille">
            {s.items.map(m => {
              const Icone = ICONES[m.id];
              const coche = value.includes(m.id);
              const change = role.length > 0 && coche !== role.includes(m.id);
              return (
                <label key={m.id} className={`cm-case${coche ? ' on' : ''}${change ? ' change' : ''}${peut(m.id) ? '' : ' off'}`}
                  title={peut(m.id) ? '' : "Vous n'avez pas ce module : vous ne pouvez pas le donner"}>
                  <input type="checkbox" checked={coche} disabled={!peut(m.id)} onChange={() => basculer(m.id)} aria-label={m.label} />
                  {Icone && <Icone size={14} />} <span>{m.label}</span>
                </label>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

export const memesModules = (a, b) => a.length === b.length && a.every(x => b.includes(x));

const CSS = `
.cm { border: 1px solid var(--nd-border); border-radius: 10px; padding: 10px 12px; max-height: 46vh; overflow: auto; margin-top: 6px; }
.cm-tete { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; color: var(--nd-text-dim); }
.cm-tete button { border: 1px solid var(--nd-border); background: transparent; color: var(--nd-text-dim); border-radius: 6px; font-size: 11px; padding: 2px 8px; margin-left: 6px; cursor: pointer; }
.cm-titre { font-size: 10.5px; text-transform: uppercase; letter-spacing: .06em; color: var(--nd-text-dim); font-weight: 600; margin: 8px 0 4px; }
.cm-grille { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 4px; }
.cm-case { display: flex; align-items: center; gap: 6px; font-size: 12.5px; padding: 5px 8px; border-radius: 7px; cursor: pointer; border: 1px solid transparent; }
.cm-case:hover { background: var(--nd-surface2); }
.cm-case.on { border-color: color-mix(in srgb, var(--nd-primary) 35%, transparent); }
.cm-case.change { background: color-mix(in srgb, var(--nd-amber) 14%, transparent); }
.cm-case.off { opacity: .45; cursor: not-allowed; }
.cm-case input { accent-color: var(--nd-primary); margin: 0; }
`;
