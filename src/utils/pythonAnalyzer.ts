import type {
  CodeLineSegment,
  CodeOccurrence,
  ProgramSymbol,
} from '../types/studio';
import { tokenizeLine } from './codeRunner';

const PY_KEYWORD_DOCS: Record<string, { role: string; detail: string }> = {
  def: {
    role: 'Déclaration de fonction Python (def)',
    detail:
      'Crée une fonction (ou une méthode dans une classe) avec un nom et des paramètres entre parenthèses, suivie de « : » et d’un bloc indenté.',
  },
  class: {
    role: 'Déclaration de classe Python (class)',
    detail:
      'Définit un modèle (plan de fabrication) d’objets regroupant des données (attributs) et des comportements (méthodes).',
  },
  return: {
    role: 'Renvoi de résultat (return)',
    detail:
      'Termine immédiatement la fonction et renvoie la valeur calculée à l’endroit où la fonction a été appelée.',
  },
  if: {
    role: 'Condition Python (if)',
    detail:
      'Exécute le bloc indenté qui suit uniquement si la condition testée est vraie (True).',
  },
  elif: {
    role: 'Condition alternative (elif)',
    detail:
      'Raccourci de « else if » : teste une nouvelle condition uniquement si le if (ou elif) précédent était faux.',
  },
  else: {
    role: 'Cas par défaut (else)',
    detail:
      'Exécute ce bloc lorsque toutes les conditions if / elif précédentes sont fausses (ou qu’aucune erreur n’a eu lieu dans un try).',
  },
  for: {
    role: 'Boucle de parcours (for)',
    detail:
      'Parcourt automatiquement chaque élément d’une liste, d’un texte ou d’une suite range(...) un par un.',
  },
  in: {
    role: 'Appartenance / parcours (in)',
    detail:
      'S’utilise dans une boucle « for x in ... » pour parcourir une séquence, ou dans une condition pour tester si un élément est présent.',
  },
  while: {
    role: 'Boucle conditionnelle (while)',
    detail:
      'Répète le bloc indenté tant que la condition reste vraie. Pensez à faire évoluer la variable pour éviter une boucle infinie.',
  },
  break: {
    role: 'Sortie immédiate de boucle (break)',
    detail: 'Interrompt immédiatement la boucle for ou while en cours.',
  },
  continue: {
    role: 'Passage au tour suivant (continue)',
    detail: 'Ignore la fin du tour actuel et passe directement à l’itération suivante de la boucle.',
  },
  pass: {
    role: 'Instruction neutre (pass)',
    detail: 'Ne fait rien : sert de bloc vide temporaire là où Python exige une ligne indentée.',
  },
  try: {
    role: 'Bloc protégé contre les erreurs (try)',
    detail:
      'Essaie d’exécuter le bloc indenté. Si une erreur survient à l’intérieur, Python bascule proprement vers le bloc except correspondant.',
  },
  except: {
    role: 'Capture d’exception (except)',
    detail:
      'Intercepte une erreur survenue dans le bloc try (ex. except ValueError as e:) afin d’éviter que le programme ne plante.',
  },
  finally: {
    role: 'Bloc toujours exécuté (finally)',
    detail:
      'S’exécute systématiquement après un try/except, qu’une erreur se soit produite ou non (idéal pour nettoyer ou clôturer une opération).',
  },
  raise: {
    role: 'Déclenchement volontaire d’erreur (raise)',
    detail:
      'Signale une anomalie métier ou une donnée invalide en levant une exception (ex. raise ValueError("Prix négatif")).',
  },
  assert: {
    role: 'Vérification automatique (assert)',
    detail:
      'Vérifie qu’une condition est vraie. Si elle est fausse, Python stoppe immédiatement avec une AssertionError (très utilisé pour les tests).',
  },
  import: {
    role: 'Importation de module (import)',
    detail:
      'Charge un module standard (math, json, statistics…) ou un autre fichier .py de votre projet pour réutiliser ses outils.',
  },
  from: {
    role: 'Importation ciblée (from ... import)',
    detail:
      'Importe directement une ou plusieurs fonctions/classes précises depuis un module sans devoir répéter son nom à chaque appel.',
  },
  as: {
    role: 'Alias de nom (as)',
    detail:
      'Donne un surnom plus court à un module importé (import statistics as stats) ou capture un objet d’erreur (except ValueError as err).',
  },
  lambda: {
    role: 'Fonction anonyme courte (lambda)',
    detail:
      'Crée une petite fonction d’une seule expression (ex. key=lambda x: x.prix pour trier des objets sans écrire def).',
  },
  is: {
    role: 'Test d’identité (is)',
    detail:
      'Vérifie si deux expressions désignent exactement le même objet en mémoire (s’utilise surtout pour tester « is None »).',
  },
  and: {
    role: 'Opérateur logique ET (and)',
    detail: 'Renvoie True uniquement si les deux conditions (à gauche et à droite) sont vraies.',
  },
  or: {
    role: 'Opérateur logique OU (or)',
    detail: 'Renvoie True dès qu’au moins l’une des deux conditions est vraie.',
  },
  not: {
    role: 'Négation logique (not)',
    detail: 'Inverse un booléen : not True vaut False, et not False vaut True.',
  },
  True: {
    role: 'Booléen vrai (True)',
    detail: 'Valeur logique vraie en Python (toujours avec une majuscule).',
  },
  False: {
    role: 'Booléen faux (False)',
    detail: 'Valeur logique fausse en Python (toujours avec une majuscule).',
  },
  None: {
    role: 'Absence de valeur (None)',
    detail: 'Représente une valeur vide ou l’absence de résultat retourné par une fonction.',
  },
  global: {
    role: 'Accès à une variable globale (global)',
    detail:
      'Autorise une fonction (par exemple le callback d’un bouton tkinter) à modifier une variable définie au niveau principal du programme.',
  },
};

