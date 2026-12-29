import { useId } from 'react';

/**
 * Accessoire posé sur le logo des apps pendant une fête (comme le bonnet du fantôme de Snapchat).
 * Mêmes formes et mêmes coordonnées (boîte 100 × 100) que dans les apps : lib/widgets/deco/logo_fete.dart.
 */

const INCLINAISON = { NOEL: -0.32, NOUVEL_AN: -0.26, INDEPENDANCE: -0.12 };
const deg = r => (r * 180) / Math.PI;

/** Ce que porte le logo pour chaque fête (affiché dans l'admin) */
export const ACCESSOIRES = {
  NOEL: 'Bonnet de Noël', NOUVEL_AN: 'Chapeau de fête', TABASKI: 'Croissant et étoile', KORITE: 'Croissant et étoile',
  TAMKHARIT: 'Croissant argenté', RAMADAN: 'Lanterne', MAGAL: 'Étincelles dorées', GAMOU: 'Étincelles vertes',
  INDEPENDANCE: 'Drapeau du Sénégal', CAN: 'Ballon et écharpe', PAQUES: 'Œuf décoré', SAINT_VALENTIN: 'Cœurs',
  FETE_DES_MERES: 'Fleur', OCTOBRE_ROSE: 'Ruban rose', NOVEMBRE_BLEU: 'Ruban bleu',
};

function etoile(cx, cy, r, branches = 5) {
  const pts = [];
  for (let i = 0; i < branches * 2; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / branches;
    const d = i % 2 === 0 ? r : r * 0.45;
    pts.push(`${(cx + Math.cos(a) * d).toFixed(2)},${(cy + Math.sin(a) * d).toFixed(2)}`);
  }
  return pts.join(' ');
}

function polygone(cx, cy, r, cotes, depart) {
  const pts = [];
  for (let i = 0; i < cotes; i++) {
    const a = depart + (i * 2 * Math.PI) / cotes;
    pts.push(`${(cx + Math.cos(a) * r).toFixed(2)},${(cy + Math.sin(a) * r).toFixed(2)}`);
  }
  return pts.join(' ');
}

const scintille = (x, y, r) => {
  const k = r * 0.18;
  return `M${x} ${y - r} Q${x + k} ${y - k} ${x + r} ${y} Q${x + k} ${y + k} ${x} ${y + r} Q${x - k} ${y + k} ${x - r} ${y} Q${x - k} ${y - k} ${x} ${y - r}Z`;
};

function coeur(ox, oy, l) {
  const s = l / 80;
  const q = (x, y) => `${(ox + (x - 50) * s).toFixed(2)} ${(oy + (y - 55) * s).toFixed(2)}`;
  return `M${q(50, 88)} C${q(10, 62)} ${q(10, 24)} ${q(32, 24)} C${q(44, 24)} ${q(50, 34)} ${q(50, 40)} C${q(50, 34)} ${q(56, 24)} ${q(68, 24)} C${q(90, 24)} ${q(90, 62)} ${q(50, 88)}Z`;
}

const trait = (couleur, l) => ({ fill: 'none', stroke: couleur, strokeWidth: l, strokeLinecap: 'round', strokeLinejoin: 'round' });

