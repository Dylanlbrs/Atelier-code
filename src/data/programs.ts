import type { SampleProgram } from '../types/studio';

export const SAMPLE_PROGRAMS: SampleProgram[] = [
  {
    id: 'py-bases-variables',
    order: 1,
    category: 'Python',
    difficulty: 'Débutant',
    title: 'Python 1 · Variables, calculs et f-strings',
    summary:
      'Découvrez vos premières variables Python, effectuez un calcul de budget et affichez un message formaté avec print() et f"...".',
    mode: 'python',
    defaultActiveFile: 'python',
    files: {
      html: '',
      css: '',
      js: '',
      python: `# Chapitre 1 : Variables et calculs en Python
prenom = "Camille"
budget = 50
prix_livre = 18
quantite = 2

total = prix_livre * quantite
reste = budget - total

print(f"Bonjour {prenom} !")
print(f"Total des achats : {total} €")
print(f"Il vous reste {reste} € sur votre budget.")`,
    },
  },
  {
    id: 'py-conditions-note',
    order: 2,
    category: 'Python',
    difficulty: 'Débutant',
    title: 'Python 2 · Conditions if / elif / else et input()',
    summary:
      'Apprenez à prendre des décisions en Python selon une note saisie par l’utilisateur grâce à input(), int() et if / elif / else.',
    mode: 'python',
    defaultActiveFile: 'python',
    defaultPythonInputs: ['15'],
    files: {
      html: '',
      css: '',
      js: '',
      python: `# Chapitre 2 : Conditions et saisie utilisateur
note_texte = input("Entrez une note sur 20 : ")
note = int(note_texte)

if note >= 16:
    mention = "Très bien"
elif note >= 14:
    mention = "Bien"
elif note >= 12:
    mention = "Assez bien"
elif note >= 10:
    mention = "Passable"
else:
    mention = "À retravailler"

print(f"Note obtenue : {note}/20")
print(f"Mention : {mention}")`,
    },
  },
  {
    id: 'py-boucles-listes',
    order: 3,
    category: 'Python',
    difficulty: 'Débutant',
    title: 'Python 3 · Boucles for et listes',
    summary:
      'Parcourez une liste de prix avec une boucle for, calculez un total cumulé et filtrez les articles au-dessus d’un seuil.',
    mode: 'python',
    defaultActiveFile: 'python',
    files: {
      html: '',
      css: '',
      js: '',
      python: `# Chapitre 3 : Listes et boucle for
prix_panier = [12, 25, 8, 30]
total = 0
articles_chers = []

for prix in prix_panier:
    total += prix
    if prix >= 20:
        articles_chers.append(prix)

moyenne = total / len(prix_panier)
print(f"Nombre d'articles : {len(prix_panier)}")
print(f"Total du panier : {total} €")
print(f"Prix moyen : {round(moyenne, 2)} €")
print(f"Articles >= 20 € : {articles_chers}")`,
    },
  },
  {
    id: 'py-fonctions-bulletin',
    order: 4,
    category: 'Python',
    difficulty: 'Intermédiaire',
    title: 'Python 4 · Fonctions def et dictionnaires',
    summary:
      'Structurez un programme Python propre avec def, return et un dictionnaire d’élèves — idéal à observer en mode Pas à pas.',
    mode: 'python',
    defaultActiveFile: 'python',
    files: {
      html: '',
      css: '',
      js: '',
      python: `# Chapitre 4 : Fonctions et dictionnaires
def calculer_moyenne(notes):
    total = sum(notes)
    return round(total / len(notes), 1)

def determiner_statut(moyenne):
    if moyenne >= 10:
        return "Admis"
    return "Rattrapage"

classe = {
    "Lina": [14, 16, 15],
    "Noah": [9, 11, 8],
    "Maya": [17, 18, 16],
}

for eleve, notes in classe.items():
    moy = calculer_moyenne(notes)
    statut = determiner_statut(moy)
    print(f"{eleve} : {moy}/20 -> {statut}")`,
    },
  },
  {
    id: 'py-poo-classes',
    order: 5,
    category: 'Python',
    difficulty: 'Intermédiaire',
    title: 'Python 5 · Classes et objets (POO)',
    summary:
      'Créez vos propres types d’objets avec class, __init__, self, des méthodes, l’héritage et super() pour structurer un logiciel.',
    mode: 'python',
    defaultActiveFile: 'python',
    files: {
      html: '',
      css: '',
      js: '',
      python: `# Chapitre 5 : Programmation orientée objet (classes et objets)
class CompteBancaire:
    def __init__(self, titulaire, solde=0):
        self.titulaire = titulaire
        self.solde = solde

    def deposer(self, montant):
        self.solde += montant

    def retirer(self, montant):
        if montant > self.solde:
            return False
        self.solde -= montant
        return True

    def __str__(self):
        return f"Compte({self.titulaire} : {self.solde} €)"

class CompteEpargne(CompteBancaire):
    def __init__(self, titulaire, solde, taux):
        super().__init__(titulaire, solde)
        self.taux = taux

    def appliquer_interets(self):
        self.solde = round(self.solde * (1 + self.taux), 2)

compte = CompteBancaire("Camille", 100)
compte.deposer(50)
compte.retirer(30)
print(compte)

epargne = CompteEpargne("Lina", 200, 0.05)
epargne.appliquer_interets()
print(epargne)
print(f"Est un CompteBancaire : {isinstance(epargne, CompteBancaire)}")`,
    },
  },
  {
    id: 'py-exceptions-try',
    order: 6,
    category: 'Python',
    difficulty: 'Intermédiaire',
    title: 'Python 6 · Gestion d’erreurs (try / except / raise)',
    summary:
      'Protégez vos programmes contre les données invalides avec try, except, else et raise ValueError sans jamais planter.',
    mode: 'python',
    defaultActiveFile: 'python',
    files: {
      html: '',
      css: '',
      js: '',
      python: `# Chapitre 6 : Rendre un programme robuste avec try / except / raise
def calculer_part_par_personne(total, nb_personnes):
    if nb_personnes <= 0:
        raise ValueError("Le nombre de personnes doit être supérieur à 0.")
    return round(total / nb_personnes, 2)

commandes = [
    ("Table A", "120", "4"),
    ("Table B", "95", "0"),
    ("Table C", "abc", "3"),
]

valides = 0
for nom, montant_txt, pers_txt in commandes:
    try:
        montant = float(montant_txt)
        nb = int(pers_txt)
        part = calculer_part_par_personne(montant, nb)
    except ValueError as err:
        print(f"[{nom}] Donnée invalide : {err}")
    else:
        valides += 1
        print(f"[{nom}] {part} € par personne")

print(f"Tables traitées avec succès : {valides}")`,
    },
  },
  {
    id: 'py-json-modules',
    order: 7,
    category: 'Python',
    difficulty: 'Intermédiaire',
    title: 'Python 7 · Données JSON & modules standards',
    summary:
      'Décodez du JSON avec json.loads(), calculez des statistiques avec math et statistics, et triez avec sorted(..., key=lambda).',
    mode: 'python',
    defaultActiveFile: 'python',
    files: {
      html: '',
      css: '',
      js: '',
      python: `# Chapitre 7 : Manipuler du JSON et la bibliothèque standard
import json
import math
import statistics

donnees_json = '[{"nom": "Atelier Nord", "mesures": [18.5, 20.0, 21.5]}, {"nom": "Atelier Sud", "mesures": [22.0, 24.0, 23.0]}]'
ateliers = json.loads(donnees_json)

rapport = []
for atelier in ateliers:
    moy = round(statistics.mean(atelier["mesures"]), 2)
    ecart = round(math.fabs(max(atelier["mesures"]) - min(atelier["mesures"])), 2)
    rapport.append({"nom": atelier["nom"], "moyenne": moy, "amplitude": ecart})

rapport_trie = sorted(rapport, key=lambda item: item["moyenne"], reverse=True)
for ligne in rapport_trie:
    print(f"{ligne['nom']} -> moyenne {ligne['moyenne']}°C (amplitude {ligne['amplitude']}°C)")

resume_json = json.dumps(rapport_trie)
print(f"Export JSON ({len(resume_json)} caractères) prêt.")`,
    },
  },
  {
    id: 'py-projet-multifichiers',
    order: 8,
    category: 'Python',
    difficulty: 'Intermédiaire',
    title: 'Python 8 · Projet multi-fichiers & tests (import + assert)',
    summary:
      'Organisez un vrai mini-logiciel sur 3 fichiers Python (main.py, models.py, tests.py) reliés par import et validés par assert.',
    mode: 'python',
    defaultActiveFile: 'python',
    files: {
      html: '',
      css: '',
      js: '',
      python: `# main.py : point d'entrée du projet multi-fichiers
from models import Produit, Panier
from tests import lancer_tests

panier = Panier()
panier.ajouter(Produit("Cahier", 6, 4))
panier.ajouter(Produit("Stylo", 3, 10))

total_ht = panier.calculer_total()
total_ttc = panier.calculer_ttc()

print(f"Articles dans le panier : {len(panier.produits)}")
print(f"Total HT : {total_ht} €")
print(f"Total TTC (20%) : {total_ttc} €")

lancer_tests()`,
      pythonModules: {
        'models.py': `# models.py : classes métier réutilisables
class Produit:
    def __init__(self, nom, prix_unitaire, quantite=1):
        self.nom = nom
        self.prix_unitaire = prix_unitaire
        self.quantite = quantite

    def sous_total(self):
        return self.prix_unitaire * self.quantite

    def __str__(self):
        return f"{self.nom} x{self.quantite} ({self.sous_total()} €)"

class Panier:
    def __init__(self):
        self.produits = []

    def ajouter(self, produit):
        self.produits.append(produit)

    def calculer_total(self):
        total = 0
        for p in self.produits:
            total += p.sous_total()
        return total

    def calculer_ttc(self, tva=0.20):
        return round(self.calculer_total() * (1 + tva), 2)`,
        'tests.py': `# tests.py : vérifications automatiques avec assert
from models import Produit, Panier

def lancer_tests():
    p1 = Produit("Livre", 15, 2)
    assert p1.sous_total() == 30, "Le sous-total d'un produit doit être prix * quantite"

    panier_test = Panier()
    panier_test.ajouter(p1)
    panier_test.ajouter(Produit("Marque-page", 5, 2))
    assert panier_test.calculer_total() == 40, "Le total HT doit valoir 40"
    assert panier_test.calculer_ttc() == 48.0, "Le total TTC à 20% doit valoir 48.0"

    print("Tous les tests unitaires ont réussi !")`,
      },
    },
  },
  {
    id: 'py-tkinter-bases',
    order: 9,
    category: 'Python',
    difficulty: 'Débutant',
    title: 'Python 9 · Interfaces graphiques (tkinter : boutons & saisie)',
    summary:
      'Créez votre première vraie fenêtre Python avec tkinter : étiquettes, zone de saisie Entry, liste visuelle et boutons reliés avec command=.',
    mode: 'python',
    defaultActiveFile: 'python',
    files: {
      html: '',
      css: '',
      js: '',
      python: `# Chapitre 9 : Créer une interface graphique Python avec tkinter
import tkinter as tk

fenetre = tk.Tk()
fenetre.title("Mes tâches · Atelier Python")
fenetre.geometry("460x380")
fenetre.configure(bg="#f8fafc")

taches = ["Découvrir tkinter", "Relier un bouton avec command="]

titre = tk.Label(
    fenetre,
    text="Gestionnaire de tâches",
    font=("Arial", 14, "bold"),
    bg="#f8fafc",
    fg="#0f172a"
)
titre.pack(pady=6)

compteur_lbl = tk.Label(
    fenetre,
    text="2 tâches en cours",
    font=("Arial", 10, "bold"),
    bg="#eff6ff",
    fg="#1d4ed8",
    padx=10,
    pady=4
)
compteur_lbl.pack(pady=2)

def actualiser_liste():
    liste_taches.delete(0, tk.END)
    for item in taches:
        liste_taches.insert(tk.END, item)
    n = len(taches)
    mot = "tâches" if n > 1 else "tâche"
    compteur_lbl.config(text=f"{n} {mot} en cours")

def ajouter_tache():
    texte = champ_tache.get().strip()
    if texte == "":
        print("Saisissez d'abord un texte dans le champ.")
        return
    taches.append(texte)
    champ_tache.delete(0, tk.END)
    actualiser_liste()
    print(f"Tâche ajoutée : {texte}")

def supprimer_derniere():
    if len(taches) == 0:
        print("La liste est déjà vide.")
        return
    retiree = taches.pop()
    actualiser_liste()
    print(f"Tâche retirée : {retiree}")

zone_saisie = tk.Frame(fenetre, bg="#f8fafc")
zone_saisie.pack(fill=tk.X, padx=8, pady=6)

champ_tache = tk.Entry(zone_saisie, width=26, font=("Arial", 11))
champ_tache.pack(side=tk.LEFT, fill=tk.X, expand=True, padx=4)

btn_ajouter = tk.Button(
    zone_saisie,
    text="Ajouter",
    command=ajouter_tache,
    bg="#2563eb",
    fg="white",
    padx=12,
    pady=5
)
btn_ajouter.pack(side=tk.LEFT, padx=4)

liste_taches = tk.Listbox(fenetre, height=5, font=("Arial", 11), bg="white", fg="#0f172a")
liste_taches.pack(fill=tk.BOTH, padx=8, pady=4)

barre_actions = tk.Frame(fenetre, bg="#f8fafc")
barre_actions.pack(pady=6)

btn_retirer = tk.Button(
    barre_actions,
    text="Retirer la dernière",
    command=supprimer_derniere,
    bg="#e2e8f0",
    fg="#0f172a",
    padx=10,
    pady=5
)
btn_retirer.pack(side=tk.LEFT, padx=4)

actualiser_liste()
print("Interface tkinter prête ! Ajoutez une tâche ci-dessus.")
fenetre.mainloop()`,
    },
  },
  {
    id: 'py-tkinter-dashboard',
    order: 10,
    category: 'Python',
    difficulty: 'Intermédiaire',
    title: 'Python 10 · Tableaux de bord, courbes & animations (Canvas)',
    summary:
      'Tracez une courbe en temps réel, des barres et un seuil d’alerte sur un Canvas tkinter animé avec after() et piloté par un curseur Scale.',
    mode: 'python',
    defaultActiveFile: 'python',
    files: {
      html: '',
      css: '',
      js: '',
      python: `# Chapitre 10 : Tableau de bord, courbe temps réel et animation (Canvas + after)
import tkinter as tk
import math

fenetre = tk.Tk()
fenetre.title("Superviseur thermique · Canvas & after()")
fenetre.geometry("460x420")
fenetre.configure(bg="#0f172a")

mesures = [21.5, 22.0, 22.8, 23.4, 24.1, 23.8, 24.5, 25.2]
seuil_alerte = 27.0
etape = 0
en_cours = True

lbl_valeur = tk.Label(
    fenetre,
    text="Température : 25.2 °C · NORMAL",
    font=("Arial", 13, "bold"),
    bg="#1e293b",
    fg="#38bdf8",
    padx=12,
    pady=6
)
lbl_valeur.pack(fill=tk.X, padx=8, pady=6)

canvas = tk.Canvas(fenetre, width=380, height=180, bg="#1e293b")
canvas.pack(fill=tk.X, padx=8, pady=4)

def vers_y(temp):
    # Convertit une température (15°C -> 35°C) en coordonnée verticale du Canvas
    ratio = (temp - 15.0) / 20.0
    if ratio < 0:
        ratio = 0
    if ratio > 1:
        ratio = 1
    return round(160 - ratio * 135, 1)

def dessiner_graphique():
    canvas.delete("all")

    # Grille de repères (15°C, 25°C, 35°C)
    for repere in [15, 25, 35]:
        y = vers_y(repere)
        canvas.create_line(34, y, 368, y, fill="#334155", width=1)
        canvas.create_text(18, y, text=f"{repere}°", fill="#94a3b8", font=("Arial", 9))

    # Ligne horizontale du seuil d'alerte
    y_seuil = vers_y(seuil_alerte)
    canvas.create_line(34, y_seuil, 368, y_seuil, fill="#f59e0b", width=2)
    canvas.create_text(42, y_seuil - 10, text=f"Seuil {seuil_alerte}°C", fill="#fbbf24", font=("Arial", 9, "bold"), anchor="w")

    # Barres et courbe des dernières mesures
    n = len(mesures)
    pas_x = 310 / max(1, n - 1)
    points = []
    for i in range(n):
        x = round(46 + i * pas_x, 1)
        y = vers_y(mesures[i])
        points.append((x, y))
        couleur_barre = "#ef4444" if mesures[i] >= seuil_alerte else "#0284c7"
        canvas.create_rectangle(x - 7, y, x + 7, 160, fill=couleur_barre, outline="")

    for i in range(len(points) - 1):
        x1, y1 = points[i]
        x2, y2 = points[i + 1]
        canvas.create_line(x1, y1, x2, y2, fill="#38bdf8", width=3)

    # Point lumineux sur la dernière mesure
    derniere = mesures[-1]
    dx, dy = points[-1]
    en_alerte = derniere >= seuil_alerte
    couleur_pt = "#f87171" if en_alerte else "#4ade80"
    canvas.create_oval(dx - 6, dy - 6, dx + 6, dy + 6, fill=couleur_pt, outline="#ffffff", width=2)
    canvas.create_text(dx, dy - 14, text=f"{derniere}°C", fill="#f8fafc", font=("Arial", 10, "bold"))

    statut = "ALERTE SEUIL" if en_alerte else "NORMAL"
    lbl_valeur.config(
        text=f"Température : {derniere} °C · {statut}",
        fg="#f87171" if en_alerte else "#38bdf8"
    )

def changer_seuil(valeur):
    global seuil_alerte
    seuil_alerte = float(valeur)
    dessiner_graphique()

def basculer_animation():
    global en_cours
    en_cours = not en_cours
    btn_toggle.config(text="Mettre en pause" if en_cours else "Reprendre")
    print("Animation reprise" if en_cours else "Animation en pause")

def simuler_pic():
    nouvelle = round(mesures[-1] + 4.0, 1)
    mesures.append(nouvelle)
    if len(mesures) > 10:
        mesures.pop(0)
    dessiner_graphique()
    print(f"Pic simulé -> {nouvelle}°C")

def animer():
    global etape
    if en_cours:
        etape += 1
        nouvelle = round(24.0 + 3.4 * math.sin(etape * 0.55), 1)
        mesures.append(nouvelle)
        if len(mesures) > 10:
            mesures.pop(0)
        dessiner_graphique()
    fenetre.after(800, animer)

curseur_seuil = tk.Scale(
    fenetre,
    from_=20,
    to=34,
    orient=tk.HORIZONTAL,
    label="Seuil d'alerte (°C)",
    command=changer_seuil
)
curseur_seuil.set(seuil_alerte)
curseur_seuil.pack(fill=tk.X, padx=8, pady=4)

barre = tk.Frame(fenetre, bg="#0f172a")
barre.pack(pady=6)

btn_toggle = tk.Button(
    barre,
    text="Mettre en pause",
    command=basculer_animation,
    bg="#2563eb",
    fg="white",
    padx=10,
    pady=5
)
btn_toggle.pack(side=tk.LEFT, padx=4)

btn_pic = tk.Button(
    barre,
    text="Simuler un pic +4°C",
    command=simuler_pic,
    bg="#f59e0b",
    fg="#0f172a",
    padx=10,
    pady=5
)
btn_pic.pack(side=tk.LEFT, padx=4)

dessiner_graphique()
fenetre.after(800, animer)
print("Superviseur démarré : ajustez le seuil ou simulez un pic !")
fenetre.mainloop()`,
    },
  },
  {
    id: 'mini-site-fenetre',
    order: 11,
    category: 'Web Interactif',
    difficulty: 'Débutant',
    title: 'Mini-site avec boutons et fenêtre',
    summary:
      'Un petit site interactif avec champ texte, compteur de clics et fenêtre surgissante que vous pouvez manipuler et inspecter.',
    mode: 'web',
    defaultActiveFile: 'html',
    files: {
      html: `<div class="page">
  <header class="entete">
    <h1>Mon tableau de bord</h1>
    <button id="btn-fenetre" class="btn-secondaire">Ouvrir la fenêtre</button>
  </header>

  <section class="carte">
    <label for="champ-nom">Votre prénom</label>
    <input id="champ-nom" type="text" value="Camille" />
    <p id="salutation">Bonjour Camille !</p>
  </section>

  <section class="carte">
    <p>Compteur d’actions : <strong id="valeur-compteur">0</strong></p>
    <button id="btn-plus" class="btn-primaire">Ajouter +1</button>
  </section>

  <div id="fenetre-aide" class="fenetre cachee">
    <div class="fenetre-contenu">
      <h2>Fenêtre d’information</h2>
      <p>Cette fenêtre s’ouvre et se ferme grâce à JavaScript.</p>
      <button id="btn-fermer" class="btn-primaire">Fermer</button>
    </div>
  </div>
</div>`,
      css: `.page {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.entete {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.entete h1 {
  margin: 0;
  font-size: 20px;
}
.carte {
  padding: 16px;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  background: #f8fafc;
}
label {
  display: block;
  font-size: 13px;
  font-weight: 600;
  margin-bottom: 6px;
}
input {
  width: 100%;
  padding: 8px 10px;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  margin-bottom: 8px;
}
.btn-primaire {
  padding: 9px 14px;
  border: none;
  border-radius: 8px;
  background: #2563eb;
  color: #ffffff;
  font-weight: 600;
  cursor: pointer;
}
.btn-secondaire {
  padding: 8px 12px;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  background: #ffffff;
  color: #0f172a;
  font-weight: 600;
  cursor: pointer;
}
.fenetre {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.45);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}
.fenetre.cachee {
  display: none;
}
.fenetre-contenu {
  background: #ffffff;
  padding: 20px;
  border-radius: 12px;
  max-width: 320px;
  width: 100%;
  border: 1px solid #e2e8f0;
}`,
      js: `let compteur = 0;
const champNom = document.getElementById("champ-nom");
const salutation = document.getElementById("salutation");
const btnPlus = document.getElementById("btn-plus");
const valeurCompteur = document.getElementById("valeur-compteur");
const btnFenetre = document.getElementById("btn-fenetre");
const fenetreAide = document.getElementById("fenetre-aide");
const btnFermer = document.getElementById("btn-fermer");

function mettreAJourSalutation() {
  const nom = champNom.value.trim() || "visiteur";
  salutation.textContent = "Bonjour " + nom + " !";
}

function incrementerCompteur() {
  compteur = compteur + 1;
  valeurCompteur.textContent = compteur;
  console.log("Compteur mis à jour :", compteur);
}

function ouvrirFenetre() {
  fenetreAide.classList.remove("cachee");
  console.log("Fenêtre ouverte");
}

function fermerFenetre() {
  fenetreAide.classList.add("cachee");
  console.log("Fenêtre fermée");
}

champNom.addEventListener("input", mettreAJourSalutation);
btnPlus.addEventListener("click", incrementerCompteur);
btnFenetre.addEventListener("click", ouvrirFenetre);
btnFermer.addEventListener("click", fermerFenetre);`,
      python: '',
    },
  },
  {
    id: 'liste-taches',
    order: 12,
    category: 'Web Interactif',
    difficulty: 'Débutant',
    title: 'Liste de tâches interactive',
    summary:
      'Ajoutez des éléments dynamiquement dans une liste grâce à un formulaire, une fonction et des manipulations DOM.',
    mode: 'web',
    defaultActiveFile: 'js',
    files: {
      html: `<div class="boite">
  <h1>Mes tâches du jour</h1>
  <form id="form-tache" class="ligne">
    <label for="nouvelle-tache">Nouvelle tâche</label>
    <div class="champ-groupe">
      <input id="nouvelle-tache" type="text" placeholder="Ex : Réviser les fonctions" />
      <button id="btn-ajouter" type="submit">Ajouter</button>
    </div>
  </form>
  <ul id="liste-taches">
    <li>Comprendre les événements</li>
  </ul>
</div>`,
      css: `.boite {
  padding: 18px;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  background: #f8fafc;
}
h1 { margin: 0 0 12px; font-size: 20px; }
label { display: block; font-size: 13px; font-weight: 600; margin-bottom: 6px; }
.champ-groupe { display: flex; gap: 8px; margin-bottom: 14px; }
input {
  flex: 1;
  padding: 8px 10px;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
}
button {
  padding: 8px 14px;
  border: none;
  border-radius: 6px;
  background: #2563eb;
  color: #ffffff;
  font-weight: 600;
  cursor: pointer;
}
ul { padding-left: 20px; margin: 0; line-height: 1.8; }`,
      js: `const formulaire = document.getElementById("form-tache");
const champTache = document.getElementById("nouvelle-tache");
const liste = document.getElementById("liste-taches");

function ajouterTache(event) {
  event.preventDefault();
  const texte = champTache.value.trim();
  if (!texte) return;
  const element = document.createElement("li");
  element.textContent = texte;
  liste.appendChild(element);
  champTache.value = "";
  console.log("Tâche ajoutée :", texte);
}

formulaire.addEventListener("submit", ajouterTache);`,
      python: '',
    },
  },
  {
    id: 'calculateur-remise',
    order: 13,
    category: 'Web Interactif',
    difficulty: 'Intermédiaire',
    title: 'Calculateur de prix en direct',
    summary:
      'Observez comment les événements input déclenchent une fonction de calcul et mettent à jour plusieurs zones de la page.',
    mode: 'web',
    defaultActiveFile: 'js',
    files: {
      html: `<div class="calculateur">
  <h1>Calculateur de remise</h1>
  <label for="prix-ht">Prix initial (€)</label>
  <input id="prix-ht" type="number" value="120" />

  <label for="remise">Remise (%)</label>
  <input id="remise" type="range" min="0" max="50" value="15" />

  <p class="resultat">
    Prix final : <strong id="prix-final">102.00 €</strong>
  </p>
</div>`,
      css: `.calculateur {
  padding: 20px;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  background: #f8fafc;
}
h1 { margin: 0 0 12px; font-size: 20px; }
label { display: block; font-size: 13px; font-weight: 600; margin-top: 10px; }
input { width: 100%; margin-top: 4px; padding: 6px; }
.resultat {
  margin-top: 16px;
  padding: 12px;
  background: #eff6ff;
  border-radius: 8px;
}`,
      js: `const champPrix = document.getElementById("prix-ht");
const champRemise = document.getElementById("remise");
const affichageFinal = document.getElementById("prix-final");

function calculerTotal() {
  const prix = Number(champPrix.value) || 0;
  const taux = Number(champRemise.value) || 0;
  const final = prix * (1 - taux / 100);
  affichageFinal.textContent = final.toFixed(2) + " €";
  console.log("Nouveau prix :", final.toFixed(2), "€");
}

champPrix.addEventListener("input", calculerTotal);
champRemise.addEventListener("input", calculerTotal);`,
      python: '',
    },
  },
  {
    id: 'algo-js-pur',
    order: 14,
    category: 'JavaScript',
    difficulty: 'Intermédiaire',
    title: 'Fonctions et boucles JavaScript',
    summary:
      'Explorez un script JavaScript pur avec tableaux, fonctions et boucles for en cliquant chaque élément ou en mode Pas à pas.',
    mode: 'script',
    defaultActiveFile: 'js',
    files: {
      html: '',
      css: '',
      js: `const notes = [14, 17, 11, 19, 15];

function calculerMoyenne(liste) {
  let total = 0;
  for (let i = 0; i < liste.length; i++) {
    total = total + liste[i];
  }
  return total / liste.length;
}

const resultat = calculerMoyenne(notes);
console.log("Moyenne obtenue :", resultat);`,
      python: '',
    },
  },
  {
    id: 'bac-a-sable',
    order: 15,
    category: 'Libre',
    difficulty: 'Libre',
    title: 'Bac à sable libre',
    summary:
      'Écrivez votre propre programme (Python, Web ou JavaScript) ou collez un code existant pour l’exécuter et l’analyser automatiquement.',
    mode: 'python',
    defaultActiveFile: 'python',
    files: {
      html: `<div class="boite">
  <h1>Espace libre</h1>
  <p id="info">Modifiez ce code ou cliquez « Coller un programme ».</p>
  <button id="btn-test">Tester</button>
</div>`,
      css: `.boite {
  padding: 20px;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  background: #f8fafc;
}
button {
  margin-top: 10px;
  padding: 8px 14px;
  border: none;
  border-radius: 6px;
  background: #2563eb;
  color: #ffffff;
  cursor: pointer;
}`,
      js: `const btnTest = document.getElementById("btn-test");
const info = document.getElementById("info");

function reagirAuClic() {
  info.textContent = "Interaction détectée !";
  console.log("Bouton test cliqué");
}

btnTest.addEventListener("click", reagirAuClic);`,
      python: `# Bac à sable Python : écrivez librement votre code ici !
langage = "Python"
for numero in range(1, 4):
    print(f"Étape {numero} : J'apprends {langage} !")`,
    },
  },
];
