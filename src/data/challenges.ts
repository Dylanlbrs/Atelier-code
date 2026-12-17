import type { LearningChallenge } from '../types/studio';

export const LEARNING_CHALLENGES: LearningChallenge[] = [
  // Python 1 : Variables & f-strings
  {
    id: 'py1-budget-remise',
    programId: 'py-bases-variables',
    language: 'python',
    title: 'Acheter 3 livres avec un budget de 80 €',
    objective:
      'Modifiez la variable `budget` à `80` et `quantite` à `3`, puis vérifiez que le programme affiche bien un reste de `26 €`.',
    hints: [
      'Passez en mode « Éditer » dans la zone Code à gauche pour modifier les nombres.',
      'Remplacez `budget = 50` par `budget = 80` et `quantite = 2` par `quantite = 3`.',
    ],
    solutionFile: 'python',
    solutionSnippet: `# Chapitre 1 : Variables et calculs en Python
prenom = "Camille"
budget = 80
prix_livre = 18
quantite = 3

total = prix_livre * quantite
reste = budget - total

print(f"Bonjour {prenom} !")
print(f"Total des achats : {total} €")
print(f"Il vous reste {reste} € sur votre budget.")`,
  },
  {
    id: 'py1-tva',
    programId: 'py-bases-variables',
    language: 'python',
    title: 'Ajouter une variable `economie`',
    objective:
      'Créez une variable `remise = 5`, soustrayez-la de `total` (ou créez `total_final = total - remise`) et affichez le montant avec `print(...)`.',
    hints: [
      'Ajoutez une ligne `remise = 5` après le calcul de `total`.',
      'Calculez `total_final = total - remise` puis ajoutez `print(f"Après remise : {total_final} €")`.',
    ],
    solutionFile: 'python',
    solutionSnippet: `# Chapitre 1 : Variables et calculs en Python
prenom = "Camille"
budget = 50
prix_livre = 18
quantite = 2

total = prix_livre * quantite
remise = 5
total_final = total - remise
reste = budget - total_final

print(f"Bonjour {prenom} !")
print(f"Total après remise : {total_final} €")
print(f"Il vous reste {reste} € sur votre budget.")`,
  },

  // Python 2 : Conditions
  {
    id: 'py2-felicitations',
    programId: 'py-conditions-note',
    language: 'python',
    title: 'Ajouter une mention « Félicitations » dès 18/20',
    objective:
      'Ajoutez une condition `if note >= 18:` en premier pour attribuer `mention = "Félicitations"`, tout en gardant « Très bien » à partir de 16.',
    hints: [
      'Attention à l’ordre des conditions : en Python, `if note >= 18:` doit être testé AVANT `elif note >= 16:`.',
      'Transformez l’ancien `if note >= 16:` en `elif note >= 16:` juste en dessous.',
    ],
    solutionFile: 'python',
    solutionSnippet: `# Chapitre 2 : Conditions et saisie utilisateur
note_texte = input("Entrez une note sur 20 : ")
note = int(note_texte)

if note >= 18:
    mention = "Félicitations"
elif note >= 16:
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

  // Python 3 : Boucles et listes
  {
    id: 'py3-ajouter-article',
    programId: 'py-boucles-listes',
    language: 'python',
    title: 'Ajouter un 5e article de 45 € dans le panier',
    objective:
      'Ajoutez le prix `45` dans la liste `prix_panier` pour obtenir 5 articles et un total de `120 €`.',
    hints: [
      'Repérez la ligne `prix_panier = [12, 25, 8, 30]` au début du script.',
      'Ajoutez `, 45` avant le crochet fermant `]` pour obtenir `[12, 25, 8, 30, 45]`.',
    ],
    solutionFile: 'python',
    solutionSnippet: `# Chapitre 3 : Listes et boucle for
prix_panier = [12, 25, 8, 30, 45]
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
  {
    id: 'py3-seuil-cher',
    programId: 'py-boucles-listes',
    language: 'python',
    title: 'Afficher aussi le prix le plus élevé',
    objective:
      'Créez une variable `prix_max = max(prix_panier)` et affichez-la avec `print(...)`.',
    hints: [
      'Python dispose de la fonction intégrée `max(...)` qui trouve la plus grande valeur d’une liste.',
      'Ajoutez `prix_max = max(prix_panier)` puis `print(f"Article le plus cher : {prix_max} €")`.',
    ],
    solutionFile: 'python',
    solutionSnippet: `# Chapitre 3 : Listes et boucle for
prix_panier = [12, 25, 8, 30]
total = 0
articles_chers = []

for prix in prix_panier:
    total += prix
    if prix >= 20:
        articles_chers.append(prix)

moyenne = total / len(prix_panier)
prix_max = max(prix_panier)
print(f"Nombre d'articles : {len(prix_panier)}")
print(f"Total du panier : {total} €")
print(f"Prix moyen : {round(moyenne, 2)} €")
print(f"Articles >= 20 € : {articles_chers}")
print(f"Article le plus cher : {prix_max} €")`,
  },

  // Python 4 : Fonctions & dictionnaires
  {
    id: 'py4-ajouter-eleve',
    programId: 'py-fonctions-bulletin',
    language: 'python',
    title: 'Ajouter un 4e élève dans le dictionnaire `classe`',
    objective:
      'Ajoutez un nouvel élève `"Léo": [12, 13, 14]` dans le dictionnaire `classe` afin que son bulletin s’affiche automatiquement.',
    hints: [
      'Un dictionnaire associe des clés et des valeurs séparées par des virgules entre `{` et `}`.',
      'Ajoutez `"Léo": [12, 13, 14],` juste après la ligne de `"Maya"`.',
    ],
    solutionFile: 'python',
    solutionSnippet: `# Chapitre 4 : Fonctions et dictionnaires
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
    "Léo": [12, 13, 14],
}

for eleve, notes in classe.items():
    moy = calculer_moyenne(notes)
    statut = determiner_statut(moy)
    print(f"{eleve} : {moy}/20 -> {statut}")`,
  },
  {
    id: 'py4-mention-excellence',
    programId: 'py-fonctions-bulletin',
    language: 'python',
    title: 'Retourner « Excellent » dès 16 de moyenne',
    objective:
      'Dans `determiner_statut(moyenne)`, ajoutez une condition `if moyenne >= 16:` qui renvoie `"Excellent"` avant le test `>= 10`.',
    hints: [
      'Modifiez uniquement le corps de la fonction `determiner_statut(moyenne)`.',
      'Écrivez `if moyenne >= 16:` suivi de `return "Excellent"`, puis `if moyenne >= 10:`.',
    ],
    solutionFile: 'python',
    solutionSnippet: `# Chapitre 4 : Fonctions et dictionnaires
def calculer_moyenne(notes):
    total = sum(notes)
    return round(total / len(notes), 1)

def determiner_statut(moyenne):
    if moyenne >= 16:
        return "Excellent"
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

  // Python 5 : Classes et objets (POO)
  {
    id: 'py5-compte-pro',
    programId: 'py-poo-classes',
    language: 'python',
    difficulty: 'Intermédiaire',
    title: 'Instancier un nouveau compte « Atelier » à 650 €',
    objective:
      'Créez un nouvel objet `compte_pro = CompteBancaire("Atelier", 500)`, appelez `compte_pro.deposer(250)` puis `compte_pro.retirer(100)`, et affichez-le avec `print(compte_pro)`.',
    hints: [
      'Ajoutez ces lignes à la fin du fichier `main.py`, après les exemples existants.',
      'Appelez `compte_pro = CompteBancaire("Atelier", 500)` puis `.deposer(250)`, `.retirer(100)` et `print(compte_pro)`.',
    ],
    solutionFile: 'python',
    solutionSnippet: `# Chapitre 5 : Programmation orientée objet (classes et objets)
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
print(f"Est un CompteBancaire : {isinstance(epargne, CompteBancaire)}")

compte_pro = CompteBancaire("Atelier", 500)
compte_pro.deposer(250)
compte_pro.retirer(100)
print(compte_pro)`,
    assertions: [
      {
        type: 'code-matches',
        label: 'Instancie CompteBancaire("Atelier", ...)',
        pattern: 'CompteBancaire\\s*\\(\\s*["\']Atelier["\']',
        file: 'python',
      },
      {
        type: 'output-contains',
        label: 'Affiche « Compte(Atelier : 650 €) »',
        expected: 'Compte(Atelier : 650 €)',
      },
    ],
  },
  {
    id: 'py5-methode-est-vide',
    programId: 'py-poo-classes',
    language: 'python',
    difficulty: 'Intermédiaire',
    title: 'Ajouter une méthode est_vide(self) à CompteBancaire',
    objective:
      'Ajoutez une méthode `def est_vide(self):` dans `CompteBancaire` qui renvoie `self.solde == 0`, puis créez `compte_zero = CompteBancaire("Zero", 0)` et affichez `f"Vide : {compte_zero.est_vide()}"`.',
    hints: [
      'À l’intérieur de `class CompteBancaire:`, ajoutez `def est_vide(self):` suivi de `return self.solde == 0`.',
      'En bas du script, créez `compte_zero = CompteBancaire("Zero", 0)` puis `print(f"Vide : {compte_zero.est_vide()}")`.',
    ],
    solutionFile: 'python',
    solutionSnippet: `# Chapitre 5 : Programmation orientée objet (classes et objets)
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

    def est_vide(self):
        return self.solde == 0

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
print(f"Est un CompteBancaire : {isinstance(epargne, CompteBancaire)}")

compte_zero = CompteBancaire("Zero", 0)
print(f"Vide : {compte_zero.est_vide()}")`,
    assertions: [
      {
        type: 'code-matches',
        label: 'Définit la méthode def est_vide(self):',
        pattern: 'def\\s+est_vide\\s*\\(\\s*self\\s*\\)',
        file: 'python',
      },
      {
        type: 'output-contains',
        label: 'Affiche « Vide : True » dans la console',
        expected: 'Vide : True',
      },
    ],
  },

  // Python 6 : Gestion d'erreurs (try / except / raise)
  {
    id: 'py6-table-valide',
    programId: 'py-exceptions-try',
    language: 'python',
    difficulty: 'Intermédiaire',
    title: 'Ajouter une 4e commande valide (« Table D »)',
    objective:
      'Ajoutez `("Table D", "150", "5")` dans la liste `commandes` afin que le programme affiche `[Table D] 30.0 € par personne` et que `valides` vaille `2`.',
    hints: [
      'Repérez la liste `commandes = [...]` aux lignes 7–11.',
      'Ajoutez `("Table D", "150", "5"),` juste après la ligne de `"Table C"`.',
    ],
    solutionFile: 'python',
    solutionSnippet: `# Chapitre 6 : Rendre un programme robuste avec try / except / raise
def calculer_part_par_personne(total, nb_personnes):
    if nb_personnes <= 0:
        raise ValueError("Le nombre de personnes doit être supérieur à 0.")
    return round(total / nb_personnes, 2)

commandes = [
    ("Table A", "120", "4"),
    ("Table B", "95", "0"),
    ("Table C", "abc", "3"),
    ("Table D", "150", "5"),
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
    assertions: [
      {
        type: 'output-contains',
        label: 'Affiche « [Table D] 30.0 € par personne »',
        expected: '[Table D] 30',
      },
      {
        type: 'variable-equals',
        label: 'Variable valides égale à 2',
        variableName: 'valides',
        expected: '2',
      },
    ],
  },
  {
    id: 'py6-rejeter-montant-negatif',
    programId: 'py-exceptions-try',
    language: 'python',
    difficulty: 'Intermédiaire',
    title: 'Lever une ValueError si le montant total est négatif',
    objective:
      'Dans `calculer_part_par_personne`, ajoutez `if total < 0: raise ValueError("Montant négatif interdit")` et testez-le en ajoutant `("Table D", "-40", "2")` à `commandes`.',
    hints: [
      'Ajoutez un test `if total < 0:` au début de `calculer_part_par_personne` avec `raise ValueError("Montant négatif interdit")`.',
      'Ajoutez `("Table D", "-40", "2"),` dans `commandes` : le bloc `except ValueError` l’interceptera proprement.',
    ],
    solutionFile: 'python',
    solutionSnippet: `# Chapitre 6 : Rendre un programme robuste avec try / except / raise
def calculer_part_par_personne(total, nb_personnes):
    if total < 0:
        raise ValueError("Montant négatif interdit")
    if nb_personnes <= 0:
        raise ValueError("Le nombre de personnes doit être supérieur à 0.")
    return round(total / nb_personnes, 2)

commandes = [
    ("Table A", "120", "4"),
    ("Table B", "95", "0"),
    ("Table C", "abc", "3"),
    ("Table D", "-40", "2"),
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
    assertions: [
      {
        type: 'output-contains',
        label: 'Intercepte [Table D] avec le message d’erreur',
        expected: '[Table D] Donnée invalide',
      },
      {
        type: 'variable-equals',
        label: 'Variable valides reste égale à 1 (Table D rejetée)',
        variableName: 'valides',
        expected: '1',
      },
    ],
  },

  // Python 7 : JSON & modules standards
  {
    id: 'py7-ajouter-atelier-est',
    programId: 'py-json-modules',
    language: 'python',
    difficulty: 'Intermédiaire',
    title: 'Ajouter « Atelier Est » dans la chaîne JSON',
    objective:
      'Ajoutez `{"nom": "Atelier Est", "mesures": [25.0, 26.0, 27.0]}` dans le tableau JSON `donnees_json` afin qu’il passe en tête du rapport trié avec `moyenne 26`°C.',
    hints: [
      'Attention à la syntaxe JSON : toutes les clés et chaînes utilisent des guillemets doubles `"..."`.',
      'Insérez `, {"nom": "Atelier Est", "mesures": [25.0, 26.0, 27.0]}` juste avant le `]` de `donnees_json`.',
    ],
    solutionFile: 'python',
    solutionSnippet: `# Chapitre 7 : Manipuler du JSON et la bibliothèque standard
import json
import math
import statistics

donnees_json = '[{"nom": "Atelier Nord", "mesures": [18.5, 20.0, 21.5]}, {"nom": "Atelier Sud", "mesures": [22.0, 24.0, 23.0]}, {"nom": "Atelier Est", "mesures": [25.0, 26.0, 27.0]}]'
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
    assertions: [
      {
        type: 'output-contains',
        label: 'Affiche « Atelier Est -> moyenne 26 »',
        expected: 'Atelier Est -> moyenne 26',
      },
      {
        type: 'code-matches',
        label: 'Atelier Est est ajouté dans donnees_json',
        pattern: '"Atelier Est"',
        file: 'python',
      },
    ],
  },
  {
    id: 'py7-calculer-mediane',
    programId: 'py-json-modules',
    language: 'python',
    difficulty: 'Intermédiaire',
    title: 'Calculer et afficher la médiane avec statistics.median()',
    objective:
      'Calculez `med = statistics.median(atelier["mesures"])`, ajoutez `"mediane": med` dans chaque dictionnaire de `rapport`, et affichez `médiane {ligne[\'mediane\']}°C` dans la boucle `print(...)`.',
    hints: [
      'Dans la première boucle `for atelier in ateliers:`, ajoutez `med = statistics.median(atelier["mesures"])`.',
      'Ajoutez `"mediane": med` dans `rapport.append({...})` puis affichez `médiane {ligne[\'mediane\']}°C`.',
    ],
    solutionFile: 'python',
    solutionSnippet: `# Chapitre 7 : Manipuler du JSON et la bibliothèque standard
import json
import math
import statistics

donnees_json = '[{"nom": "Atelier Nord", "mesures": [18.5, 20.0, 21.5]}, {"nom": "Atelier Sud", "mesures": [22.0, 24.0, 23.0]}]'
ateliers = json.loads(donnees_json)

rapport = []
for atelier in ateliers:
    moy = round(statistics.mean(atelier["mesures"]), 2)
    med = statistics.median(atelier["mesures"])
    ecart = round(math.fabs(max(atelier["mesures"]) - min(atelier["mesures"])), 2)
    rapport.append({"nom": atelier["nom"], "moyenne": moy, "mediane": med, "amplitude": ecart})

rapport_trie = sorted(rapport, key=lambda item: item["moyenne"], reverse=True)
for ligne in rapport_trie:
    print(f"{ligne['nom']} -> moyenne {ligne['moyenne']}°C, médiane {ligne['mediane']}°C (amplitude {ligne['amplitude']}°C)")

resume_json = json.dumps(rapport_trie)
print(f"Export JSON ({len(resume_json)} caractères) prêt.")`,
    assertions: [
      {
        type: 'code-matches',
        label: 'Utilise statistics.median(...)',
        pattern: 'statistics\\.median\\s*\\(',
        file: 'python',
      },
      {
        type: 'output-contains',
        label: 'Affiche la médiane de l’Atelier Sud (23)',
        expected: 'médiane 23',
      },
    ],
  },

  // Python 8 : Projet multi-fichiers & tests
  {
    id: 'py8-ajouter-produit',
    programId: 'py-projet-multifichiers',
    language: 'python',
    difficulty: 'Intermédiaire',
    title: 'Ajouter une « Lampe » à 26 € dans main.py',
    objective:
      'Dans `main.py`, ajoutez `panier.ajouter(Produit("Lampe", 26, 1))` afin que `total_ht` passe à `80` € et `total_ttc` à `96.0` €, tout en gardant tous les tests unitaires au vert.',
    hints: [
      'Ouvrez l’onglet `main.py` et passez en mode « Éditer ».',
      'Ajoutez `panier.ajouter(Produit("Lampe", 26, 1))` juste après la ligne du Stylo.',
    ],
    solutionFile: 'python',
    solutionModuleFile: 'main.py',
    solutionSnippet: `# main.py : point d'entrée du projet multi-fichiers
from models import Produit, Panier
from tests import lancer_tests

panier = Panier()
panier.ajouter(Produit("Cahier", 6, 4))
panier.ajouter(Produit("Stylo", 3, 10))
panier.ajouter(Produit("Lampe", 26, 1))

total_ht = panier.calculer_total()
total_ttc = panier.calculer_ttc()

print(f"Articles dans le panier : {len(panier.produits)}")
print(f"Total HT : {total_ht} €")
print(f"Total TTC (20%) : {total_ttc} €")

lancer_tests()`,
    assertions: [
      {
        type: 'variable-equals',
        label: 'Variable total_ht égale à 80',
        variableName: 'total_ht',
        expected: '80',
      },
      {
        type: 'output-contains',
        label: 'Affiche « Total TTC (20%) : 96 »',
        expected: 'Total TTC (20%) : 96',
      },
      {
        type: 'output-contains',
        label: 'Les tests unitaires de tests.py réussissent toujours',
        expected: 'Tous les tests unitaires ont réussi !',
      },
    ],
  },
  {
    id: 'py8-validation-prix-models',
    programId: 'py-projet-multifichiers',
    language: 'python',
    difficulty: 'Intermédiaire',
    title: 'Interdire un prix négatif dans models.py',
    objective:
      'Ouvrez l’onglet `models.py` et ajoutez dans `Produit.__init__` une vérification `if prix_unitaire < 0: raise ValueError("Prix négatif")` pour sécuriser votre modèle métier.',
    hints: [
      'Cliquez sur l’onglet `models.py` en haut de la zone Code, puis passez en mode « Éditer ».',
      'Au début de `def __init__(self, nom, prix_unitaire, quantite=1):`, ajoutez `if prix_unitaire < 0:` suivi de `raise ValueError("Prix négatif")`.',
    ],
    solutionFile: 'python',
    solutionModuleFile: 'models.py',
    solutionSnippet: `# models.py : classes métier réutilisables
class Produit:
    def __init__(self, nom, prix_unitaire, quantite=1):
        if prix_unitaire < 0:
            raise ValueError("Prix négatif")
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
    assertions: [
      {
        type: 'code-matches',
        label: 'models.py vérifie prix_unitaire < 0 et lève ValueError',
        pattern: 'if\\s+prix_unitaire\\s*<\\s*0[\\s\\S]*raise\\s+ValueError',
        file: 'python',
        moduleFile: 'models.py',
      },
      {
        type: 'output-contains',
        label: 'Le projet et les tests unitaires restent au vert',
        expected: 'Tous les tests unitaires ont réussi !',
      },
    ],
  },

  // Python 9 : Interfaces graphiques tkinter
  {
    id: 'py9-tache-initiale',
    programId: 'py-tkinter-bases',
    language: 'python',
    difficulty: 'Débutant',
    title: 'Personnaliser le titre et ajouter une 3e tâche au démarrage',
    objective:
      'Changez le titre de la fenêtre (`fenetre.title(...)`) en `"Mon Atelier Tâches"` et ajoutez `"Tester les boutons"` dans la liste `taches` au démarrage.',
    hints: [
      'Modifiez la ligne `fenetre.title("Mes tâches · Atelier Python")` pour mettre `"Mon Atelier Tâches"`.',
      'Dans `taches = [...]`, ajoutez `, "Tester les boutons"` à la fin de la liste.',
    ],
    solutionFile: 'python',
    solutionSnippet: `# Chapitre 9 : Créer une interface graphique Python avec tkinter
import tkinter as tk

fenetre = tk.Tk()
fenetre.title("Mon Atelier Tâches")
fenetre.geometry("460x380")
fenetre.configure(bg="#f8fafc")

taches = ["Découvrir tkinter", "Relier un bouton avec command=", "Tester les boutons"]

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
    text="3 tâches en cours",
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
    assertions: [
      {
        type: 'code-matches',
        label: 'Titre de fenêtre défini sur « Mon Atelier Tâches »',
        pattern: 'fenetre\\.title\\s*\\(\\s*["\']Mon Atelier Tâches["\']\\s*\\)',
        file: 'python',
      },
      {
        type: 'code-matches',
        label: 'La liste taches contient « Tester les boutons »',
        pattern: '["\']Tester les boutons["\']',
        file: 'python',
      },
      {
        type: 'output-contains',
        label: 'L’interface démarre sans erreur',
        expected: 'Interface tkinter prête',
      },
    ],
  },
  {
    id: 'py9-bouton-tout-effacer',
    programId: 'py-tkinter-bases',
    language: 'python',
    difficulty: 'Débutant',
    title: 'Ajouter un bouton « Tout effacer » relié par command=',
    objective:
      'Ajoutez une fonction `def tout_effacer():` qui vide `taches` (`taches.clear()`), appelle `actualiser_liste()` et `print("Liste vidée")`, puis ajoutez un bouton `btn_vider = tk.Button(barre_actions, text="Tout effacer", command=tout_effacer, bg="#fee2e2", fg="#991b1b")` affiché avec `btn_vider.pack(side=tk.LEFT, padx=4)`.',
    hints: [
      'Déclarez `def tout_effacer():` juste après `supprimer_derniere()` avec `taches.clear()`, `actualiser_liste()` et `print("Liste vidée")`.',
      'Sous `btn_retirer.pack(...)`, créez `btn_vider = tk.Button(barre_actions, text="Tout effacer", command=tout_effacer, ...)` puis `btn_vider.pack(side=tk.LEFT, padx=4)`.',
    ],
    solutionFile: 'python',
    solutionSnippet: `# Chapitre 9 : Créer une interface graphique Python avec tkinter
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

def tout_effacer():
    taches.clear()
    actualiser_liste()
    print("Liste vidée")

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

btn_vider = tk.Button(
    barre_actions,
    text="Tout effacer",
    command=tout_effacer,
    bg="#fee2e2",
    fg="#991b1b",
    padx=10,
    pady=5
)
btn_vider.pack(side=tk.LEFT, padx=4)

actualiser_liste()
print("Interface tkinter prête ! Ajoutez une tâche ci-dessus.")
fenetre.mainloop()`,
    assertions: [
      {
        type: 'code-matches',
        label: 'Définit la fonction def tout_effacer():',
        pattern: 'def\\s+tout_effacer\\s*\\(\\s*\\)\\s*:',
        file: 'python',
      },
      {
        type: 'code-matches',
        label: 'Relie un tk.Button à command=tout_effacer',
        pattern: 'command\\s*=\\s*tout_effacer',
        file: 'python',
      },
      {
        type: 'code-matches',
        label: 'Affiche le bouton avec .pack(...)',
        pattern: 'btn_vider\\.pack\\s*\\(',
        file: 'python',
      },
      {
        type: 'output-contains',
        label: 'L’interface démarre sans erreur',
        expected: 'Interface tkinter prête',
      },
    ],
  },

  // Python 10 : Tableau de bord, Canvas & animations
  {
    id: 'py10-seuil-initial',
    programId: 'py-tkinter-dashboard',
    language: 'python',
    difficulty: 'Intermédiaire',
    title: 'Abaisser le seuil d’alerte initial à 24.5°C',
    objective:
      'Modifiez `seuil_alerte = 24.5` au démarrage pour déclencher immédiatement l’alerte visuelle sur la mesure `25.2°C`, et ajoutez `print(f"Seuil initial : {seuil_alerte}°C")`.',
    hints: [
      'À la ligne 11, remplacez `seuil_alerte = 27.0` par `seuil_alerte = 24.5`.',
      'Avant `fenetre.mainloop()`, ajoutez `print(f"Seuil initial : {seuil_alerte}°C")`.',
    ],
    solutionFile: 'python',
    solutionSnippet: `# Chapitre 10 : Tableau de bord, courbe temps réel et animation (Canvas + after)
import tkinter as tk
import math

fenetre = tk.Tk()
fenetre.title("Superviseur thermique · Canvas & after()")
fenetre.geometry("460x420")
fenetre.configure(bg="#0f172a")

mesures = [21.5, 22.0, 22.8, 23.4, 24.1, 23.8, 24.5, 25.2]
seuil_alerte = 24.5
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
    ratio = (temp - 15.0) / 20.0
    if ratio < 0:
        ratio = 0
    if ratio > 1:
        ratio = 1
    return round(160 - ratio * 135, 1)

def dessiner_graphique():
    canvas.delete("all")
    for repere in [15, 25, 35]:
        y = vers_y(repere)
        canvas.create_line(34, y, 368, y, fill="#334155", width=1)
        canvas.create_text(18, y, text=f"{repere}°", fill="#94a3b8", font=("Arial", 9))

    y_seuil = vers_y(seuil_alerte)
    canvas.create_line(34, y_seuil, 368, y_seuil, fill="#f59e0b", width=2)
    canvas.create_text(364, y_seuil - 9, text=f"Seuil {seuil_alerte}°C", fill="#fbbf24", font=("Arial", 9, "bold"), anchor="e")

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
print(f"Seuil initial : {seuil_alerte}°C")
print("Superviseur démarré : ajustez le seuil ou simulez un pic !")
fenetre.mainloop()`,
    assertions: [
      {
        type: 'variable-equals',
        label: 'Variable seuil_alerte égale à 24.5',
        variableName: 'seuil_alerte',
        expected: '24.5',
      },
      {
        type: 'output-contains',
        label: 'Affiche « Seuil initial : 24.5°C »',
        expected: 'Seuil initial : 24.5°C',
      },
    ],
  },
  {
    id: 'py10-bouton-refroidir',
    programId: 'py-tkinter-dashboard',
    language: 'python',
    difficulty: 'Intermédiaire',
    title: 'Ajouter un bouton « Refroidir -3°C »',
    objective:
      'Créez une fonction `def refroidir():` qui ajoute `round(mesures[-1] - 3.0, 1)` dans `mesures` et redessine le Canvas avec `dessiner_graphique()`, puis ajoutez `btn_froid = tk.Button(barre, text="Refroidir -3°C", command=refroidir, bg="#0ea5e9", fg="white")` placé avec `btn_froid.pack(side=tk.LEFT, padx=4)`.',
    hints: [
      'Inspirez-vous de `simuler_pic()` en soustrayant `3.0` au lieu d’ajouter `4.0`.',
      'Ajoutez `btn_froid = tk.Button(barre, text="Refroidir -3°C", command=refroidir, bg="#0ea5e9", fg="white")` puis `btn_froid.pack(side=tk.LEFT, padx=4)`.',
    ],
    solutionFile: 'python',
    solutionSnippet: `# Chapitre 10 : Tableau de bord, courbe temps réel et animation (Canvas + after)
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
    ratio = (temp - 15.0) / 20.0
    if ratio < 0:
        ratio = 0
    if ratio > 1:
        ratio = 1
    return round(160 - ratio * 135, 1)

def dessiner_graphique():
    canvas.delete("all")
    for repere in [15, 25, 35]:
        y = vers_y(repere)
        canvas.create_line(34, y, 368, y, fill="#334155", width=1)
        canvas.create_text(18, y, text=f"{repere}°", fill="#94a3b8", font=("Arial", 9))

    y_seuil = vers_y(seuil_alerte)
    canvas.create_line(34, y_seuil, 368, y_seuil, fill="#f59e0b", width=2)
    canvas.create_text(364, y_seuil - 9, text=f"Seuil {seuil_alerte}°C", fill="#fbbf24", font=("Arial", 9, "bold"), anchor="e")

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

def refroidir():
    nouvelle = round(mesures[-1] - 3.0, 1)
    mesures.append(nouvelle)
    if len(mesures) > 10:
        mesures.pop(0)
    dessiner_graphique()
    print(f"Refroidissement appliqué -> {nouvelle}°C")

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

btn_froid = tk.Button(
    barre,
    text="Refroidir -3°C",
    command=refroidir,
    bg="#0ea5e9",
    fg="white",
    padx=10,
    pady=5
)
btn_froid.pack(side=tk.LEFT, padx=4)

dessiner_graphique()
fenetre.after(800, animer)
print("Superviseur démarré : ajustez le seuil ou simulez un pic !")
fenetre.mainloop()`,
    assertions: [
      {
        type: 'code-matches',
        label: 'Définit la fonction def refroidir():',
        pattern: 'def\\s+refroidir\\s*\\(\\s*\\)\\s*:',
        file: 'python',
      },
      {
        type: 'code-matches',
        label: 'Relie un bouton à command=refroidir',
        pattern: 'command\\s*=\\s*refroidir',
        file: 'python',
      },
      {
        type: 'code-matches',
        label: 'Place btn_froid dans la barre avec .pack(...)',
        pattern: 'btn_froid\\.pack\\s*\\(',
        file: 'python',
      },
      {
        type: 'output-contains',
        label: 'Le superviseur démarre sans erreur',
        expected: 'Superviseur démarré',
      },
    ],
  },

  // Web & JS challenges
  {
    id: 'web1-btn-reset',
    programId: 'mini-site-fenetre',
    language: 'web',
    title: 'Ajouter un bouton pour remettre le compteur à 0',
    objective:
      'Ajoutez un bouton avec `id="btn-reset"` dans `index.html`, puis reliez-le en JavaScript pour remettre `compteur = 0` et mettre à jour `valeurCompteur.textContent`.',
    hints: [
      'Dans `index.html`, ajoutez `<button id="btn-reset" class="btn-secondaire">Réinitialiser</button>` sous le bouton `Ajouter +1`.',
      'Dans `script.js`, récupérez-le avec `document.getElementById("btn-reset")` et ajoutez un `addEventListener("click", ...)` qui remet `compteur = 0`.',
    ],
    solutionFile: 'js',
    solutionSnippet: `let compteur = 0;
const champNom = document.getElementById("champ-nom");
const salutation = document.getElementById("salutation");
const btnPlus = document.getElementById("btn-plus");
const valeurCompteur = document.getElementById("valeur-compteur");
const btnFenetre = document.getElementById("btn-fenetre");
const fenetreAide = document.getElementById("fenetre-aide");
const btnFermer = document.getElementById("btn-fermer");
const btnReset = document.getElementById("btn-reset");

function mettreAJourSalutation() {
  const nom = champNom.value.trim() || "visiteur";
  salutation.textContent = "Bonjour " + nom + " !";
}

function incrementerCompteur() {
  compteur = compteur + 1;
  valeurCompteur.textContent = compteur;
  console.log("Compteur mis à jour :", compteur);
}

function reinitialiserCompteur() {
  compteur = 0;
  valeurCompteur.textContent = compteur;
  console.log("Compteur remis à 0");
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
if (btnReset) btnReset.addEventListener("click", reinitialiserCompteur);
btnFenetre.addEventListener("click", ouvrirFenetre);
btnFermer.addEventListener("click", fermerFenetre);`,
  },
  {
    id: 'js-algo-note-20',
    programId: 'algo-js-pur',
    language: 'js',
    title: 'Ajouter une 6e note de 20 au tableau',
    objective:
      'Ajoutez la note `20` dans le tableau `notes` afin que la moyenne calculée passe à `16`.',
    hints: [
      'Repérez la première ligne : `const notes = [14, 17, 11, 19, 15];`.',
      'Ajoutez `, 20` à l’intérieur des crochets : `[14, 17, 11, 19, 15, 20]`.',
    ],
    solutionFile: 'js',
    solutionSnippet: `const notes = [14, 17, 11, 19, 15, 20];

function calculerMoyenne(liste) {
  let total = 0;
  for (let i = 0; i < liste.length; i++) {
    total = total + liste[i];
  }
  return total / liste.length;
}

const resultat = calculerMoyenne(notes);
console.log("Moyenne obtenue :", resultat);`,
  },
];