function Formes({ fete, id }) {
  switch (fete) {
    case 'NOEL':
      return <>
        <path d="M14 80 C16 44 40 16 70 18 C84 19 92 30 90 44 C82 36 72 36 68 46 C66 58 74 70 80 80Z" fill="#D42A2A" />
        <path d="M52 30 C58 44 62 62 66 80 L80 80 C74 70 66 58 68 46Z" fill="#9F1D1D" />
        <rect x="6" y="74" width="82" height="20" rx="10" fill="#fff" />
        <rect x="6" y="86" width="82" height="8" rx="8" fill="#E5E7EB" />
        <circle cx="90" cy="46" r="10" fill="#fff" /><circle cx="92" cy="49" r="5" fill="#E5E7EB" />
      </>;
    case 'NOUVEL_AN':
      return <>
        <defs>
          <linearGradient id={`${id}g`} x1="0" x2="1"><stop offset="0" stopColor="#7C3AED" /><stop offset="1" stopColor="#4C1D95" /></linearGradient>
          <clipPath id={`${id}c`}><path d="M22 90 L50 10 L78 90Z" /></clipPath>
        </defs>
        <path d="M22 90 L50 10 L78 90Z" fill={`url(#${id}g)`} />
        <g clipPath={`url(#${id}c)`} fill="#F6C344">
          {[[44, 40], [56, 56], [40, 70], [62, 78], [51, 28]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="4" />)}
          <rect x="10" y="82" width="80" height="8" />
        </g>
        <circle cx="50" cy="10" r="8" fill="#F6C344" /><circle cx="48" cy="8" r="3" fill="#FFF1C2" />
        {[[16, 40, '#F472B6'], [86, 30, '#38BDF8'], [88, 62, '#F6C344'], [12, 66, '#34D399']].map(([x, y, c]) =>
          <rect key={c} x={x - 3.5} y={y - 2} width="7" height="4" rx="1.5" fill={c} />)}
      </>;
    case 'TABASKI': case 'KORITE': case 'TAMKHARIT': {
      const c = fete === 'TAMKHARIT' ? '#94A3B8' : '#F6C344';
      return <>
        <defs><mask id={`${id}m`}><rect width="100" height="100" fill="#fff" /><circle cx="62" cy="46" r="30" fill="#000" /></mask></defs>
        <circle cx="46" cy="56" r="34" fill={c} mask={`url(#${id}m)`} />
        <polygon points={etoile(76, 26, 12)} fill={c} />
      </>;
    }
    case 'RAMADAN':
      return <>
        <line x1="50" y1="0" x2="50" y2="16" {...trait('#B7791F', 3)} />
        <circle cx="50" cy="62" r="30" fill="#FDE68A" opacity=".2" />
        <polygon points="34,32 66,32 72,60 62,88 38,88 28,60" fill="#CA8A04" />
        <polygon points="40,38 60,38 64,60 57,80 43,80 36,60" fill="#FDE68A" />
        <line x1="50" y1="38" x2="50" y2="80" {...trait('#CA8A04', 2.5)} />
        <line x1="36" y1="60" x2="64" y2="60" {...trait('#CA8A04', 2.5)} />
        <polygon points="34,32 50,14 66,32" fill="#B7791F" />
        <rect x="40" y="88" width="20" height="6" fill="#B7791F" />
      </>;
    case 'MAGAL': case 'GAMOU': {
      const [a, b] = fete === 'MAGAL' ? ['#F6C344', '#FFE8A3'] : ['#22C55E', '#F6C344'];
      return <>
        <circle cx="48" cy="56" r="30" fill={b} opacity=".25" />
        <path d={scintille(48, 56, 30)} fill={a} /><path d={scintille(82, 24, 13)} fill={b} /><path d={scintille(18, 26, 9)} fill={a} />
      </>;
    }
    case 'INDEPENDANCE':
      return <>
        <defs><clipPath id={`${id}c`}><path d="M24 12 C44 6 62 20 90 12 L90 56 C62 64 44 50 24 56Z" /></clipPath></defs>
        <line x1="22" y1="96" x2="22" y2="8" {...trait('#78350F', 4)} />
        <circle cx="22" cy="7" r="4" fill="#F6C344" />
        <g clipPath={`url(#${id}c)`}>
          <rect x="20" y="0" width="26" height="70" fill="#00853F" />
          <rect x="46" y="0" width="22" height="70" fill="#FDEF42" />
          <rect x="68" y="0" width="26" height="70" fill="#E31B23" />
        </g>
        <polygon points={etoile(57, 34, 8)} fill="#00853F" />
      </>;
    case 'CAN': {
      const taches = [0, 1, 2, 3, 4].map(i => -Math.PI / 2 + (i * 2 * Math.PI) / 5);
      return <>
        <defs><clipPath id={`${id}c`}><circle cx="50" cy="58" r="32" /></clipPath></defs>
        <circle cx="50" cy="58" r="32" fill="#fff" />
        <g clipPath={`url(#${id}c)`} fill="#111827">
          <polygon points={polygone(50, 58, 11, 5, -Math.PI / 2)} />
          {taches.map(a => <polygon key={a} points={polygone(50 + Math.cos(a) * 30, 58 + Math.sin(a) * 30, 10, 5, a + Math.PI)} />)}
          {taches.map(a => <line key={`l${a}`} x1={50 + Math.cos(a) * 11} y1={58 + Math.sin(a) * 11} x2={50 + Math.cos(a) * 21} y2={58 + Math.sin(a) * 21} {...trait('#111827', 2)} />)}
        </g>
        <circle cx="50" cy="58" r="32" {...trait('#111827', 2)} />
        {['#00853F', '#FDEF42', '#E31B23'].map((c, i) => <line key={c} x1={14 + i * 8} y1="96" x2={22 + i * 8} y2="84" {...trait(c, 6)} />)}
      </>;
    }
    case 'PAQUES': {
      let z = 'M10 58';
      for (let x = 10; x <= 90; x += 10) z += ` L${x + 5} 50 L${x + 10} 58`;
      const oeuf = 'M50 14 C72 14 82 52 80 66 C78 84 64 94 50 94 C36 94 22 84 20 66 C18 52 28 14 50 14Z';
      return <>
        <defs><clipPath id={`${id}c`}><path d={oeuf} /></clipPath></defs>
        <path d={oeuf} fill="#C4B5FD" />
        <g clipPath={`url(#${id}c)`}>
          <path d={z} {...trait('#F59E0B', 5)} />
          {[[40, 34], [60, 32], [36, 76], [52, 80], [66, 74]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="4" fill="#F472B6" />)}
        </g>
      </>;
    }
    case 'SAINT_VALENTIN':
      return <>
        <path d={coeur(42, 60, 74)} fill="#E11D48" />
        <circle cx="26" cy="44" r="6" fill="#fff" opacity=".4" />
        <path d={coeur(84, 22, 28)} fill="#FB7185" />
      </>;
    case 'FETE_DES_MERES':
      return <>
        <path d="M50 96 Q46 76 50 58" {...trait('#16A34A', 5)} />
        <path d="M48 82 Q30 82 26 70 Q42 68 48 82Z" fill="#22C55E" />
        {[0, 1, 2, 3, 4, 5].map(i => <circle key={i} cx={50 + Math.cos((i * Math.PI) / 3) * 17} cy={40 + Math.sin((i * Math.PI) / 3) * 17} r="13"
          fill={i % 2 === 0 ? '#F472B6' : '#EC4899'} />)}
        <circle cx="50" cy="40" r="11" fill="#FACC15" />
      </>;
    case 'OCTOBRE_ROSE': case 'NOVEMBRE_BLEU': {
      const [clair, fonce] = fete === 'OCTOBRE_ROSE' ? ['#EC4899', '#BE185D'] : ['#3B82F6', '#1E3A8A'];
      const boucle = 'M60 38 C66 18 50 6 42 18 C34 30 46 50 54 62 C60 72 66 84 70 94';
      const jambe = 'M32 94 C42 70 56 54 60 38';
      return <>
        <path d={boucle} {...trait(fonce, 14)} /><path d={boucle} {...trait(clair, 10)} />
        <path d={jambe} {...trait(fonce, 14)} /><path d={jambe} {...trait(clair, 10)} />
        <path d={scintille(84, 24, 9)} fill="#FDE68A" /><path d={scintille(18, 40, 6)} fill="#FDE68A" />
      </>;
    }
    default:
      return null;
  }
}

