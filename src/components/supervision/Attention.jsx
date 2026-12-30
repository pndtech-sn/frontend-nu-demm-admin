import { useState } from 'react';

const STYLE = {
  ROUGE:  { bord: '#dc2626', fond: 'rgba(220,38,38,.08)' },
  ORANGE: { bord: '#f59e0b', fond: 'rgba(245,158,11,.10)' },
  INFO:   { bord: '#64748b', fond: 'rgba(100,116,139,.08)' },
};
const MAX = 4;

/** Bandeau « Ce qui demande votre attention » : chaque ligne mène au bon endroit en un clic */
export default function Attention({ elements, onAction }) {
  const [tout, setTout] = useState(false);
  if (!elements.length) {
    return (
      <div className="sv-att sv-att-ok" role="status">
        <b>✅ Rien à signaler</b>
        <span>Aucun SOS, aucun client qui attend trop longtemps, assez de chauffeurs libres partout.</span>
      </div>
    );
  }
  const vus = tout ? elements : elements.slice(0, MAX);
  return (
    <div className="sv-att" role="region" aria-label="Ce qui demande votre attention">
      <div className="sv-att-tete">
        <b>Ce qui demande votre attention</b>
        <span className="nd-cell-sub">{elements.length} point{elements.length > 1 ? 's' : ''}</span>
      </div>
      <div className="sv-att-liste">
        {vus.map((e, i) => (
          <button key={i} type="button" className="sv-att-ligne" onClick={() => onAction(e.action)}
            style={{ borderLeftColor: STYLE[e.niveau].bord, background: STYLE[e.niveau].fond }}>
            <span>{e.texte}</span>
            <span className="sv-att-voir">Voir →</span>
          </button>
        ))}
      </div>
      {elements.length > MAX && (
        <button type="button" className="sv-att-plus" onClick={() => setTout(v => !v)}>
          {tout ? 'Réduire' : `Voir les ${elements.length - MAX} autres`}
        </button>
      )}
    </div>
  );
}
