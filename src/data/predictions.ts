import type { PredictionQuestion } from '../types/studio';

export const PREDICTION_QUESTIONS: PredictionQuestion[] = [
  {
    id: 'pred-py-1',
    language: 'python',
    difficulty: 'Débutant',
    topic: 'Variables',
    title: 'Réaffectation d’une variable',
    code: `a = 5
b = a + 3
a = 10
print(b)`,
    question: 'Qu’affiche ce programme Python dans la console ?',
    options: ['8', '13', '10', 'Erreur'],
    correctIndex: 0,
    explanation:
      'Quand `b = a + 3` s’exécute, `a` vaut 5, donc `b` reçoit 8. Modifier `a = 10` ensuite ne change pas rétroactivement la valeur stockée dans `b`.',
  },
  {
    id: 'pred-py-2',
    language: 'python',
    difficulty: 'Débutant',
    topic: 'Boucle for & range',
    title: 'Bornes de range(1, 4)',
    code: `total = 0
for n in range(1, 4):
    total += n
print(total)`,
    question: 'Quelle valeur finale s’affiche ?',
    options: ['10', '6', '4', '9'],
    correctIndex: 1,
    explanation:
      'En Python, `range(1, 4)` s’arrête AVANT 4 : il génère 1, 2 et 3. La somme vaut donc 1 + 2 + 3 = 6.',
  },
  {
    id: 'pred-py-3',
    language: 'python',
    difficulty: 'Débutant',
    topic: 'Conditions if / elif',
    title: 'Ordre des branches elif',
    code: `age = 20
if age >= 12:
    print("Ado")
elif age >= 18:
    print("Adulte")
else:
    print("Enfant")`,
    question: 'Quel message s’affiche à l’écran ?',
    options: ['Adulte', 'Ado', 'Ado puis Adulte', 'Enfant'],
    correctIndex: 1,
    explanation:
      'Dès qu’une branche `if` est vraie (`20 >= 12` est True), Python exécute son bloc et ignore tous les `elif` et `else` suivants ! Pour afficher « Adulte », il faut tester `age >= 18` en premier.',
  },
  {
    id: 'pred-py-4',
    language: 'python',
    difficulty: 'Débutant',
    topic: 'Listes & indices',
    title: 'Indice négatif dans une liste',
    code: `fruits = ["pomme", "poire", "kiwi"]
fruits.append("mangue")
print(fruits[-1])`,
    question: 'Quel fruit est affiché ?',
    options: ['pomme', 'kiwi', 'mangue', 'IndexError'],
    correctIndex: 2,
    explanation:
      '`.append("mangue")` ajoute `"mangue"` à la fin de la liste, et en Python l’indice `-1` désigne toujours le dernier élément.',
  },
  {
    id: 'pred-py-5',
    language: 'python',
    difficulty: 'Intermédiaire',
    topic: 'Opérateurs // et %',
    title: 'Division entière et reste',
    code: `part = 17 // 5
reste = 17 % 5
print(f"{part} reste {reste}")`,
    question: 'Que produit cette f-string ?',
    options: ['3.4 reste 2', '3 reste 2', '3 reste 1', '4 reste 2'],
    correctIndex: 1,
    explanation:
      '`//` effectue une division entière (5 rentre 3 fois dans 17) et `%` donne le reste (17 - 15 = 2).',
  },
  {
    id: 'pred-py-6',
    language: 'python',
    difficulty: 'Intermédiaire',
    topic: 'Fonctions def',
    title: 'Valeur renvoyée par return',
    code: `def doubler(x):
    return x * 2

resultat = doubler(4) + doubler(3)
print(resultat)`,
    question: 'Quelle valeur s’affiche ?',
    options: ['7', '12', '14', 'None'],
    correctIndex: 2,
    explanation:
      '`doubler(4)` renvoie 8 et `doubler(3)` renvoie 6. L’addition `8 + 6` donne 14.',
  },
  {
    id: 'pred-js-1',
    language: 'js',
    difficulty: 'Débutant',
    topic: 'Types & opérateur +',
    title: 'Texte + nombre en JavaScript',
    code: `const a = "5";
const b = 3;
console.log(a + b);`,
    question: 'Qu’affiche la console JavaScript ?',
    options: ['8', '"53"', 'Erreur', 'NaN'],
    correctIndex: 1,
    explanation:
      'En JavaScript, lorsque l’un des deux côtés de `+` est une chaîne de caractères (`"5"`), `+` colle les deux valeurs en texte (`"53"`) au lieu d’additionner ! Utilisez `Number(a) + b` pour obtenir 8.',
  },
  {
    id: 'pred-js-2',
    language: 'js',
    difficulty: 'Intermédiaire',
    topic: 'Boucle for',
    title: 'Compteur dans une boucle',
    code: `let somme = 0;
for (let i = 0; i < 4; i++) {
  if (i % 2 === 0) {
    somme = somme + i;
  }
}
console.log(somme);`,
    question: 'Quelle valeur finale s’affiche ?',
    options: ['6', '2', '4', '3'],
    correctIndex: 1,
    explanation:
      '`i` prend les valeurs 0, 1, 2, 3. Les valeurs paires (`i % 2 === 0`) sont 0 et 2, donc `somme` vaut 0 + 2 = 2.',
  },
  {
    id: 'pred-py-7',
    language: 'python',
    difficulty: 'Intermédiaire',
    topic: 'Classes & POO',
    title: 'Attributs d’instance avec self',
    code: `class Compteur:
    def __init__(self, depart):
        self.valeur = depart

    def ajouter(self, n):
        self.valeur += n

c = Compteur(10)
c.ajouter(5)
c.ajouter(3)
print(c.valeur)`,
    question: 'Quelle valeur affiche `print(c.valeur)` ?',
    options: ['10', '15', '18', '8'],
    correctIndex: 2,
    explanation:
      '`c` démarre avec `self.valeur = 10`. Le premier appel ajoute 5 (15), puis le second ajoute 3 : `c.valeur` vaut 18.',
  },
  {
    id: 'pred-py-8',
    language: 'python',
    difficulty: 'Intermédiaire',
    topic: 'Erreurs try / except',
    title: 'Capture d’une ZeroDivisionError',
    code: `try:
    x = 10 / 0
    print("OK")
except ZeroDivisionError:
    print("Division impossible")
finally:
    print("Fin")`,
    question: 'Quelles lignes s’affichent dans la console ?',
    options: [
      'OK | Fin',
      'Division impossible | Fin',
      'Division impossible',
      'ZeroDivisionError',
    ],
    correctIndex: 1,
    explanation:
      '`10 / 0` déclenche immédiatement `ZeroDivisionError`, donc `print("OK")` est sauté. Le bloc `except` affiche `Division impossible`, puis `finally` s’exécute toujours et affiche `Fin`.',
  },
  {
    id: 'pred-py-9',
    language: 'python',
    difficulty: 'Intermédiaire',
    topic: 'Module json',
    title: 'Lecture d’un texte JSON avec json.loads',
    code: `import json
texte = '{"nom": "Capteur A", "actif": true, "seuil": 25}'
data = json.loads(texte)
print(data["seuil"] * 2)`,
    question: 'Que renvoie `print(data["seuil"] * 2)` ?',
    options: ['2525', '50', 'Erreur', '"50"'],
    correctIndex: 1,
    explanation:
      '`json.loads()` convertit `"seuil": 25` en vrai entier Python (`int`), donc `25 * 2` vaut `50`.',
  },
  {
    id: 'pred-py-10',
    language: 'python',
    difficulty: 'Intermédiaire',
    topic: 'Tri & lambda',
    title: 'Trier des dictionnaires avec key=lambda',
    code: `articles = [{"nom": "Stylo", "prix": 3}, {"nom": "Sac", "prix": 40}, {"nom": "Cahier", "prix": 8}]
tries = sorted(articles, key=lambda a: a["prix"])
print(tries[-1]["nom"])`,
    question: 'Quel nom d’article s’affiche ?',
    options: ['Stylo', 'Cahier', 'Sac', '40'],
    correctIndex: 2,
    explanation:
      '`sorted(..., key=lambda a: a["prix"])` trie du moins cher au plus cher (3, 8, 40). L’indice `-1` sélectionne le dernier élément, donc `"Sac"`.',
  },
  {
    id: 'pred-py-11',
    language: 'python',
    difficulty: 'Débutant',
    topic: 'Interface tkinter',
    title: 'Mettre à jour un Label avec .config()',
    code: `import tkinter as tk
fen = tk.Tk()
etiquette = tk.Label(fen, text="En attente")
etiquette.config(text="Système prêt")
print(etiquette.cget("text"))`,
    question: 'Qu’affiche `print(etiquette.cget("text"))` ?',
    options: ['En attente', 'Système prêt', 'Label', 'None'],
    correctIndex: 1,
    explanation:
      '`.config(text="Système prêt")` remplace dynamiquement le texte du `Label`, et `.cget("text")` renvoie cette nouvelle valeur.',
  },
  {
    id: 'pred-py-12',
    language: 'python',
    difficulty: 'Intermédiaire',
    topic: 'Interface tkinter',
    title: 'Lire une variable réactive StringVar',
    code: `import tkinter as tk
fen = tk.Tk()
etat = tk.StringVar(fen, value="Arrêt")
etat.set("Marche")
print(f"État : {etat.get()}")`,
    question: 'Quelle ligne s’affiche dans la console ?',
    options: ['État : Arrêt', 'État : Marche', 'État : StringVar', 'Erreur'],
    correctIndex: 1,
    explanation:
      'Une `StringVar` démarre à `"Arrêt"`, puis `etat.set("Marche")` met à jour sa valeur. `etat.get()` renvoie donc `"Marche"`.',
  },
];


