/**
 * État de chaque région en direct, calculé à partir de /api/admin/live :
 * ROUGE (SOS ou trajet à problème), ORANGE (des clients attendent sans assez de chauffeurs libres),
 * VERT (de l'activité, tout va bien), GRIS (personne en ligne, rien en cours).
 */
export const ETATS = {
  ROUGE:  { couleur: '#dc2626', fond: 'rgba(220,38,38,.12)',  texte: 'Urgent',       rang: 0 },
  ORANGE: { couleur: '#f59e0b', fond: 'rgba(245,158,11,.14)', texte: 'À surveiller', rang: 1 },
  VERT:   { couleur: '#16a34a', fond: 'rgba(22,163,74,.12)',  texte: 'Tout va bien', rang: 2 },
  GRIS:   { couleur: '#94a3b8', fond: 'rgba(148,163,184,.14)', texte: 'Calme',       rang: 3 },
};

/** Centre d'une région [lng, lat] : centre de gravité de son plus grand polygone (anneau extérieur), gardé en cache */
const centres = {};
export function centreRegion(c) {
  if (centres[c.code]) return centres[c.code];
  let meilleur = null, aireMax = -1;
  for (const poly of c.polygones || []) {
    const anneau = poly[0] || [];
    let a = 0, x = 0, y = 0;
    for (let i = 0, j = anneau.length - 1; i < anneau.length; j = i++) {
      const f = anneau[j][0] * anneau[i][1] - anneau[i][0] * anneau[j][1];
      a += f; x += (anneau[j][0] + anneau[i][0]) * f; y += (anneau[j][1] + anneau[i][1]) * f;
    }
    if (Math.abs(a) > aireMax && a !== 0) { aireMax = Math.abs(a); meilleur = [x / (3 * a), y / (3 * a)]; }
  }
  centres[c.code] = meilleur || [(c.cadre[0] + c.cadre[2]) / 2, (c.cadre[1] + c.cadre[3]) / 2];
  return centres[c.code];
}

/** Attente au-delà de laquelle un client est « en retard » (minutes) */
export const ATTENTE_LONGUE_MIN = 5;

export function etatsRegions(regions, items, sos, parRegion = {}) {
  const res = {};
  for (const r of regions) {
    const dedans = items.filter(it => it.region === r.code);
    const attente = dedans.filter(it => it.status === 'EN_ATTENTE');
    const pres = parRegion[r.code] || {};
    const x = {
      code: r.code,
      nom: r.nom,
      attente: attente.length,
      attenteLongue: attente.filter(it => (it.depuisMin ?? 0) >= ATTENTE_LONGUE_MIN).length,
      attenteMax: attente.reduce((m, it) => Math.max(m, it.depuisMin ?? 0), 0),
      enCours: dedans.length - attente.length,
      problemes: dedans.filter(it => it.alertes?.length).length,
      sos: sos.filter(a => a.region === r.code).length,
      enLigne: pres.enLigne ?? 0,
      libres: pres.libres ?? 0,
    };
    x.manque = x.attente > 0 && x.libres < x.attente;
    x.etat = x.sos || x.problemes ? 'ROUGE'
      : x.manque || x.attenteLongue ? 'ORANGE'
      : x.enCours || x.enLigne || x.attente ? 'VERT' : 'GRIS';
    x.activite = x.attente + x.enCours;
    res[r.code] = x;
  }
  return res;
}

/**
 * « Ce qui demande votre attention » : une phrase par action à faire, la plus urgente d'abord.
 * Chaque élément dit où cliquer : { niveau, texte, action: { type, zone?, filtre? } }
 */
export function aSurveiller(etats, sos, suspectes) {
  const l = [];
  const nom = code => etats[code]?.nom || 'hors région';
  for (const a of sos) {
    l.push({ niveau: 'ROUGE', texte: `🆘 SOS à ${nom(a.region)} depuis ${a.depuisMin ?? 0} min${a.auteur ? ` — ${a.auteur}` : ''}`, action: { type: 'SOS' } });
  }
  const liste = Object.values(etats);
  for (const r of liste.filter(r => r.problemes)) {
    l.push({ niveau: 'ROUGE', texte: `⚠ ${r.problemes} trajet${r.problemes > 1 ? 's' : ''} à problème à ${r.nom}`, action: { type: 'TRAJETS', zone: r.code, filtre: 'PROBLEMES' } });
  }
  for (const r of liste.filter(r => r.attenteLongue).sort((a, b) => b.attenteMax - a.attenteMax)) {
    l.push({ niveau: 'ORANGE', texte: `⏳ ${r.attenteLongue} client${r.attenteLongue > 1 ? 's attendent' : ' attend'} depuis plus de ${ATTENTE_LONGUE_MIN} min à ${r.nom} (jusqu'à ${r.attenteMax} min)`, action: { type: 'TRAJETS', zone: r.code, filtre: 'ATTENTE' } });
  }
  for (const r of liste.filter(r => r.manque).sort((a, b) => a.libres - b.libres || b.attente - a.attente)) {
    l.push({ niveau: 'ORANGE', texte: r.libres === 0
      ? `🚫 Aucun chauffeur libre à ${r.nom} : ${r.attente} demande${r.attente > 1 ? 's' : ''} en attente`
      : `🚗 Pas assez de chauffeurs libres à ${r.nom} : ${r.libres} pour ${r.attente} demandes`, action: { type: 'TRAJETS', zone: r.code, filtre: 'ATTENTE' } });
  }
  if (suspectes?.hautes) {
    l.push({ niveau: 'ORANGE', texte: `🚩 ${suspectes.hautes} course${suspectes.hautes > 1 ? 's suspectes' : ' suspecte'} à vérifier (chauffeur immobile, trajet impossible) : ne compte${suspectes.hautes > 1 ? 'nt' : ''} pas pour les défis`, action: { type: 'SUSPECTES' } });
  }
  const moyennes = (suspectes?.aVerifier ?? 0) - (suspectes?.hautes ?? 0);
  if (moyennes > 0) {
    l.push({ niveau: 'INFO', texte: `👀 ${moyennes} course${moyennes > 1 ? 's' : ''} à surveiller (même client souvent, GPS coupé)`, action: { type: 'SUSPECTES' } });
  }
  return l;
}