const PY_BUILTIN_DOCS: Record<string, { role: string; detail: string }> = {
  print: {
    role: 'Affichage console Python (print)',
    detail:
      'Affiche un texte, un nombre ou la valeur d’une variable dans la zone de sortie Python.',
  },
  input: {
    role: 'Saisie utilisateur Python (input)',
    detail:
      'Lit une valeur texte fournie par l’utilisateur (pensez à convertir en int() ou float() pour faire des calculs).',
  },
  len: {
    role: 'Longueur d’une séquence (len)',
    detail:
      'Renvoie le nombre d’éléments d’une liste/dictionnaire ou le nombre de caractères d’un texte.',
  },
  range: {
    role: 'Suite de nombres (range)',
    detail:
      'Génère une suite d’entiers (ex. range(5) donne 0, 1, 2, 3, 4 ; range(1, 5) donne 1, 2, 3, 4).',
  },
  int: {
    role: 'Conversion en entier (int)',
    detail: 'Transforme un texte (ex. "42") ou un nombre décimal en nombre entier sans virgule.',
  },
  float: {
    role: 'Conversion en décimal (float)',
    detail: 'Transforme un texte ou un entier en nombre à virgule (ex. 12.5).',
  },
  str: {
    role: 'Conversion en texte (str)',
    detail: 'Transforme n’importe quelle valeur en chaîne de caractères.',
  },
  bool: {
    role: 'Conversion en booléen (bool)',
    detail: 'Évalue si une valeur est considérée vraie (True) ou fausse (False).',
  },
  sum: {
    role: 'Somme des éléments (sum)',
    detail: 'Additionne automatiquement tous les nombres contenus dans une liste.',
  },
  min: {
    role: 'Minimum (min)',
    detail: 'Renvoie la plus petite valeur d’une liste ou parmi plusieurs arguments.',
  },
  max: {
    role: 'Maximum (max)',
    detail: 'Renvoie la plus grande valeur d’une liste ou parmi plusieurs arguments.',
  },
  round: {
    role: 'Arrondi numérique (round)',
    detail: 'Arrondit un nombre décimal (ex. round(14.567, 2) donne 14.57).',
  },
  sorted: {
    role: 'Tri d’une liste (sorted)',
    detail: 'Renvoie une nouvelle liste triée par ordre croissant (accepte reverse=True et key=lambda ...).',
  },
  enumerate: {
    role: 'Parcours avec position (enumerate)',
    detail: 'Fournit à la fois l’indice (0, 1, 2…) et la valeur de chaque élément dans une boucle for.',
  },
  type: {
    role: 'Inspection du type (type)',
    detail: 'Indique la nature exacte d’une valeur (int, float, str, list, dict, ou le nom d’une classe).',
  },
  isinstance: {
    role: 'Vérification de type / classe (isinstance)',
    detail: 'Renvoie True si un objet appartient à la classe indiquée (ou à l’une de ses classes parentes).',
  },
  hasattr: {
    role: 'Présence d’un attribut (hasattr)',
    detail: 'Vérifie si un objet possède un attribut ou une méthode portant le nom demandé.',
  },
  getattr: {
    role: 'Lecture dynamique d’attribut (getattr)',
    detail: 'Lit la valeur d’un attribut d’objet à partir de son nom en texte (avec une valeur par défaut optionnelle).',
  },
  super: {
    role: 'Accès à la classe parente (super)',
    detail: 'Permet à une classe enfant d’appeler une méthode de sa classe parente (ex. super().__init__(...)).',
  },
  self: {
    role: 'Référence à l’objet courant (self)',
    detail: 'Dans une méthode de classe, self désigne l’instance précise sur laquelle on travaille afin de lire ou modifier ses attributs (self.nom).',
  },
  __init__: {
    role: 'Constructeur de classe (__init__)',
    detail: 'Méthode spéciale exécutée automatiquement à chaque création d’objet pour initialiser ses attributs de départ.',
  },
  __str__: {
    role: 'Représentation texte d’un objet (__str__)',
    detail: 'Méthode spéciale appelée par print(objet) et str(objet) pour afficher l’objet de façon lisible.',
  },
  any: {
    role: 'Au moins un vrai (any)',
    detail: 'Renvoie True si au moins un élément de la liste/séquence est évalué comme vrai.',
  },
  all: {
    role: 'Tous vrais (all)',
    detail: 'Renvoie True uniquement si tous les éléments de la liste/séquence sont évalués comme vrais.',
  },
  append: {
    role: 'Ajout en fin de liste (.append)',
    detail: 'Ajoute un nouvel élément à la fin d’une liste existante.',
  },
  pop: {
    role: 'Retrait d’un élément (.pop)',
    detail: 'Retire et renvoie le dernier élément d’une liste (ou celui à l’indice demandé).',
  },
  items: {
    role: 'Paires clé/valeur (.items)',
    detail: 'Permet de parcourir un dictionnaire en récupérant à chaque tour la clé et sa valeur.',
  },
  upper: {
    role: 'Mise en majuscules (.upper)',
    detail: 'Renvoie une copie du texte entièrement en MAJUSCULES.',
  },
  lower: {
    role: 'Mise en minuscules (.lower)',
    detail: 'Renvoie une copie du texte entièrement en minuscules.',
  },
  strip: {
    role: 'Nettoyage des espaces (.strip)',
    detail: 'Supprime les espaces inutiles au début et à la fin d’une chaîne de texte.',
  },
  loads: {
    role: 'Lecture JSON (json.loads)',
    detail: 'Transforme une chaîne de texte JSON en dictionnaire ou liste Python manipulable.',
  },
  dumps: {
    role: 'Sérialisation JSON (json.dumps)',
    detail: 'Convertit un dictionnaire ou une liste Python en texte au format JSON (ex. pour l’envoyer ou le sauvegarder).',
  },
  sqrt: {
    role: 'Racine carrée (math.sqrt)',
    detail: 'Calcule la racine carrée d’un nombre positif via le module math.',
  },
  mean: {
    role: 'Moyenne arithmétique (statistics.mean)',
    detail: 'Calcule automatiquement la moyenne d’une liste de nombres grâce au module statistics.',
  },
  median: {
    role: 'Médiane (statistics.median)',
    detail: 'Renvoie la valeur médiane (au milieu) d’une série de mesures.',
  },
  ValueError: {
    role: 'Exception ValueError',
    detail: 'Erreur levée lorsqu’une valeur a le bon type mais un contenu invalide (ex. int("abc") ou une règle métier non respectée).',
  },
  ZeroDivisionError: {
    role: 'Exception ZeroDivisionError',
    detail: 'Erreur levée lorsqu’un programme tente de diviser un nombre par zéro.',
  },
  KeyError: {
    role: 'Exception KeyError',
    detail: 'Erreur levée lorsqu’on accède à une clé absente dans un dictionnaire.',
  },
  TypeError: {
    role: 'Exception TypeError',
    detail: 'Erreur levée lorsqu’une opération mélange des types incompatibles (ex. additionner un texte et un entier).',
  },
  Exception: {
    role: 'Classe de base des exceptions (Exception)',
    detail: 'Capture tout type d’erreur standard dans un bloc except Exception as e:.',
  },
  Tk: {
    role: 'Fenêtre principale tkinter (tk.Tk)',
    detail: 'Crée la fenêtre racine d’une application graphique Python tkinter, qui contiendra tous les autres widgets.',
  },
  Frame: {
    role: 'Conteneur de mise en page (tk.Frame)',
    detail: 'Boîte invisible ou colorée servant à regrouper et aligner plusieurs widgets ensemble (par exemple une barre de boutons).',
  },
  Label: {
    role: 'Étiquette de texte (tk.Label)',
    detail: 'Affiche un texte fixe ou dynamique (modifiable ensuite avec .config(text=...)) dans l’interface graphique.',
  },
  Button: {
    role: 'Bouton cliquable (tk.Button)',
    detail: 'Déclenche automatiquement la fonction Python passée dans command=... lorsque l’utilisateur clique dessus.',
  },
  Entry: {
    role: 'Zone de saisie texte (tk.Entry)',
    detail: 'Champ texte sur une ligne dont on lit le contenu avec .get() et qu’on efface avec .delete(0, tk.END).',
  },
  Checkbutton: {
    role: 'Case à cocher (tk.Checkbutton)',
    detail: 'Option cochable/décochable reliée à une variable tkinter (BooleanVar / IntVar) et/ou une fonction command=.',
  },
  Scale: {
    role: 'Curseur numérique (tk.Scale)',
    detail: 'Permet de choisir un nombre entre from_ et to en glissant le curseur ; appelle command=... à chaque déplacement.',
  },
  Canvas: {
    role: 'Zone de dessin et graphiques (tk.Canvas)',
    detail: 'Surface graphique permettant de dessiner des rectangles, cercles, courbes, textes et animations temps réel.',
  },
  Listbox: {
    role: 'Liste visuelle d’éléments (tk.Listbox)',
    detail: 'Affiche une liste verticale dans laquelle on ajoute des lignes avec .insert(tk.END, texte) et qu’on vide avec .delete(0, tk.END).',
  },
  StringVar: {
    role: 'Variable texte tkinter (tk.StringVar)',
    detail: 'Objet réactif qui stocke un texte (.get() / .set()) et met automatiquement à jour les widgets liés.',
  },
  IntVar: {
    role: 'Variable entière tkinter (tk.IntVar)',
    detail: 'Objet réactif qui stocke un entier (.get() / .set()), idéal pour relier un curseur ou une case à cocher.',
  },
  DoubleVar: {
    role: 'Variable décimale tkinter (tk.DoubleVar)',
    detail: 'Objet réactif qui stocke un nombre décimal (.get() / .set()) pour les mesures ou curseurs.',
  },
  BooleanVar: {
    role: 'Variable booléenne tkinter (tk.BooleanVar)',
    detail: 'Objet réactif qui stocke True ou False (.get() / .set()), très utilisé avec Checkbutton.',
  },
  pack: {
    role: 'Placement automatique (.pack)',
    detail: 'Place le widget dans son parent (options courantes : side="left"/"top", fill="x", padx, pady). Sans .pack() ou .grid(), un widget reste invisible.',
  },
  grid: {
    role: 'Placement en grille (.grid)',
    detail: 'Positionne le widget dans un tableau précis grâce à row= (ligne) et column= (colonne).',
  },
  config: {
    role: 'Mise à jour d’un widget (.config)',
    detail: 'Modifie les propriétés d’un widget déjà affiché (text, fg, bg, state…) sans le recréer.',
  },
  configure: {
    role: 'Configuration d’un widget (.configure)',
    detail: 'Équivalent de .config() : modifie les couleurs, le texte ou les options d’une fenêtre ou d’un widget.',
  },
  cget: {
    role: 'Lecture d’une propriété (.cget)',
    detail: 'Renvoie la valeur actuelle d’une option d’un widget (ex. etiquette.cget("text")).',
  },
  title: {
    role: 'Titre de fenêtre (.title)',
    detail: 'Définit le texte affiché dans la barre supérieure de la fenêtre tkinter.',
  },
  geometry: {
    role: 'Dimensions de fenêtre (.geometry)',
    detail: 'Fixe la largeur et la hauteur de départ de la fenêtre au format "largeurxhauteur" (ex. "460x360").',
  },
  mainloop: {
    role: 'Boucle d’événements (.mainloop)',
    detail: 'Maintient la fenêtre ouverte et écoute en continu les clics de boutons, saisies clavier et minuteurs after().',
  },
  after: {
    role: 'Minuteur / animation (.after)',
    detail: 'Programme l’exécution d’une fonction après un délai en millisecondes (ex. fenetre.after(500, animer) pour créer une animation fluide).',
  },
  after_cancel: {
    role: 'Annulation d’un minuteur (.after_cancel)',
    detail: 'Annule un appel précédemment programmé avec .after(...).',
  },
  get: {
    role: 'Lecture de valeur (.get)',
    detail: 'Lit le contenu actuel d’un champ Entry, d’un curseur Scale, d’une StringVar/IntVar ou d’une clé de dictionnaire.',
  },
  set: {
    role: 'Mise à jour de valeur (.set)',
    detail: 'Change la valeur d’une StringVar/IntVar ou la position d’un curseur Scale.',
  },
  insert: {
    role: 'Insertion de texte ou ligne (.insert)',
    detail: 'Insère du texte dans un Entry ou ajoute un élément dans une Listbox (souvent avec tk.END pour ajouter à la fin).',
  },
  delete: {
    role: 'Suppression dans un widget (.delete)',
    detail: 'Vide un Entry/Listbox (ex. .delete(0, tk.END)) ou efface des formes dans un Canvas (ex. canvas.delete("all")).',
  },
  create_rectangle: {
    role: 'Rectangle sur Canvas (.create_rectangle)',
    detail: 'Dessine un rectangle entre (x1, y1) et (x2, y2) avec les couleurs fill= (intérieur) et outline= (contour).',
  },
  create_oval: {
    role: 'Cercle / ovale sur Canvas (.create_oval)',
    detail: 'Dessine un cercle ou une ellipse inscrit dans le rectangle (x1, y1, x2, y2).',
  },
  create_line: {
    role: 'Ligne ou courbe sur Canvas (.create_line)',
    detail: 'Trace un segment ou une courbe brisée reliant une suite de coordonnées (x1, y1, x2, y2, ...).',
  },
  create_polygon: {
    role: 'Polygone sur Canvas (.create_polygon)',
    detail: 'Trace une forme fermée à plusieurs sommets reliés entre eux.',
  },
  create_text: {
    role: 'Texte sur Canvas (.create_text)',
    detail: 'Affiche un texte directement sur le graphique à la position (x, y) avec fill=, font= et anchor=.',
  },
  coords: {
    role: 'Déplacement précis sur Canvas (.coords)',
    detail: 'Lit ou remplace les coordonnées d’une forme existante du Canvas pour l’animer.',
  },
  move: {
    role: 'Décalage sur Canvas (.move)',
    detail: 'Déplace une forme du Canvas de dx pixels horizontalement et dy pixels verticalement.',
  },
  itemconfig: {
    role: 'Style d’une forme Canvas (.itemconfig)',
    detail: 'Modifie la couleur, le texte ou le contour d’une forme déjà dessinée sur le Canvas.',
  },
};

