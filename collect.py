"""Relève l'état des 4 points de charge Lidl Roubaix (113 rue Horace Vernet).

Source : base nationale IRVE dynamique (transport.data.gouv.fr), licence ouverte.
Sortie : data/intervalles.csv, une ligne = un point de charge resté dans un même
état de `debut` à `fin` (UTC). Les périodes non observées ne sont pas inventées.
"""
import csv, io, os, sys, time, urllib.request
from datetime import datetime, timezone, timedelta
from pathlib import Path

URL = os.environ.get("IRVE_URL", "https://www.data.gouv.fr/api/1/datasets/r/89185b1f-f958-4c5b-9282-399a66ecee97")
PDC = {"FRLDLE00005399", "FRLDLE00005400", "FRLDLE00007214", "FRLDLE00007215"}
SORTIE = Path(os.environ.get("SORTIE", Path(__file__).parent / "data" / "intervalles.csv"))
CHAMPS = ["pdc", "etat", "maj", "debut", "fin"]


def lire_date(s):
    d = datetime.fromisoformat(s.strip().replace("Z", "+00:00"))
    return (d if d.tzinfo else d.replace(tzinfo=timezone.utc)).astimezone(timezone.utc)


def iso(d):
    return d.strftime("%Y-%m-%dT%H:%M:%SZ")


def coder(ligne):
    if ligne["etat_pdc"].strip() == "hors_service":
        return "hs"
    return {"libre": "libre", "occupe": "occupe", "reserve": "occupe"}.get(ligne["occupation_pdc"].strip(), "inconnu")


def extraire(texte, maintenant):
    """Renvoie ({pdc: (etat, maj)}, date de fraîcheur du flux Lidl)."""
    etats, fraicheur = {}, None
    for l in csv.DictReader(io.StringIO(texte)):
        pdc = (l.get("id_pdc_itinerance") or "").strip()
        if not pdc.startswith("FRLDL"):
            continue
        try:
            maj = lire_date(l["horodatage"])
        except ValueError:
            continue
        if maj > maintenant + timedelta(minutes=5):
            continue  # horloge de borne déréglée
        fraicheur = max(fraicheur or maj, maj)
        if pdc in PDC and (pdc not in etats or maj > etats[pdc][1]):
            etats[pdc] = (coder(l), maj)
    return etats, fraicheur


def fusionner(lignes, etats, t):
    """Prolonge l'intervalle en cours, ou en ouvre un nouveau à l'heure du changement."""
    dernier = {l["pdc"]: l for l in lignes}
    for pdc, (etat, maj) in sorted(etats.items()):
        p = dernier.get(pdc)
        if p and lire_date(p["fin"]) >= t:
            continue
        if p and p["etat"] == etat and p["maj"] == iso(maj):
            p["fin"] = iso(t)
            continue
        debut = min(maj, t)
        if p:
            debut = max(debut, lire_date(p["fin"]))
        else:
            debut = max(debut, t - timedelta(days=1))
        lignes.append({"pdc": pdc, "etat": etat, "maj": iso(maj), "debut": iso(debut), "fin": iso(t)})
    return lignes


def telecharger():
    for essai in range(3):
        try:
            r = urllib.request.Request(URL, headers={"User-Agent": "borne-lidl-roubaix (usage personnel)"})
            with urllib.request.urlopen(r, timeout=90) as f:
                return f.read().decode("utf-8-sig")
        except OSError as e:
            print("Echec du téléchargement :", e, file=sys.stderr)
            time.sleep(10)
    sys.exit("Flux national injoignable")


def main():
    maintenant = datetime.now(timezone.utc)
    etats, t = extraire(telecharger(), maintenant)
    if not etats:
        sys.exit("Aucun des 4 points de charge n'est dans le flux : identifiants à revérifier")
    lignes = list(csv.DictReader(SORTIE.open())) if SORTIE.exists() else []
    lignes = fusionner(lignes, etats, t)
    SORTIE.parent.mkdir(exist_ok=True)
    with SORTIE.open("w", newline="") as f:
        w = csv.DictWriter(f, CHAMPS, lineterminator="\n")
        w.writeheader()
        w.writerows(lignes)
    print("Flux à jour au", iso(t), "| retard", maintenant - t, "|", {k: v[0] for k, v in etats.items()})


if __name__ == "__main__":
    main()
