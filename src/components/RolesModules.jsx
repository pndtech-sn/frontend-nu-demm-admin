import { useEffect, useMemo, useState } from 'react';
import { apiModules, Auth, ROLE_MAP } from '../services/api';
import { MENU_SECTIONS, ICONES } from './layout/Sidebar';
import { useToast } from '../context/AppContext';

/**
 * Tableau « modules × rôles » de la page Administrateurs (super-admin seulement) :
 *  - une colonne = un rôle : cocher / décocher ajoute ou retire des modules à ce rôle ;
 *  - une ligne = un module : décocher des rôles limite qui peut l'ouvrir.
 * Le super-admin garde toujours tout. Le serveur cache les modules fermés et refuse d'y modifier quoi que ce soit.
 */
const SECTIONS = MENU_SECTIONS.filter(s => s.label !== 'Mon entreprise');
const egal = (a, b) => a.length === b.length && a.every(x => b.includes(x));

export default function RolesModules() {
  const toast = useToast();
  const [donnees, setDonnees] = useState(null);   // { modules, roles, defauts } du serveur
  const [roles, setRoles] = useState({});         // réglage en cours d'édition
  const [ouvert, setOuvert] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState('');

  const charger = async () => {
    setErreur('');
    try { const d = await apiModules.tableau(); setDonnees(d); setRoles(d.roles); }
    catch (e) { setErreur(e.message); }
  };
  useEffect(() => { if (ouvert && !donnees) charger(); }, [ouvert]); // eslint-disable-line react-hooks/exhaustive-deps

  const listeRoles = useMemo(() => Object.keys(donnees?.roles || {}), [donnees]);
  const modifie = donnees && listeRoles.some(r => !egal(roles[r] || [], donnees.roles[r] || []));
  const ecart = r => donnees && !egal(roles[r] || [], donnees.defauts[r] || []);

  const basculer = (role, module) => setRoles(rs => {
    const l = rs[role] || [];
    return { ...rs, [role]: l.includes(module) ? l.filter(x => x !== module) : [...l, module] };
  });
  const colonne = (role, tout) => setRoles(rs => ({ ...rs, [role]: tout ? [...donnees.modules] : [] }));
  const ligne = (module, tout) => setRoles(rs => Object.fromEntries(listeRoles.map(r => {
    const l = rs[r] || [];
    return [r, tout ? (l.includes(module) ? l : [...l, module]) : l.filter(x => x !== module)];
  })));

  const enregistrer = async () => {
    const vides = listeRoles.filter(r => !(roles[r] || []).length);
    if (vides.length && !window.confirm(`${vides.map(r => ROLE_MAP[r]?.label || r).join(', ')} n'aura plus aucun module : ses comptes ne verront plus rien. Continuer ?`)) return;
    setEnvoi(true);
    try {
      const d = await apiModules.modifier(roles);
      setDonnees(d); setRoles(d.roles);
      toast('Modules des rôles enregistrés', 'success');
      Auth.chargerModules();
    } catch (e) { toast(e.message, 'error'); }
    finally { setEnvoi(false); }
  };

  const parDefaut = async () => {
    if (!window.confirm('Remettre les modules par défaut pour tous les rôles ?')) return;
    setEnvoi(true);
    try { const d = await apiModules.reinitialiser(); setDonnees(d); setRoles(d.roles); toast('Modules par défaut remis', 'success'); }
    catch (e) { toast(e.message, 'error'); }
    finally { setEnvoi(false); }
  };

  return (
    <div className="nd-card" style={{ marginTop: 18 }}>
      <style>{CSS}</style>
      <div className="nd-card-header" style={{ cursor: 'pointer' }} onClick={() => setOuvert(o => !o)}>
        <div>
          <h3 style={{ margin: 0 }}>🔐 Rôles et modules</h3>
          <small className="nd-cell-sub">Ajoutez ou retirez des modules à un rôle, ou limitez les rôles qui ouvrent un module.</small>
        </div>
        <button className="nd-btn nd-btn-outline" type="button">{ouvert ? 'Fermer' : 'Ouvrir'}</button>
      </div>
      {ouvert && (
        <div className="nd-card-body">
          {erreur && <div className="nd-alert nd-alert-danger">⚠ {erreur} <button className="nd-btn nd-btn-outline" onClick={charger}>Réessayer</button></div>}
          {!donnees && !erreur && <div className="nd-cell-sub">Chargement…</div>}
          {donnees && <>
            <p className="rm-aide">
              Une <b>colonne</b> = un rôle : cochez les modules qu'il voit. Une <b>ligne</b> = un module : décochez les rôles qui ne doivent pas l'ouvrir.
              Le <b>Super Admin</b> garde toujours tout. Un module fermé disparaît du menu, et le serveur refuse d'y modifier quoi que ce soit.
            </p>
            <div className="nd-table-wrap rm-wrap">
              <table className="nd-table rm-table">
                <thead>
                  <tr>
                    <th className="rm-mod">Module</th>
                    <th title="Toujours tout">{ROLE_MAP.SUPER_ADMIN.label}</th>
                    {listeRoles.map(r => (
                      <th key={r} className={ecart(r) ? 'rm-ecart' : ''} title={ecart(r) ? 'Différent des réglages par défaut' : ''}>
                        <div>{ROLE_MAP[r]?.label || r}</div>
                        <div className="rm-nb">{(roles[r] || []).length}/{donnees.modules.length}</div>
                        <div className="rm-actions">
                          <button type="button" onClick={() => colonne(r, true)} aria-label={`Tout ouvrir à ${r}`}>tout</button>
                          <button type="button" onClick={() => colonne(r, false)} aria-label={`Tout fermer à ${r}`}>rien</button>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {SECTIONS.map(s => {
                    const items = s.items.filter(m => donnees.modules.includes(m.id));
                    if (!items.length) return null;
                    return [
                      <tr key={s.label} className="rm-section"><td colSpan={listeRoles.length + 2}><span>{s.label}</span></td></tr>,
                      ...items.map(m => {
                        const Icone = ICONES[m.id];
                        return (
                          <tr key={m.id}>
                            <td className="rm-mod">
                              <span className="rm-nom">{Icone && <Icone size={15} />} {m.label}</span>
                              <span className="rm-actions">
                                <button type="button" onClick={() => ligne(m.id, true)} aria-label={`Ouvrir ${m.label} à tous`}>tous</button>
                                <button type="button" onClick={() => ligne(m.id, false)} aria-label={`Fermer ${m.label} à tous`}>aucun</button>
                              </span>
                            </td>
                            <td className="rm-case"><input type="checkbox" checked disabled aria-label={`${m.label} : SUPER_ADMIN`} /></td>
                            {listeRoles.map(r => {
                              const coche = (roles[r] || []).includes(m.id);
                              const defaut = (donnees.defauts[r] || []).includes(m.id);
                              return (
                                <td key={r} className={`rm-case${coche !== defaut ? ' rm-change' : ''}`}>
                                  <input type="checkbox" checked={coche} onChange={() => basculer(r, m.id)}
                                    aria-label={`${m.label} : ${r}`} />
                                </td>
                              );
                            })}
                          </tr>
                        );
                      }),
                    ];
                  })}
                </tbody>
              </table>
            </div>
            <div className="rm-pied">
              <small className="nd-cell-sub"><span className="rm-pastille" /> case différente des réglages par défaut</small>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button className="nd-btn nd-btn-outline" onClick={parDefaut} disabled={envoi}>Remettre par défaut</button>
                <button className="nd-btn nd-btn-outline" onClick={() => setRoles(donnees.roles)} disabled={!modifie || envoi}>Annuler les changements</button>
                <button className="nd-btn nd-btn-primary" onClick={enregistrer} disabled={!modifie || envoi}>{envoi ? 'Enregistrement…' : 'Enregistrer'}</button>
              </div>
            </div>
          </>}
        </div>
      )}
    </div>
  );
}

const CSS = `
.rm-aide { font-size: 13px; color: var(--nd-text-dim); margin: 0 0 12px; line-height: 1.5; }
.rm-wrap { max-height: 70vh; overflow: auto; }
.rm-table th { text-align: center; font-size: 11.5px; white-space: nowrap; position: sticky; top: 0; z-index: 3; background: var(--nd-surface); }
.rm-table th.rm-mod, .rm-table td.rm-mod { text-align: left; position: sticky; left: 0; background: var(--nd-surface); z-index: 2; min-width: 210px; }
.rm-table th.rm-mod { z-index: 4; }
.rm-table th.rm-ecart div:first-child { color: var(--nd-amber); }
.rm-nb { font-weight: 400; color: var(--nd-text-dim); font-size: 10.5px; }
.rm-actions { display: inline-flex; gap: 4px; margin-top: 3px; }
td.rm-mod { padding-right: 96px; white-space: nowrap; }
td.rm-mod .rm-actions { position: absolute; right: 10px; top: 50%; transform: translateY(-50%); margin: 0; opacity: 0; transition: opacity .15s; }
tr:hover td.rm-mod .rm-actions, td.rm-mod .rm-actions:focus-within { opacity: 1; }
.rm-actions button { border: 1px solid var(--nd-border); background: transparent; color: var(--nd-text-dim); border-radius: 6px; font-size: 10.5px; padding: 1px 6px; cursor: pointer; }
.rm-actions button:hover { color: var(--nd-text); border-color: var(--nd-text-dim); }
.rm-nom { display: inline-flex; align-items: center; gap: 6px; }
.rm-case { text-align: center; }
.rm-case input { width: 16px; height: 16px; cursor: pointer; accent-color: var(--nd-primary); }
.rm-case input:disabled { cursor: default; opacity: .55; }
.rm-change { background: color-mix(in srgb, var(--nd-amber) 16%, transparent); }
.rm-section td span { position: sticky; left: 16px; }
.rm-section td { font-size: 11px; text-transform: uppercase; letter-spacing: .06em; color: var(--nd-text-dim); background: var(--nd-surface2); font-weight: 600; }
.rm-pied { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; margin-top: 14px; }
.rm-pastille { display: inline-block; width: 10px; height: 10px; border-radius: 3px; background: color-mix(in srgb, var(--nd-amber) 35%, transparent); vertical-align: -1px; margin-right: 4px; }
`;