const PY_STD_MODULE_DOCS: Record<string, { role: string; detail: string }> = {
  tkinter: {
    role: 'Module standard tkinter (interfaces graphiques)',
    detail:
      'Bibliothèque graphique intégrée à Python permettant de créer des fenêtres, boutons, champs texte, curseurs, courbes et animations sans installation supplémentaire.',
  },
  math: {
    role: 'Module standard math',
    detail: 'Fournit les constantes et fonctions mathématiques (pi, sqrt, floor, ceil, fabs, pow…).',
  },
  json: {
    role: 'Module standard json',
    detail: 'Permet de décoder du texte JSON en données Python (json.loads) et d’encoder des données Python en JSON (json.dumps).',
  },
  statistics: {
    role: 'Module standard statistics',
    detail: 'Calcule rapidement des indicateurs statistiques sur des séries numériques (mean, median, pstdev…).',
  },
  random: {
    role: 'Module standard random',
    detail: 'Génère des nombres ou tirages aléatoires (randint, choice, shuffle, seed…).',
  },
  datetime: {
    role: 'Module standard datetime',
    detail: 'Manipule les dates et heures (datetime.date, datetime.datetime.now()).',
  },
};

const PY_OPERATOR_DOCS: Record<string, { role: string; detail: string }> = {
  '=': {
    role: 'Affectation Python (=)',
    detail: 'Range la valeur de droite dans la variable ou l’attribut située à gauche.',
  },
  '+=': {
    role: 'Addition et mise à jour (+=)',
    detail: 'Ajoute la valeur de droite à la variable de gauche (équivaut à x = x + valeur).',
  },
  '-=': {
    role: 'Soustraction et mise à jour (-=)',
    detail: 'Retire la valeur de droite à la variable de gauche (équivaut à x = x - valeur).',
  },
  '==': {
    role: 'Test d’égalité (==)',
    detail: 'Vérifie si deux valeurs sont égales et renvoie True ou False (à ne pas confondre avec =).',
  },
  '!=': {
    role: 'Test de différence (!=)',
    detail: 'Vérifie si deux valeurs sont différentes et renvoie True ou False.',
  },
  '>=': {
    role: 'Supérieur ou égal (>=)',
    detail: 'Renvoie True si la valeur de gauche est plus grande ou égale à celle de droite.',
  },
  '<=': {
    role: 'Inférieur ou égal (<=)',
    detail: 'Renvoie True si la valeur de gauche est plus petite ou égale à celle de droite.',
  },
  '//': {
    role: 'Division entière (//)',
    detail: 'Divise deux nombres et ne garde que le quotient entier (ex. 7 // 2 vaut 3).',
  },
  '%': {
    role: 'Reste de division / modulo (%)',
    detail: 'Renvoie le reste de la division entière (ex. 7 % 2 vaut 1 ; utile pour tester si un nombre est pair).',
  },
  '**': {
    role: 'Puissance (**)',
    detail: 'Élève un nombre à une puissance (ex. 2 ** 3 vaut 8).',
  },
  ':': {
    role: 'Deux-points Python (:)',
    detail: 'Annonce le début d’un bloc indenté (après class, def, if, elif, else, for, while, try, except) ou sépare clé et valeur dans un dictionnaire.',
  },
  '+': {
    role: 'Addition / concaténation (+)',
    detail: 'Additionne deux nombres ou colle deux chaînes/listes bout à bout.',
  },
  '-': {
    role: 'Soustraction (-)',
    detail: 'Soustrait le nombre de droite à celui de gauche.',
  },
  '*': {
    role: 'Multiplication (*)',
    detail: 'Multiplie deux nombres (ou répète un texte/une liste plusieurs fois).',
  },
  '/': {
    role: 'Division décimale (/)',
    detail: 'Divise deux nombres et renvoie toujours un décimal (float) en Python.',
  },
};

interface ParsedPyClass {
  name: string;
  baseName?: string;
  line: number;
  endLine: number;
  lineText: string;
  body: string;
}

interface ParsedPyImport {
  moduleName: string;
  alias?: string;
  importedNames: string[];
  line: number;
  lineText: string;
}

interface ParsedPyFn {
  name: string;
  params: string[];
  line: number;
  endLine: number;
  lineText: string;
  body: string;
  enclosingClass?: string;
}