/** Accessoire seul, en SVG, penché comme dans les apps */
export function Accessoire({ fete, taille = 60, anime = true }) {
  const id = useId().replace(/:/g, '');
  if (!ACCESSOIRES[fete]) return null;
  return (
    <svg viewBox="0 0 100 100" width={taille} height={taille} aria-label={ACCESSOIRES[fete]}
      className={anime ? 'al-balance' : undefined}
      style={{ overflow: 'visible', transformOrigin: '50% 100%', '--al-penche': `${deg(INCLINAISON[fete] ?? -0.08)}deg`, filter: 'drop-shadow(0 1px 1px rgba(0,0,0,.2))' }}>
      <Formes fete={fete} id={id} />
    </svg>
  );
}

/** Logo des apps avec l'accessoire de la fête, posé sur le « Ñ » (mêmes proportions que dans les apps) */
export default function LogoDecore({ fete, taille = 120, anime = true }) {
  const s = taille * 0.3;
  return (
    <div style={{ position: 'relative', width: taille, height: taille, flex: 'none' }}>
      <style>{CSS}</style>
      <img src="/logo.png" alt="Ñu Demm" width={taille} height={taille} style={{ display: 'block' }} />
      {ACCESSOIRES[fete] && (
        <div style={{ position: 'absolute', left: taille * 0.22 - s / 2, top: taille * 0.17 - s, width: s, height: s }}>
          <Accessoire fete={fete} taille={s} anime={anime} />
        </div>
      )}
    </div>
  );
}

const CSS = `
.al-balance{transform:rotate(var(--al-penche));animation:al-balance 2.6s ease-in-out infinite alternate}
@keyframes al-balance{from{transform:rotate(calc(var(--al-penche) - 3.4deg))}to{transform:rotate(calc(var(--al-penche) + 3.4deg))}}
@media (prefers-reduced-motion: reduce){.al-balance{animation:none}}
`;
