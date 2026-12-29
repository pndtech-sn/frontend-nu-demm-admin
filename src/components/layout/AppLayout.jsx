import { Suspense, useEffect, useState } from 'react';
import { Outlet, Navigate, useLocation } from 'react-router-dom';
import Sidebar, { MENU_SECTIONS } from './Sidebar';
import Topbar from './Topbar';
import AlerteSession from './AlerteSession';
import { Spinner } from '../ui';
import { BandeauSos } from '../../pages/AlertesSos';
import { ThemeProvider, useAuth } from '../../context/AppContext';
import { Auth } from '../../services/api';
import { useModules } from './useModules';

/** Pages autorisées au gérant d'une entreprise de transport (le serveur refuse le reste de toute façon). */
const PAGES_ENTREPRISE = ['/mon-entreprise']; // + sous-pages /mon-entreprise/vehicules, /chauffeurs, /profil

/** Modules du menu (hors espace entreprise) : id → adresse */
const MODULES = MENU_SECTIONS.flatMap(s => s.items).filter(m => !m.to.startsWith('/mon-entreprise'));

/** Module de la page ouverte : « /tarifs » → tarifs, « / » → dashboard */
function moduleDe(chemin) {
  const seg = chemin.split('/')[1] || '';
  if (!seg) return 'dashboard';
  return MODULES.some(m => m.id === seg) ? seg : null;
}

/** Page d'un module que le super-admin a fermé à ce rôle */
function ModuleFerme() {
  const premier = MODULES.find(m => Auth.can(m.id));
  return (
    <div className="nd-card" style={{ maxWidth: 520, margin: '40px auto' }}>
      <div className="nd-card-body" style={{ textAlign: 'center', padding: 28 }}>
        <div style={{ fontSize: 34 }}>🔒</div>
        <h3 style={{ margin: '10px 0 6px' }}>Module non ouvert à votre rôle</h3>
        <p style={{ color: 'var(--nd-text-dim)', margin: 0 }}>
          Le super administrateur règle les modules de chaque rôle dans « Administrateurs ».
        </p>
        {premier && premier.id !== 'dashboard' && <a className="nd-btn nd-btn-primary" style={{ marginTop: 16 }} href={premier.to}>Aller à « {premier.label} »</a>}
      </div>
    </div>
  );
}

export default function AppLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const { user } = useAuth();
  const location = useLocation();
  useModules();

  // Modules du compte (réglés par le super-admin) : à l'ouverture puis toutes les 2 minutes
  useEffect(() => {
    if (user?.role === 'GESTIONNAIRE_FLOTTE') return undefined;
    Auth.chargerModules();
    const t = setInterval(() => Auth.chargerModules(), 120000);
    return () => clearInterval(t);
  }, [user?.role]);

  if (user?.role === 'GESTIONNAIRE_FLOTTE' && !PAGES_ENTREPRISE.some(p => location.pathname.startsWith(p))) {
    return <Navigate to="/mon-entreprise" replace />;
  }
  const module = user?.role === 'GESTIONNAIRE_FLOTTE' ? null : moduleDe(location.pathname);
  const ferme = module && !Auth.can(module);
  // Tableau de bord fermé : on ouvre le premier module permis
  if (ferme && module === 'dashboard') {
    const premier = MODULES.find(m => Auth.can(m.id));
    if (premier) return <Navigate to={premier.to} replace />;
  }

  return (
    <ThemeProvider>
      <div className="nd-layout">
        <Sidebar collapsed={collapsed} onToggle={() => setCollapsed(c => !c)} />
        <div className={`nd-main${collapsed ? ' collapsed' : ''}`}>
          <Topbar onMenuClick={() => setCollapsed(c => !c)} />
          <AlerteSession />
          <BandeauSos />
          <div className="nd-content">
            {/* Chaque page arrive floue puis devient nette, ses blocs l'un après l'autre (comme dans les apps) */}
            <div key={location.pathname} className="nd-apparition">
              <Suspense fallback={<Spinner center />}>{ferme ? <ModuleFerme /> : <Outlet />}</Suspense>
            </div>
          </div>
        </div>
      </div>
    </ThemeProvider>
  );
}