interface ParsedPyVar {
  id: string;
  name: string;
  line: number;
  lineText: string;
  kind: 'var' | 'param' | 'loop';
  initialExpr: string;
  scopeStart?: number;
  scopeEnd?: number;
  parentFnName?: string;
}

function getIndent(raw: string): number {
  let count = 0;
  for (const ch of raw) {
    if (ch === ' ') count++;
    else if (ch === '\t') count += 4;
    else break;
  }
  return count;
}

function findBlockEndLine(lines: string[], startIdx: number): number {
  const baseIndent = getIndent(lines[startIdx]);
  let endLine = startIdx + 1;
  for (let i = startIdx + 1; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    if (getIndent(lines[i]) <= baseIndent) break;
    endLine = i + 1;
  }
  return endLine;
}

function describePythonLine(
  trimmed: string,
  enclosingFn?: string,
  enclosingClass?: string
): { summary: string; explanation: string } {
  const classMatch = trimmed.match(/^class\s+([a-zA-Z_\u00C0-\u024F][a-zA-Z0-9_\u00C0-\u024F]*)(?:\(([^)]*)\))?\s*:/);
  if (classMatch) {
    return {
      summary: `Déclare la classe « ${classMatch[1]} »`,
      explanation: classMatch[2]
        ? `Crée une classe « ${classMatch[1]} » qui hérite des attributs et méthodes de « ${classMatch[2].trim()} ».`
        : `Définit le plan d’un nouvel objet métier « ${classMatch[1]} » avec ses données et méthodes.`,
    };
  }
  if (trimmed.startsWith('import ') || trimmed.startsWith('from ')) {
    return {
      summary: `Importe un module Python (${trimmed})`,
      explanation: `Charge du code provenant d’un module standard ou d’un autre fichier .py du projet afin de le réutiliser ici.`,
    };
  }
  if (trimmed.startsWith('try:')) {
    return {
      summary: 'Démarre un bloc protégé (try)',
      explanation: 'Python tente d’exécuter le bloc indenté dessous et intercepte toute erreur prévue dans les blocs except qui suivent.',
    };
  }
  if (trimmed.startsWith('except')) {
    return {
      summary: `Intercepte une erreur (${trimmed.replace(/:$/, '')})`,
      explanation: `Si une erreur correspondante se produit dans le bloc try, ce bloc prend le relais sans faire planter le programme.`,
    };
  }
  if (trimmed.startsWith('finally:')) {
    return {
      summary: 'Bloc final garanti (finally)',
      explanation: 'Ce bloc s’exécute dans tous les cas à la sortie du try/except, qu’une erreur ait eu lieu ou non.',
    };
  }
  if (trimmed.startsWith('raise ')) {
    return {
      summary: `Déclenche une exception (${trimmed.slice(6)})`,
      explanation: `Signale explicitement une erreur métier ou une donnée invalide afin qu’elle puisse être traitée par un except.`,
    };
  }
  if (trimmed.startsWith('assert ')) {
    return {
      summary: 'Vérifie une condition de test (assert)',
      explanation: `Vérifie que « ${trimmed.slice(7)} » est vrai. Si la condition échoue, Python signale immédiatement une AssertionError.`,
    };
  }
  const selfAttrMatch = trimmed.match(/^self\.([a-zA-Z_\u00C0-\u024F][a-zA-Z0-9_\u00C0-\u024F]*)\s*(\+=|-=|\*=|\/=|=)\s*(.+)$/);
  if (selfAttrMatch) {
    return {
      summary: `Définit l’attribut d’objet self.${selfAttrMatch[1]}`,
      explanation: `Stocke « ${selfAttrMatch[3]} » dans l’attribut « ${selfAttrMatch[1]} » de cette instance${enclosingClass ? ` de ${enclosingClass}` : ''}.`,
    };
  }
  if (trimmed.startsWith('print(')) {
    return {
      summary: 'Affiche un résultat dans la console Python',
      explanation: `Cette ligne appelle print() pour afficher le résultat à l’écran (${trimmed}).`,
    };
  }
  if (trimmed.startsWith('if ')) {
    return {
      summary: 'Teste une condition (if)',
      explanation: `Python évalue la condition « ${trimmed.slice(3).replace(/:$/, '').trim()} ». Si elle est vraie, le bloc indenté dessous s’exécute.`,
    };
  }
  if (trimmed.startsWith('elif ')) {
    return {
      summary: 'Teste une condition alternative (elif)',
      explanation: `Si la condition précédente était fausse, Python teste « ${trimmed.slice(5).replace(/:$/, '').trim()} ».`,
    };
  }
  if (trimmed.startsWith('else:')) {
    return {
      summary: 'Branche par défaut (else)',
      explanation: 'Ce bloc s’exécute uniquement si aucune des conditions if / elif précédentes n’était vraie.',
    };
  }
  if (trimmed.startsWith('for ')) {
    return {
      summary: 'Boucle for qui parcourt une série de valeurs',
      explanation: `Répète le bloc indenté pour chaque élément décrit dans « ${trimmed.replace(/:$/, '')} ».`,
    };
  }
  if (trimmed.startsWith('while ')) {
    return {
      summary: 'Boucle conditionnelle while',
      explanation: `Répète le bloc indenté tant que la condition « ${trimmed.slice(6).replace(/:$/, '').trim()} » reste vraie.`,
    };
  }
  if (trimmed.startsWith('return')) {
    return {
      summary: 'Renvoie le résultat de la fonction',
      explanation: `Stoppe la fonction${enclosingFn ? ` ${enclosingFn}()` : ''} et renvoie la valeur indiquée : ${trimmed}.`,
    };
  }
  if (trimmed.startsWith('global ')) {
    return {
      summary: `Autorise la modification de ${trimmed.slice(7).trim()}`,
      explanation: `Indique à Python que cette fonction modifie la variable globale « ${trimmed.slice(7).trim()} » au lieu d’en créer une copie locale.`,
    };
  }
  if (/\.mainloop\s*\(/.test(trimmed)) {
    return {
      summary: 'Lance la boucle d’événements tkinter (.mainloop)',
      explanation: 'Garde l’interface graphique active pour réagir aux clics, curseurs et animations programmées avec .after().',
    };
  }
  if (/\.after\s*\(/.test(trimmed)) {
    return {
      summary: 'Programme une action différée / animation (.after)',
      explanation: `Demande à tkinter d’appeler automatiquement une fonction après un délai en millisecondes (${trimmed}).`,
    };
  }
  if (/\.create_(rectangle|oval|line|polygon|text)\s*\(/.test(trimmed)) {
    const m = trimmed.match(/\.create_(rectangle|oval|line|polygon|text)\s*\(/);
    const shapeLabel: Record<string, string> = {
      rectangle: 'un rectangle',
      oval: 'un cercle / ovale',
      line: 'une ligne / courbe',
      polygon: 'un polygone',
      text: 'un texte',
    };
    const kind = m ? shapeLabel[m[1]] ?? 'une forme' : 'une forme';
    return {
      summary: `Dessine ${kind} sur le Canvas`,
      explanation: `Ajoute ${kind} directement dans le widget Canvas aux coordonnées précisées : ${trimmed}.`,
    };
  }
  if (/\.(pack|grid)\s*\(/.test(trimmed)) {
    const isGrid = trimmed.includes('.grid(');
    return {
      summary: isGrid ? 'Positionne le widget dans une grille (.grid)' : 'Affiche et place le widget dans la fenêtre (.pack)',
      explanation: isGrid
        ? `Range ce widget à une ligne/colonne précise dans son conteneur (${trimmed}).`
        : `Ajoute ce widget dans la mise en page de son conteneur parent (${trimmed}). Sans .pack() ou .grid(), un widget reste invisible.`,
    };
  }
  if (/\.(config|configure)\s*\(/.test(trimmed)) {
    return {
      summary: 'Met à jour l’apparence ou le texte du widget (.config)',
      explanation: `Modifie dynamiquement une propriété visuelle (texte, couleur, état…) à l’écran : ${trimmed}.`,
    };
  }
  const augMatch = trimmed.match(/^([a-zA-Z_\u00C0-\u024F][a-zA-Z0-9_\u00C0-\u024F]*)\s*(\+=|-=|\*=|\/=)\s*(.+)$/);
  if (augMatch) {
    return {
      summary: `Met à jour la variable « ${augMatch[1]} » (${augMatch[2]})`,
      explanation: `Modifie la valeur actuelle de « ${augMatch[1]} » avec l’opération ${augMatch[2]} ${augMatch[3]}.`,
    };
  }
  const assignMatch = trimmed.match(/^([a-zA-Z_\u00C0-\u024F][a-zA-Z0-9_\u00C0-\u024F]*)\s*=\s*(.+)$/);
  if (assignMatch) {
    const rhs = assignMatch[2];
    const tkWidgetMatch = rhs.match(/\b(?:tk\.)?(Tk|Frame|Label|Button|Entry|Checkbutton|Scale|Canvas|Listbox)\s*\(/);
    if (tkWidgetMatch) {
      const widgetKind = tkWidgetMatch[1];
      const widgetDescriptions: Record<string, string> = {
        Tk: 'la fenêtre principale tkinter',
        Frame: 'un conteneur Frame pour organiser des widgets',
        Label: 'une étiquette de texte Label',
        Button: 'un bouton cliquable Button',
        Entry: 'une zone de saisie texte Entry',
        Checkbutton: 'une case à cocher Checkbutton',
        Scale: 'un curseur numérique Scale',
        Canvas: 'une zone de dessin / graphique Canvas',
        Listbox: 'une liste visuelle Listbox',
      };
      const cmdMatch = rhs.match(/\bcommand\s*=\s*([a-zA-Z_\u00C0-\u024F][a-zA-Z0-9_\u00C0-\u024F]*)/);
      return {
        summary: `Crée ${widgetDescriptions[widgetKind] ?? `un widget ${widgetKind}`} « ${assignMatch[1]} »`,
        explanation: cmdMatch
          ? `Construit ${widgetDescriptions[widgetKind]} stocké dans « ${assignMatch[1]} » et le relie directement à la fonction ${cmdMatch[1]}() via command=.`
          : `Construit ${widgetDescriptions[widgetKind]} et le stocke dans la variable « ${assignMatch[1]} » pour pouvoir le placer (.pack/.grid) ou le modifier plus tard.`,
      };
    }
    return {
      summary: `Enregistre une valeur dans « ${assignMatch[1]} »`,
      explanation: `Calcule « ${assignMatch[2]} » et stocke le résultat dans la variable Python « ${assignMatch[1]} ».`,
    };
  }
  return {
    summary: `Instruction Python : ${trimmed.slice(0, 48)}`,
    explanation: `Exécute cette instruction Python${enclosingFn ? ` à l’intérieur de ${enclosingFn}()` : ''} : ${trimmed}.`,
  };
}

function findPythonTokenOccurrences(
  code: string,
  targetText: string,
  roleResolver: (lineText: string, lineNum: number) => string,
  moduleFile: string,
  lineFilter?: (lineNum: number) => boolean
): CodeOccurrence[] {
  const lines = code.split('\n');
  const occurrences: CodeOccurrence[] = [];
  lines.forEach((raw, idx) => {
    const lineNum = idx + 1;
    if (lineFilter && !lineFilter(lineNum)) return;
    const lineText = raw.trim();
    if (!lineText || lineText.startsWith('#')) return;
    const tokens = tokenizeLine(raw, 'python');
    const matched = tokens.some(
      (tok) =>
        tok.type !== 'comment' &&
        (tok.text === targetText ||
          (tok.type === 'string' &&
            (tok.text.startsWith('f"') || tok.text.startsWith("f'")) &&
            new RegExp(`\\{[^}]*\\b${targetText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b[^}]*\\}`).test(
              tok.text
            )))
    );
    if (matched) {
      occurrences.push({
        file: 'python',
        moduleFile,
        line: lineNum,
        lineText,
        role: roleResolver(lineText, lineNum),
      });
    }
  });
  return occurrences;
}

export function analyzePythonCode(
  pythonCode: string,
  registerSymbol: (sym: ProgramSymbol) => ProgramSymbol,
  moduleFile = 'main.py'
): CodeLineSegment[][] {
  if (!pythonCode) return [[]];

  const filePrefix = moduleFile === 'main.py' ? '' : `${moduleFile}:`;
  const lines = pythonCode.split('\n');
  const classes: ParsedPyClass[] = [];
  const imports: ParsedPyImport[] = [];
  const fns: ParsedPyFn[] = [];
  const vars: ParsedPyVar[] = [];
  const seenVarKeys = new Set<string>();

  lines.forEach((raw, idx) => {
    const trimmed = raw.trim();
    const lineNum = idx + 1;
    if (!trimmed || trimmed.startsWith('#')) return;

    // Class declaration
    const classMatch = trimmed.match(
      /^class\s+([a-zA-Z_\u00C0-\u024F][a-zA-Z0-9_\u00C0-\u024F]*)(?:\s*\(([^)]*)\))?\s*:/
    );
    if (classMatch) {
      const endLine = findBlockEndLine(lines, idx);
      classes.push({
        name: classMatch[1],
        baseName: classMatch[2]?.trim() || undefined,
        line: lineNum,
        endLine,
        lineText: trimmed,
        body: lines.slice(idx, endLine).join('\n'),
      });
      return;
    }

    // Import declarations
    const fromImportMatch = trimmed.match(
      /^from\s+([a-zA-Z0-9_.\u00C0-\u024F]+)\s+import\s+(.+)$/
    );
    if (fromImportMatch) {
      const importedNames = fromImportMatch[2]
        .split(',')
        .map((part) => {
          const asSplit = part.trim().split(/\s+as\s+/);
          return (asSplit[1] || asSplit[0]).trim();
        })
        .filter(Boolean);
      imports.push({
        moduleName: fromImportMatch[1].trim(),
        importedNames,
        line: lineNum,
        lineText: trimmed,
      });
      return;
    }

    const importMatch = trimmed.match(
      /^import\s+([a-zA-Z0-9_.\u00C0-\u024F]+)(?:\s+as\s+([a-zA-Z_\u00C0-\u024F][a-zA-Z0-9_\u00C0-\u024F]*))?$/
    );
    if (importMatch) {
      imports.push({
        moduleName: importMatch[1].trim(),
        alias: importMatch[2]?.trim(),
        importedNames: [],
        line: lineNum,
        lineText: trimmed,
      });
      return;
    }

    // Function / method declaration
    const defMatch = trimmed.match(/^def\s+([a-zA-Z_\u00C0-\u024F][a-zA-Z0-9_\u00C0-\u024F]*)\s*\(([^)]*)\)\s*:/);
    if (defMatch) {
      const endLine = findBlockEndLine(lines, idx);
      const enclosingClass = classes.find((c) => c.line < lineNum && lineNum <= c.endLine);
      const params = defMatch[2]
        .split(',')
        .map((p) => p.split('=')[0].trim())
        .filter(Boolean);
      const fnQualName = enclosingClass ? `${enclosingClass.name}.${defMatch[1]}` : defMatch[1];
      fns.push({
        name: defMatch[1],
        params,
        line: lineNum,
        endLine,
        lineText: trimmed,
        body: lines.slice(idx, endLine).join('\n'),
        enclosingClass: enclosingClass?.name,
      });
      params.forEach((pName) => {
        if (pName === 'self') return;
        const key = `param:${fnQualName}:${pName}`;
        if (!seenVarKeys.has(key)) {
          seenVarKeys.add(key);
          vars.push({
            id: `py:param:${filePrefix}${fnQualName}:${pName}`,
            name: pName,
            kind: 'param',
            line: lineNum,
            lineText: trimmed,
            initialExpr: `paramètre de ${fnQualName}()`,
            scopeStart: lineNum,
            scopeEnd: endLine,
            parentFnName: fnQualName,
          });
        }
      });
      return;
    }

    // For loop variables
    const forMatch = trimmed.match(/^for\s+([a-zA-Z0-9_,\s\u00C0-\u024F]+)\s+in\s+(.+):$/);
    if (forMatch) {
      const endLine = findBlockEndLine(lines, idx);
      const loopNames = forMatch[1]
        .split(',')
        .map((n) => n.trim())
        .filter(Boolean);
      loopNames.forEach((loopName) => {
        const key = `loop:${lineNum}:${loopName}`;
        if (!seenVarKeys.has(key)) {
          seenVarKeys.add(key);
          vars.push({
            id: `py:loop:${filePrefix}${lineNum}:${loopName}`,
            name: loopName,
            kind: 'loop',
            line: lineNum,
            lineText: trimmed,
            initialExpr: `chaque élément de ${forMatch[2].trim()}`,
            scopeStart: lineNum,
            scopeEnd: endLine,
          });
        }
      });
      return;
    }

    // Except alias: except ValueError as e:
    const exceptAsMatch = trimmed.match(/^except\b.*\bas\s+([a-zA-Z_\u00C0-\u024F][a-zA-Z0-9_\u00C0-\u024F]*)\s*:/);
    if (exceptAsMatch) {
      const endLine = findBlockEndLine(lines, idx);
      const errVar = exceptAsMatch[1];
      const key = `except:${lineNum}:${errVar}`;
      if (!seenVarKeys.has(key)) {
        seenVarKeys.add(key);
        vars.push({
          id: `py:var:${filePrefix}except:${lineNum}:${errVar}`,
          name: errVar,
          kind: 'var',
          line: lineNum,
          lineText: trimmed,
          initialExpr: 'objet exception capturé par except',
          scopeStart: lineNum,
          scopeEnd: endLine,
        });
      }
      return;
    }

    // Variable assignment
    const assignMatch = trimmed.match(/^([a-zA-Z_\u00C0-\u024F][a-zA-Z0-9_\u00C0-\u024F]*)\s*=\s*(.+)$/);
    if (
      assignMatch &&
      !trimmed.startsWith('if ') &&
      !trimmed.startsWith('elif ') &&
      !trimmed.startsWith('while ') &&
      !trimmed.startsWith('assert ')
    ) {
      const varName = assignMatch[1];
      const enclosingFn = fns.find((f) => f.line < lineNum && lineNum <= f.endLine);
      const fnQual = enclosingFn
        ? enclosingFn.enclosingClass
          ? `${enclosingFn.enclosingClass}.${enclosingFn.name}`
          : enclosingFn.name
        : undefined;
      let fullExpr = assignMatch[2].trim();
      const countParens = (s: string) =>
        (s.match(/\(/g)?.length ?? 0) - (s.match(/\)/g)?.length ?? 0);
      let balance = countParens(fullExpr);
      let lookAhead = idx + 1;
      while (balance > 0 && lookAhead < lines.length && lookAhead <= idx + 14) {
        const nextTrim = lines[lookAhead].trim();
        fullExpr += ' ' + nextTrim;
        balance += countParens(nextTrim);
        lookAhead++;
      }
      const key = fnQual ? `var:${fnQual}:${varName}` : `var:global:${varName}`;
      if (!seenVarKeys.has(key)) {
        seenVarKeys.add(key);
        vars.push({
          id: fnQual ? `py:var:${filePrefix}${fnQual}:${varName}` : `py:var:${filePrefix}${varName}`,
          name: varName,
          kind: 'var',
          line: lineNum,
          lineText: trimmed,
          initialExpr: fullExpr,
          scopeStart: enclosingFn ? enclosingFn.line : undefined,
          scopeEnd: enclosingFn ? enclosingFn.endLine : undefined,
          parentFnName: fnQual,
        });
      }
    }
  });

  // Register Python classes (shared ID across files so imports in main.py link to models.py!)
  const classSymbols = new Map<string, ProgramSymbol>();
  classes.forEach((cls) => {
    const occurrences = findPythonTokenOccurrences(
      pythonCode,
      cls.name,
      (_lt, ln) => (ln === cls.line ? 'Déclaration de la classe (class)' : 'Instanciation / référence de classe'),
      moduleFile
    );
    const sym = registerSymbol({
      id: `py:class:${cls.name}`,
      name: cls.baseName ? `class ${cls.name}(${cls.baseName})` : `class ${cls.name}`,
      kind: 'py-class',
      kindLabel: 'Classe Python (POO)',
      primaryFile: 'python',
      primaryModuleFile: moduleFile,
      primaryLine: cls.line,
      summary: cls.baseName
        ? `Classe « ${cls.name} » (hérite de ${cls.baseName})`
        : `Classe Python « ${cls.name} »`,
      explanation: cls.baseName
        ? `Modèle d’objet défini dans ${moduleFile} qui hérite de ${cls.baseName} pour réutiliser et spécialiser ses attributs et méthodes.`
        : `Modèle d’objet défini dans ${moduleFile}. Appeler ${cls.name}(...) crée une nouvelle instance indépendante avec ses propres attributs (self).`,
      codePreview: cls.lineText,
      occurrences,
      interactions: [],
      previewSelectors: [],
      matchTokens: [cls.name],
    });
    classSymbols.set(cls.name, sym);
  });

  // Register Python imported modules
  const moduleSymbols = new Map<string, ProgramSymbol>();
  imports.forEach((imp) => {
    const modName = imp.moduleName;
    const stdDoc = PY_STD_MODULE_DOCS[modName];
    const lookupToken = imp.alias || modName;
    const occurrences = findPythonTokenOccurrences(
      pythonCode,
      lookupToken,
      (_lt, ln) => (ln === imp.line ? 'Importation du module' : 'Utilisation du module'),
      moduleFile
    );
    const sym = registerSymbol({
      id: `py:mod:${modName}`,
      name: imp.alias ? `${modName} (as ${imp.alias})` : modName,
      kind: 'py-module',
      kindLabel: stdDoc ? 'Module standard Python' : 'Module local (.py)',
      primaryFile: 'python',
      primaryModuleFile: moduleFile,
      primaryLine: imp.line,
      summary: stdDoc ? stdDoc.role : `Module local « ${modName}.py »`,
      explanation: stdDoc
        ? stdDoc.detail
        : `Importe du code défini dans le fichier local « ${modName}.py » afin de séparer les responsabilités du projet.`,
      codePreview: imp.lineText,
      occurrences,
      interactions: [],
      previewSelectors: [],
      matchTokens: imp.alias ? [modName, imp.alias] : [modName],
    });
    moduleSymbols.set(modName, sym);
    if (imp.alias) moduleSymbols.set(imp.alias, sym);
  });

  // Register Python functions & methods
  const fnSymbols = new Map<string, ProgramSymbol>();
  fns.forEach((fn) => {
    const qualName = fn.enclosingClass ? `${fn.enclosingClass}.${fn.name}` : fn.name;
    const symId = fn.enclosingClass ? `py:method:${qualName}` : `py:fn:${fn.name}`;
    const occurrences = findPythonTokenOccurrences(
      pythonCode,
      fn.name,
      (_lt, ln) =>
        ln === fn.line
          ? fn.enclosingClass
            ? `Définition de la méthode dans ${fn.enclosingClass}`
            : 'Définition de la fonction (def)'
          : fn.enclosingClass
          ? 'Appel de la méthode'
          : 'Appel de la fonction',
      moduleFile
    );
    const visibleParams = fn.params.filter((p) => p !== 'self');
    const paramText =
      visibleParams.length > 0
        ? `Elle reçoit ${visibleParams.length} paramètre(s) (${visibleParams.join(', ')}).`
        : 'Elle ne prend aucun paramètre supplémentaire.';
    const hasReturn = /\breturn\b/.test(fn.body);
    const sym = registerSymbol({
      id: symId,
      name: `${qualName}(${fn.params.join(', ')})`,
      kind: 'py-function',
      kindLabel: fn.enclosingClass ? `Méthode de ${fn.enclosingClass}` : 'Fonction Python',
      primaryFile: 'python',
      primaryModuleFile: moduleFile,
      primaryLine: fn.line,
      summary: fn.enclosingClass
        ? `Méthode « ${fn.name} » de ${fn.enclosingClass}`
        : `Fonction Python « ${fn.name} »`,
      explanation: `${paramText} ${
        fn.name === '__init__'
          ? 'Constructeur exécuté automatiquement lors de la création de chaque nouvel objet.'
          : hasReturn
          ? 'Elle calcule un résultat et le renvoie avec return.'
          : 'Elle exécute une suite d’instructions réutilisables.'
      }`,
      codePreview: fn.lineText,
      occurrences,
      interactions: [],
      previewSelectors: [],
      matchTokens: [fn.name],
    });
    fnSymbols.set(qualName, sym);
    if (!fn.enclosingClass) {
      fnSymbols.set(fn.name, sym);
    }
    if (fn.enclosingClass) {
      const clsSym = classSymbols.get(fn.enclosingClass);
      if (clsSym) {
        clsSym.interactions.push({
          targetSymbolId: sym.id,
          targetName: sym.name,
          targetFile: 'python',
          targetModuleFile: moduleFile,
          relation: fn.name === '__init__' ? 'Constructeur (__init__)' : `Méthode « ${fn.name} »`,
        });
        sym.interactions.push({
          targetSymbolId: clsSym.id,
          targetName: clsSym.name,
          targetFile: 'python',
          targetModuleFile: moduleFile,
          relation: `Appartient à la classe ${fn.enclosingClass}`,
        });
      }
    }
  });

  // Register Python variables
  const varSymbols = new Map<string, ProgramSymbol>();
  vars.forEach((v) => {
    const lineFilter =
      v.scopeStart !== undefined && v.scopeEnd !== undefined
        ? (ln: number) => ln >= v.scopeStart! && ln <= v.scopeEnd!
        : undefined;
    const occurrences = findPythonTokenOccurrences(
      pythonCode,
      v.name,
      (lineText, ln) => {
        if (ln === v.line) {
          if (v.kind === 'param') return 'Paramètre reçu par la fonction';
          if (v.kind === 'loop') return 'Variable de boucle for';
          return 'Création et initialisation';
        }
        if (new RegExp(`^${v.name}\\s*(\\+|-|\\*|\\/)?=`).test(lineText)) {
          return 'Modification de la valeur';
        }
        return 'Lecture / utilisation de la variable';
      },
      moduleFile,
      lineFilter
    );
    const sym = registerSymbol({
      id: v.id,
      name: v.name,
      kind: 'py-variable',
      kindLabel:
        v.kind === 'param'
          ? 'Paramètre Python'
          : v.kind === 'loop'
          ? 'Variable de boucle'
          : 'Variable Python',
      primaryFile: 'python',
      primaryModuleFile: moduleFile,
      primaryLine: v.line,
      summary:
        v.kind === 'param'
          ? `Paramètre « ${v.name} »`
          : v.kind === 'loop'
          ? `Variable de boucle « ${v.name} »`
          : `Variable Python « ${v.name} »`,
      explanation:
        v.kind === 'param'
          ? `Donnée d’entrée reçue par ${v.parentFnName}() à chaque appel.`
          : v.kind === 'loop'
          ? `Prend successivement ${v.initialExpr} à chaque tour de la boucle for.`
          : `Variable Python initialisée avec ${v.initialExpr}. Elle stocke une valeur en mémoire réutilisable dans la suite du script.`,
      codePreview: v.lineText,
      occurrences,
      interactions: [],
      previewSelectors: [],
      matchTokens: [v.name],
    });
    varSymbols.set(v.id, sym);
  });

  // Wire Python interactions (functions <-> params / vars, plus tkinter command= callbacks)
  vars.forEach((v) => {
    const vSym = varSymbols.get(v.id);
    if (!vSym) return;
    if (v.parentFnName) {
      const fSym = fnSymbols.get(v.parentFnName);
      if (fSym) {
        vSym.interactions.push({
          targetSymbolId: fSym.id,
          targetName: fSym.name,
          targetFile: 'python',
          targetModuleFile: moduleFile,
          relation: v.kind === 'param' ? `Paramètre de ${v.parentFnName}()` : `Utilisée dans ${v.parentFnName}()`,
        });
        fSym.interactions.push({
          targetSymbolId: vSym.id,
          targetName: vSym.name,
          targetFile: 'python',
          targetModuleFile: moduleFile,
          relation: v.kind === 'param' ? `Reçoit le paramètre « ${v.name} »` : `Manipule « ${v.name} »`,
        });
      }
    }

    // Link tkinter widgets created with command=nom_fonction to their handler function
    const cmdMatch = v.initialExpr.match(
      /\bcommand\s*=\s*([a-zA-Z_\u00C0-\u024F][a-zA-Z0-9_\u00C0-\u024F]*)/
    );
    if (cmdMatch) {
      const handlerName = cmdMatch[1];
      const handlerSym = fnSymbols.get(handlerName);
      if (handlerSym) {
        vSym.interactions.push({
          targetSymbolId: handlerSym.id,
          targetName: handlerSym.name,
          targetFile: 'python',
          targetModuleFile: moduleFile,
          relation: `Déclenche ${handlerName}() au clic / changement (command=)`,
        });
        handlerSym.interactions.push({
          targetSymbolId: vSym.id,
          targetName: vSym.name,
          targetFile: 'python',
          targetModuleFile: moduleFile,
          relation: `Appelée par le widget tkinter « ${v.name} »`,
        });
      }
    }
  });

  // Build clickable segments per line
  return lines.map((raw, idx) => {
    const lineNum = idx + 1;
    const trimmed = raw.trim();
    const tokens = tokenizeLine(raw, 'python');
    const enclosingClass = classes.find((c) => c.line <= lineNum && lineNum <= c.endLine);
    const enclosingFn = fns.find((f) => f.line <= lineNum && lineNum <= f.endLine);
    const classDeclOnLine = classes.find((c) => c.line === lineNum);
    const fnDeclOnLine = fns.find((f) => f.line === lineNum);
    const importOnLine = imports.find((im) => im.line === lineNum);
    const varDeclOnLine = vars.find((v) => v.line === lineNum && v.kind === 'var');

    const fnDeclSymId = fnDeclOnLine
      ? fnDeclOnLine.enclosingClass
        ? `py:method:${fnDeclOnLine.enclosingClass}.${fnDeclOnLine.name}`
        : `py:fn:${fnDeclOnLine.name}`
      : undefined;

    let lineSymId: string | undefined =
      (classDeclOnLine ? `py:class:${classDeclOnLine.name}` : undefined) ??
      fnDeclSymId ??
      (importOnLine ? `py:mod:${importOnLine.moduleName}` : undefined) ??
      varDeclOnLine?.id;

    if (!lineSymId && trimmed && !trimmed.startsWith('#')) {
      const desc = describePythonLine(trimmed, enclosingFn?.name, enclosingClass?.name);
      const lineSym = registerSymbol({
        id: `py:line:${filePrefix}${lineNum}`,
        name: trimmed,
        kind: 'code-line',
        kindLabel: 'Ligne Python',
        primaryFile: 'python',
        primaryModuleFile: moduleFile,
        primaryLine: lineNum,
        summary: desc.summary,
        explanation: desc.explanation,
        codePreview: trimmed,
        occurrences: [
          {
            file: 'python',
            moduleFile,
            line: lineNum,
            lineText: trimmed,
            role: enclosingFn
              ? `Dans ${enclosingFn.name}()`
              : enclosingClass
              ? `Dans class ${enclosingClass.name}`
              : 'Instruction Python',
          },
        ],
        interactions: [],
        previewSelectors: [],
        matchTokens: [],
      });
      lineSymId = lineSym.id;
    }

    return tokens.map((tok, sIdx) => {
      if (!tok.text.trim() || tok.type === 'comment') {
        return { text: tok.text, tokenType: tok.type };
      }

      // 0a. Class name (local or cross-file PascalCase class reference)
      const clsSym = classSymbols.get(tok.text);
      if (clsSym) {
        return {
          text: tok.text,
          tokenType: tok.type,
          symbolId: clsSym.id,
          lineSymbolId: lineSymId ?? clsSym.id,
        };
      }

      // 0b. Imported module name or alias
      const modSym = moduleSymbols.get(tok.text);
      if (modSym) {
        return {
          text: tok.text,
          tokenType: tok.type,
          symbolId: modSym.id,
          lineSymbolId: lineSymId ?? modSym.id,
        };
      }

      // 1. Scoped variable / parameter / loop var
      const scopedVar = vars.find(
        (v) =>
          v.name === tok.text &&
          v.scopeStart !== undefined &&
          v.scopeEnd !== undefined &&
          lineNum >= v.scopeStart &&
          lineNum <= v.scopeEnd
      );
      if (scopedVar) {
        return {
          text: tok.text,
          tokenType: tok.type,
          symbolId: scopedVar.id,
          lineSymbolId: lineSymId ?? scopedVar.id,
        };
      }

      // 2. Method inside enclosing class or top-level function
      const methodSym = enclosingClass
        ? fnSymbols.get(`${enclosingClass.name}.${tok.text}`)
        : undefined;
      const fnSym = methodSym ?? fnSymbols.get(tok.text);
      if (fnSym) {
        return {
          text: tok.text,
          tokenType: tok.type,
          symbolId: fnSym.id,
          lineSymbolId: lineSymId ?? fnSym.id,
        };
      }

      // 3. Global variable
      const globalVar = vars.find((v) => v.name === tok.text && v.scopeStart === undefined);
      if (globalVar) {
        return {
          text: tok.text,
          tokenType: tok.type,
          symbolId: globalVar.id,
          lineSymbolId: lineSymId ?? globalVar.id,
        };
      }

      // 4. Python keyword
      if (tok.type === 'keyword') {
        const doc = PY_KEYWORD_DOCS[tok.text] ?? {
          role: `Mot-clé Python « ${tok.text} »`,
          detail: `Mot réservé du langage Python utilisé pour structurer le programme.`,
        };
        const kwSym = registerSymbol({
          id: `py:kw:${tok.text}`,
          name: tok.text,
          kind: 'py-keyword',
          kindLabel: 'Mot-clé Python',
          primaryFile: 'python',
          primaryModuleFile: moduleFile,
          primaryLine: lineNum,
          summary: doc.role,
          explanation: doc.detail,
          codePreview: trimmed,
          occurrences: findPythonTokenOccurrences(pythonCode, tok.text, () => 'Mot-clé Python', moduleFile),
          interactions: [],
          previewSelectors: [],
          matchTokens: [tok.text],
        });
        return {
          text: tok.text,
          tokenType: tok.type,
          symbolId: kwSym.id,
          lineSymbolId: lineSymId ?? kwSym.id,
        };
      }

      // 5. Python built-in function, exception, self, or common method
      if (PY_BUILTIN_DOCS[tok.text]) {
        const doc = PY_BUILTIN_DOCS[tok.text];
        const biSym = registerSymbol({
          id: `py:builtin:${tok.text}`,
          name: tok.text,
          kind: 'py-builtin',
          kindLabel: 'Outil intégré Python',
          primaryFile: 'python',
          primaryModuleFile: moduleFile,
          primaryLine: lineNum,
          summary: doc.role,
          explanation: doc.detail,
          codePreview: trimmed,
          occurrences: findPythonTokenOccurrences(pythonCode, tok.text, () => 'Appel intégré Python', moduleFile),
          interactions: [],
          previewSelectors: [],
          matchTokens: [tok.text],
        });
        return {
          text: tok.text,
          tokenType: tok.type,
          symbolId: biSym.id,
          lineSymbolId: lineSymId ?? biSym.id,
        };
      }

      // 6. String / f-string literal
      if (tok.type === 'string') {
        const isFStr =
          tok.text.startsWith('f"') ||
          tok.text.startsWith("f'") ||
          tok.text.startsWith('F"') ||
          tok.text.startsWith("F'");
        const strSym = registerSymbol({
          id: `py:lit:str:${filePrefix}${lineNum}:${sIdx}`,
          name: tok.text,
          kind: 'py-literal',
          kindLabel: isFStr ? 'f-string Python' : 'Chaîne de caractères (str)',
          primaryFile: 'python',
          primaryModuleFile: moduleFile,
          primaryLine: lineNum,
          summary: isFStr ? 'Texte formaté (f-string)' : `Texte littéral ${tok.text}`,
          explanation: isFStr
            ? 'Une f-string (f"...") remplace automatiquement chaque expression entre accolades { ... } par sa valeur réelle au moment de l’exécution.'
            : 'Chaîne de caractères (type str) écrite entre guillemets.',
          codePreview: trimmed,
          occurrences: [
            {
              file: 'python',
              moduleFile,
              line: lineNum,
              lineText: trimmed,
              role: isFStr ? 'f-string' : 'Texte Python',
            },
          ],
          interactions: [],
          previewSelectors: [],
          matchTokens: [tok.text],
        });
        return {
          text: tok.text,
          tokenType: tok.type,
          symbolId: strSym.id,
          lineSymbolId: lineSymId ?? strSym.id,
        };
      }

      // 7. Number literal
      if (tok.type === 'number') {
        const isFloat = tok.text.includes('.');
        const numSym = registerSymbol({
          id: `py:lit:num:${tok.text}`,
          name: tok.text,
          kind: 'py-literal',
          kindLabel: isFloat ? 'Décimal (float)' : 'Entier (int)',
          primaryFile: 'python',
          primaryModuleFile: moduleFile,
          primaryLine: lineNum,
          summary: `Nombre ${isFloat ? 'décimal' : 'entier'} ${tok.text}`,
          explanation: `Valeur numérique de type ${isFloat ? 'float' : 'int'} utilisée dans ce calcul ou cette affectation.`,
          codePreview: trimmed,
          occurrences: [
            { file: 'python', moduleFile, line: lineNum, lineText: trimmed, role: 'Nombre Python' },
          ],
          interactions: [],
          previewSelectors: [],
          matchTokens: [tok.text],
        });
        return {
          text: tok.text,
          tokenType: tok.type,
          symbolId: numSym.id,
          lineSymbolId: lineSymId ?? numSym.id,
        };
      }

      // 8. Operator / punctuation
      if (tok.type === 'punctuation') {
        const opDoc = PY_OPERATOR_DOCS[tok.text] ?? {
          role: `Symbole Python (${tok.text})`,
          detail: `Opérateur ou séparateur syntaxique Python (${tok.text}) utilisé dans cette expression.`,
        };
        const opSym = registerSymbol({
          id: `py:op:${tok.text}`,
          name: tok.text,
          kind: 'py-operator',
          kindLabel: 'Opérateur / Syntaxe Python',
          primaryFile: 'python',
          primaryModuleFile: moduleFile,
          primaryLine: lineNum,
          summary: opDoc.role,
          explanation: opDoc.detail,
          codePreview: trimmed,
          occurrences: [
            { file: 'python', moduleFile, line: lineNum, lineText: trimmed, role: 'Syntaxe Python' },
          ],
          interactions: [],
          previewSelectors: [],
          matchTokens: [tok.text],
        });
        return {
          text: tok.text,
          tokenType: tok.type,
          symbolId: opSym.id,
          lineSymbolId: lineSymId ?? opSym.id,
        };
      }

      // 9. Fallback identifier (might be an imported class/function from another module!)
      const isLikelyImportedClass = /^[A-Z][a-zA-Z0-9_]*$/.test(tok.text);
      const identSym = registerSymbol({
        id: isLikelyImportedClass ? `py:class:${tok.text}` : `py:ident:${tok.text}`,
        name: tok.text,
        kind: isLikelyImportedClass ? 'py-class' : 'py-variable',
        kindLabel: isLikelyImportedClass ? 'Classe Python (POO)' : 'Identifiant Python',
        primaryFile: 'python',
        primaryModuleFile: moduleFile,
        primaryLine: lineNum,
        summary: isLikelyImportedClass
          ? `Classe ou type « ${tok.text} »`
          : `Identifiant Python « ${tok.text} »`,
        explanation: isLikelyImportedClass
          ? `Classe Python « ${tok.text} » utilisée ou importée dans ${moduleFile}.`
          : `Nom, attribut ou méthode utilisé dans cette instruction Python (« ${trimmed} »).`,
        codePreview: trimmed,
        occurrences: [
          { file: 'python', moduleFile, line: lineNum, lineText: trimmed, role: 'Utilisation Python' },
        ],
        interactions: [],
        previewSelectors: [],
        matchTokens: [tok.text],
      });
      return {
        text: tok.text,
        tokenType: tok.type,
        symbolId: identSym.id,
        lineSymbolId: lineSymId ?? identSym.id,
      };
    });
  });
}
