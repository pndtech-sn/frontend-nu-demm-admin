import { useEffect, useState } from 'react';

/** Redessine le composant quand la liste des modules du compte change (évènement nd-modules) */
export function useModules() {
  const [, setN] = useState(0);
  useEffect(() => {
    const maj = () => setN(n => n + 1);
    window.addEventListener('nd-modules', maj);
    return () => window.removeEventListener('nd-modules', maj);
  }, []);
}
