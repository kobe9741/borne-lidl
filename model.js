// Estimation de P(au moins une borne libre | jour, heure). Unité statistique : la journée.
const TYPES = { ac: ["FRLDLE00005399", "FRLDLE00005400"], dc: ["FRLDLE00007214", "FRLDLE00007215"] };
const PAS = 5, LARGEUR = 45, DEMI_VIE = 60, POIDS_AUTRE_JOUR = 0.2, FORCE_PRIOR = 1, MIN_JOURS = 3;

const fmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
const cacheH = new Map();
function local(ms) { // -> {jour: numéro de jour, min: minute locale}
  const h = Math.floor(ms / 36e5);
  let dec = cacheH.get(h);
  if (dec === undefined) {
    const p = Object.fromEntries(fmt.formatToParts(h * 36e5).map(x => [x.type, +x.value]));
    dec = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - h * 36e5;
    cacheH.set(h, dec);
  }
  const l = ms + dec, jour = Math.floor(l / 864e5);
  return { jour, min: Math.floor((l - jour * 864e5) / 6e4) };
}
const jourSemaine = j => (j + 3) % 7; // 0 = lundi

function lireCSV(t) {
  return t.trim().split(/\r?\n/).slice(1).filter(Boolean).map(l => {
    const [pdc, etat, maj, debut, fin] = l.split(",");
    return { pdc, etat, maj: Date.parse(maj), debut: Date.parse(debut), fin: Date.parse(fin) };
  });
}

// Map jour -> Float32Array par pas de 5 min : 1 = au moins une libre, 0 = aucune, NaN = non observé
function grille(lignes, type, maintenant = Date.now()) {
  const pas = PAS * 6e4, vus = new Map(), n = TYPES[type].length;
  for (const l of lignes) {
    if (!TYPES[type].includes(l.pdc) || l.etat === "inconnu" || l.fin < maintenant - 365 * 864e5) continue;
    for (let t = Math.ceil(l.debut / pas); t * pas < l.fin; t++) {
      const v = vus.get(t) || { connus: 0, libres: 0 };
      v.connus++; if (l.etat === "libre") v.libres++;
      vus.set(t, v);
    }
  }
  const g = new Map();
  for (const [t, v] of vus) {
    if (!v.libres && v.connus < n) continue; // une borne inconnue : on ne conclut pas
    const { jour, min } = local(t * pas);
    if (!g.has(jour)) g.set(jour, new Float32Array(1440 / PAS).fill(NaN));
    g.get(jour)[Math.floor(min / PAS)] = v.libres ? 1 : 0;
  }
  return g;
}

function estimer(g, js, min, maintenant = Date.now()) {
  const auj = local(maintenant).jour;
  let sw = 0, swy = 0, sw2 = 0, memes = 0, py = 0, pn = 0;
  for (const [jour, v] of g) {
    let k = 0, ky = 0;
    for (let i = Math.max(0, Math.ceil((min - LARGEUR) / PAS)); i <= Math.min(v.length - 1, (min + LARGEUR) / PAS); i++) {
      if (Number.isNaN(v[i])) continue;
      const w = 1 - Math.abs(i * PAS - min) / LARGEUR;
      k += w; ky += w * v[i];
    }
    if (k < 1) continue;
    const y = ky / k, d = jourSemaine(jour);
    if ((d < 5) === (js < 5)) { py += y; pn++; }
    const base = d === js ? 1 : (d < 5 && js < 5 ? POIDS_AUTRE_JOUR : 0);
    if (!base) continue;
    const w = base * Math.pow(0.5, Math.max(0, auj - jour) / DEMI_VIE);
    if (d === js) memes++;
    sw += w; swy += w * y; sw2 += w * w;
  }
  if (memes < MIN_JOURS) return { p: null, jours: memes };
  const prior = (py + 1) / (pn + 2), p = (swy + FORCE_PRIOR * prior) / (sw + FORCE_PRIOR);
  const n = sw * sw / sw2 + FORCE_PRIOR, z = 1.96; // Wilson sur l'effectif efficace en jours
  const c = (p + z * z / (2 * n)) / (1 + z * z / n), h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / (1 + z * z / n);
  return { p, bas: Math.max(0, c - h), haut: Math.min(1, c + h), jours: memes };
}
if (typeof module !== "undefined") module.exports = { TYPES, lireCSV, grille, estimer, local, jourSemaine };
