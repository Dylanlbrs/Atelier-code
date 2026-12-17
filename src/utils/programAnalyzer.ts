import type {
  CodeFiles,
  CodeLanguage,
  CodeLineSegment,
  CodeOccurrence,
  PreviewClickedElement,
  ProgramAnalysis,
  ProgramSymbol,
} from '../types/studio';
import { tokenizeLine } from './codeRunner';
import { analyzePythonCode } from './pythonAnalyzer';

const HTML_TAG_DOCS: Record<string, { role: string; detail: string }> = {
  button: {
    role: 'Bouton interactif HTML',
    detail:
      'Déclenche une action lorsque l’utilisateur clique dessus (souvent relié à un événement JavaScript addEventListener).',
  },
  label: {
    role: 'Étiquette de champ HTML',
    detail:
      'Associe un texte descriptif à un champ de saisie grâce à l’attribut for. Cliquer sur le label active automatiquement le champ lié.',
  },
  input: {
    role: 'Champ de saisie HTML',
    detail:
      'Permet à l’utilisateur de saisir du texte, un nombre ou une valeur réactive lue ensuite par JavaScript (.value).',
  },
  form: {
    role: 'Formulaire HTML',
    detail:
      'Regroupe des champs et un bouton d’envoi pour capter la validation utilisateur via l’événement submit.',
  },
  h1: {
    role: 'Titre principal HTML',
    detail:
      'Définit le titre de plus haut niveau du document ou du composant pour structurer la lecture.',
  },
  h2: {
    role: 'Sous-titre de section HTML',
    detail:
      'Organise les grandes sections ou fenêtres de l’interface sous le titre principal.',
  },
  h3: {
    role: 'Titre de sous-section HTML',
    detail: 'Hiérarchise un bloc secondaire à l’intérieur d’une section.',
  },
  p: {
    role: 'Paragraphe de texte HTML',
    detail:
      'Affiche un bloc de texte courant. Peut être mis à jour dynamiquement par JavaScript via textContent.',
  },
  div: {
    role: 'Conteneur générique HTML',
    detail:
      'Regroupe plusieurs éléments ensemble afin de les styliser en CSS (carte, fenêtre, grille) ou les afficher/masquer.',
  },
  section: {
    role: 'Section thématique HTML',
    detail: 'Regroupe logiquement une partie fonctionnelle de la page.',
  },
  header: {
    role: 'En-tête HTML',
    detail: 'Contient le titre ou les actions principales du haut de la page.',
  },
  ul: {
    role: 'Liste à puces HTML',
    detail:
      'Contient une collection d’éléments <li> souvent ajoutés dynamiquement par JavaScript.',
  },
  li: {
    role: 'Élément de liste HTML',
    detail: 'Représente une ligne individuelle à l’intérieur d’une liste <ul> ou <ol>.',
  },
  span: {
    role: 'Texte en ligne HTML',
    detail:
      'Cible une portion précise de texte (par exemple une valeur numérique ou un compteur) sans créer de retour à la ligne.',
  },
  strong: {
    role: 'Mise en valeur forte HTML',
    detail:
      'Affiche une information importante (souvent un résultat ou compteur dynamique) en gras.',
  },
  a: {
    role: 'Lien hypertexte HTML',
    detail: 'Permet de naviguer vers une adresse ou une section via l’attribut href.',
  },
};

const VOID_HTML_TAGS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);

const CSS_PROPERTY_DOCS: Record<string, { role: string; detail: string }> = {
  display: {
    role: 'Mode d’affichage CSS',
    detail:
      'Définit comment l’élément se comporte et organise ses enfants (block, flex pour aligner facilement, none pour masquer).',
  },
  'flex-direction': {
    role: 'Orientation Flexbox',
    detail: 'Choisit si les éléments d’un conteneur flex s’alignent en ligne (row) ou en colonne (column).',
  },
  'align-items': {
    role: 'Alignement vertical/croisé Flexbox',
    detail: 'Aligne les enfants sur l’axe secondaire (ex. center pour centrer verticalement).',
  },
  'justify-content': {
    role: 'Répartition principale Flexbox',
    detail: 'Contrôle l’espacement des enfants le long de l’axe principal (center, space-between…).',
  },
  flex: {
    role: 'Croissance flexible Flexbox',
    detail: 'Permet à un élément (comme un champ texte) d’occuper tout l’espace disponible.',
  },
  gap: {
    role: 'Espacement entre éléments',
    detail: 'Ajoute automatiquement un espace régulier entre les enfants d’un conteneur flex ou grid.',
  },
  padding: {
    role: 'Marge intérieure CSS',
    detail: 'Crée de l’espace entre le contenu d’un élément et sa bordure.',
  },
  'padding-left': {
    role: 'Marge intérieure gauche',
    detail: 'Ajoute un retrait intérieur sur le côté gauche (utile pour les listes à puces).',
  },
  margin: {
    role: 'Marge extérieure CSS',
    detail: 'Définit l’espace libre autour de l’élément par rapport à ses voisins.',
  },
  'margin-top': {
    role: 'Marge extérieure haute',
    detail: 'Ajoute de l’espace au-dessus de l’élément.',
  },
  'margin-bottom': {
    role: 'Marge extérieure basse',
    detail: 'Ajoute de l’espace sous l’élément pour aérer la mise en page.',
  },
  border: {
    role: 'Bordure CSS',
    detail: 'Trace un contour autour de l’élément (épaisseur, style, couleur) ou le supprime avec none.',
  },
  'border-radius': {
    role: 'Arrondi des angles',
    detail: 'Adoucit les coins d’un bouton, d’une carte ou d’une fenêtre en pixels ou pourcentage.',
  },
  background: {
    role: 'Arrière-plan CSS',
    detail: 'Définit la couleur ou le fond derrière le contenu de l’élément.',
  },
  color: {
    role: 'Couleur du texte',
    detail: 'Définit la couleur des caractères affichés à l’intérieur de l’élément.',
  },
  'font-size': {
    role: 'Taille de police',
    detail: 'Contrôle la hauteur des lettres (ex. 20px pour un titre, 13px pour une étiquette).',
  },
  'font-weight': {
    role: 'Graisse du texte',
    detail: 'Rend le texte plus épais (ex. 600 pour semi-gras) afin de hiérarchiser l’interface.',
  },
  'line-height': {
    role: 'Hauteur de ligne',
    detail: 'Règle l’interligne vertical entre les lignes de texte pour améliorer la lisibilité.',
  },
  width: {
    role: 'Largeur de l’élément',
    detail: 'Fixe la largeur occupée (ex. 100% pour remplir le conteneur parent).',
  },
  'max-width': {
    role: 'Largeur maximale',
    detail: 'Empêche un bloc ou une fenêtre de dépasser une largeur limite sur grands écrans.',
  },
  position: {
    role: 'Positionnement CSS',
    detail: 'Permet de placer un élément hors du flux normal (ex. fixed pour superposer une fenêtre).',
  },
  inset: {
    role: 'Décalage sur les 4 bords',
    detail: 'Raccourci pour top/right/bottom/left : avec inset: 0 et position: fixed, la fenêtre couvre tout l’écran.',
  },
  cursor: {
    role: 'Forme du curseur',
    detail: 'Affiche par exemple une main (pointer) au survol d’un bouton cliquable.',
  },
};

const JS_KEYWORD_DOCS: Record<string, { role: string; detail: string }> = {
  const: {
    role: 'Déclaration de constante',
    detail: 'Crée une référence qui ne peut pas être réassignée ensuite (idéal pour les éléments HTML ou valeurs fixes).',
  },
  let: {
    role: 'Déclaration de variable modifiable',
    detail: 'Crée une variable dont la valeur pourra changer au fil du programme (ex. un compteur ou un indice de boucle).',
  },
  var: {
    role: 'Ancienne déclaration de variable',
    detail: 'Déclare une variable JavaScript (aujourd’hui on préfère let ou const).',
  },
  function: {
    role: 'Mot-clé de fonction',
    detail: 'Définit un bloc d’instructions nommé et réutilisable que l’on peut appeler plusieurs fois ou relier à un événement.',
  },
  return: {
    role: 'Renvoi de résultat',
    detail: 'Interrompt immédiatement la fonction en cours et renvoie une valeur à l’endroit où la fonction a été appelée.',
  },
  if: {
    role: 'Condition logique',
    detail: 'Exécute le bloc d’instructions uniquement si la condition entre parenthèses est vraie.',
  },
  else: {
    role: 'Branche alternative',
    detail: 'Exécute ce bloc lorsque la condition du if précédent est fausse.',
  },
  for: {
    role: 'Boucle répétitive',
    detail: 'Répète automatiquement un bloc d’instructions tant qu’une condition reste vraie (parcours de liste, compteur…).',
  },
  while: {
    role: 'Boucle conditionnelle',
    detail: 'Répète un bloc d’instructions tant que la condition indiquée reste vraie.',
  },
  true: {
    role: 'Booléen vrai',
    detail: 'Représente une valeur logique vraie.',
  },
  false: {
    role: 'Booléen faux',
    detail: 'Représente une valeur logique fausse.',
  },
  null: {
    role: 'Absence volontaire de valeur',
    detail: 'Indique qu’aucun objet ou élément n’est présent.',
  },
  undefined: {
    role: 'Valeur non définie',
    detail: 'Signale qu’une variable ou propriété n’a pas encore reçu de valeur.',
  },
};

const JS_API_DOCS: Record<string, { role: string; detail: string }> = {
  document: {
    role: 'Objet global DOM (document)',
    detail: 'Représente toute la page HTML chargée dans le navigateur et permet d’y lire, modifier ou créer des éléments.',
  },
  getElementById: {
    role: 'Sélecteur DOM par identifiant',
    detail: 'Recherche et renvoie l’élément HTML unique dont l’attribut id correspond au texte demandé.',
  },
  querySelector: {
    role: 'Sélecteur DOM CSS',
    detail: 'Renvoie le premier élément HTML correspondant à un sélecteur CSS (.classe, #id, balise).',
  },
  querySelectorAll: {
    role: 'Sélecteur DOM multiple',
    detail: 'Renvoie la liste de tous les éléments HTML correspondant au sélecteur CSS.',
  },
  createElement: {
    role: 'Création dynamique de balise HTML',
    detail: 'Fabrique en mémoire un nouvel élément HTML (ex. <li>) prêt à être inséré dans la page.',
  },
  appendChild: {
    role: 'Insertion dans le DOM',
    detail: 'Ajoute un élément enfant à la fin d’un conteneur HTML existant (ex. ajouter une tâche dans une liste).',
  },
  addEventListener: {
    role: 'Abonnement à un événement',
    detail: 'Surveille une action utilisateur (click, input, submit…) sur un élément et déclenche une fonction en réaction.',
  },
  preventDefault: {
    role: 'Blocage du comportement par défaut',
    detail: 'Empêche l’action automatique du navigateur (par exemple, éviter qu’un formulaire ne recharge toute la page).',
  },
  classList: {
    role: 'Gestionnaire des classes CSS',
    detail: 'Donne accès aux méthodes .add(), .remove() et .toggle() pour modifier l’apparence ou la visibilité d’un élément.',
  },
  add: {
    role: 'Ajout d’une classe CSS',
    detail: 'Ajoute une classe CSS sur l’élément (ex. ajouter "cachee" pour masquer la fenêtre).',
  },
  remove: {
    role: 'Suppression d’une classe CSS',
    detail: 'Retire une classe CSS de l’élément (ex. retirer "cachee" pour afficher la fenêtre).',
  },
  toggle: {
    role: 'Bascule de classe CSS',
    detail: 'Ajoute la classe si elle est absente, ou la retire si elle est déjà présente.',
  },
  textContent: {
    role: 'Contenu textuel d’un élément',
    detail: 'Lit ou remplace le texte affiché à l’intérieur d’une balise HTML sans interpréter de balises.',
  },
  innerHTML: {
    role: 'Contenu HTML interne',
    detail: 'Lit ou remplace le code HTML situé à l’intérieur d’un élément.',
  },
  value: {
    role: 'Valeur actuelle d’un champ',
    detail: 'Lit ce que l’utilisateur a saisi dans un <input> ou modifie sa valeur.',
  },
  trim: {
    role: 'Nettoyage des espaces',
    detail: 'Supprime les espaces inutiles au début et à la fin d’une chaîne de texte.',
  },
  toFixed: {
    role: 'Formatage décimal',
    detail: 'Formate un nombre avec un nombre fixe de chiffres après la virgule (ex. 2 décimales pour un prix).',
  },
  length: {
    role: 'Longueur d’un tableau ou texte',
    detail: 'Indique combien d’éléments contient un tableau ou combien de caractères contient une chaîne.',
  },
  console: {
    role: 'Objet de journalisation',
    detail: 'Permet d’afficher des messages, variables ou diagnostics dans la console sous le programme.',
  },
  log: {
    role: 'Affichage dans la console',
    detail: 'Écrit une information dans la console pour vérifier ce que fait le programme à cet instant.',
  },
  afficher: {
    role: 'Fonction raccourcie d’affichage',
    detail: 'Affiche directement une valeur dans la zone de sortie de l’atelier.',
  },
  Number: {
    role: 'Conversion en nombre',
    detail: 'Transforme un texte (comme la valeur d’un champ) en véritable nombre pour pouvoir calculer avec.',
  },
  String: {
    role: 'Conversion en texte',
    detail: 'Transforme une valeur en chaîne de caractères.',
  },
  Math: {
    role: 'Boîte à outils mathématique',
    detail: 'Regroupe des calculs courants (Math.round, Math.random, Math.max…).',
  },
};

const HTML_ATTR_DOCS: Record<string, { role: string; detail: string }> = {
  id: {
    role: 'Attribut HTML d’identifiant unique',
    detail:
      'Attribue un nom unique à cette balise dans toute la page afin de la cibler directement en CSS (#id) ou en JavaScript (document.getElementById).',
  },
  class: {
    role: 'Attribut HTML de classe CSS',
    detail:
      'Associe une ou plusieurs classes à cette balise pour lui appliquer des styles CSS (.classe) ou les modifier dynamiquement avec classList.',
  },
  for: {
    role: 'Attribut HTML de liaison (<label>)',
    detail:
      'Relie cette étiquette au champ de formulaire dont l’attribut id est identique : cliquer sur le texte active automatiquement le champ.',
  },
  type: {
    role: 'Attribut HTML de type de champ/bouton',
    detail:
      'Indique au navigateur comment se comporte l’élément (ex. text, number, email, checkbox, button ou submit).',
  },
  value: {
    role: 'Attribut HTML de valeur initiale',
    detail:
      'Définit la valeur affichée par défaut dans un champ ou portée par un élément au chargement de la page.',
  },
  placeholder: {
    role: 'Attribut HTML d’indice visuel',
    detail:
      'Affiche un texte indicatif grisé à l’intérieur d’un champ vide avant que l’utilisateur ne saisisse quelque chose.',
  },
  href: {
    role: 'Attribut HTML d’adresse cible',
    detail:
      'Indique l’URL ou l’ancre (#section) vers laquelle pointe un lien hypertexte <a>.',
  },
  src: {
    role: 'Attribut HTML de source média',
    detail: 'Indique le chemin ou l’adresse de la ressource (image, script, vidéo) à charger.',
  },
  alt: {
    role: 'Attribut HTML de texte alternatif',
    detail:
      'Fournit une description textuelle d’une image pour l’accessibilité et lorsque l’image ne peut pas s’afficher.',
  },
  name: {
    role: 'Attribut HTML de nom de champ',
    detail: 'Identifie la donnée envoyée par ce champ dans un formulaire.',
  },
  min: {
    role: 'Attribut HTML de valeur minimale',
    detail: 'Fixe la plus petite valeur autorisée dans un champ numérique.',
  },
  max: {
    role: 'Attribut HTML de valeur maximale',
    detail: 'Fixe la plus grande valeur autorisée dans un champ numérique.',
  },
  step: {
    role: 'Attribut HTML de pas d’incrément',
    detail: 'Définit de combien augmente ou diminue la valeur d’un champ numérique.',
  },
};

const JS_OPERATOR_DOCS: Record<string, { role: string; detail: string }> = {
  '=': {
    role: 'Opérateur d’affectation (=)',
    detail:
      'Enregistre la valeur calculée à droite dans la variable ou la propriété située à gauche.',
  },
  '+': {
    role: 'Opérateur d’addition / concaténation (+)',
    detail:
      'Additionne deux nombres ou assemble plusieurs chaînes de texte bout à bout.',
  },
  '-': {
    role: 'Opérateur de soustraction (-)',
    detail: 'Soustrait le nombre de droite à celui de gauche.',
  },
  '*': {
    role: 'Opérateur de multiplication (*)',
    detail: 'Multiplie deux valeurs numériques ensemble.',
  },
  '/': {
    role: 'Opérateur de division (/)',
    detail: 'Divise la valeur de gauche par celle de droite.',
  },
  '===': {
    role: 'Comparaison d’égalité stricte (===)',
    detail:
      'Vérifie si deux valeurs sont exactement identiques (même valeur et même type) et renvoie true ou false.',
  },
  '!==': {
    role: 'Comparaison de différence stricte (!==)',
    detail: 'Vérifie si deux valeurs sont différentes (en valeur ou en type).',
  },
  '!': {
    role: 'Négation logique (!)',
    detail: 'Inverse un booléen : transforme vrai en faux et faux en vrai.',
  },
  '<': {
    role: 'Comparaison inférieur à (<)',
    detail: 'Vérifie si la valeur de gauche est strictement plus petite que celle de droite.',
  },
  '>': {
    role: 'Comparaison supérieur à (>)',
    detail: 'Vérifie si la valeur de gauche est strictement plus grande que celle de droite.',
  },
  '.': {
    role: 'Opérateur d’accès membre (.)',
    detail:
      'Permet d’accéder à une propriété ou une méthode appartenant à un objet (ex. document.getElementById ou champ.value).',
  },
  '(': {
    role: 'Parenthèse ouvrante (',
    detail:
      'Ouvre la liste des arguments passés à une fonction, une condition (if) ou regroupe une expression.',
  },
  ')': {
    role: 'Parenthèse fermante )',
    detail: 'Ferme la liste des arguments d’un appel de fonction ou d’une condition.',
  },
  '{': {
    role: 'Accolade ouvrante {',
    detail:
      'Démarre un bloc d’instructions (corps d’une fonction, d’un if, d’une boucle ou d’un objet).',
  },
  '}': {
    role: 'Accolade fermante }',
    detail: 'Termine le bloc d’instructions commencé par l’accolade ouvrante correspondante.',
  },
  '[': {
    role: 'Crochet ouvrant [',
    detail: 'Ouvre un tableau (liste de valeurs) ou l’accès à un élément par son index.',
  },
  ']': {
    role: 'Crochet fermant ]',
    detail: 'Ferme la définition d’un tableau ou l’accès par index.',
  },
  ',': {
    role: 'Séparateur virgule (,)',
    detail: 'Sépare plusieurs arguments passés à une fonction ou plusieurs éléments d’un tableau.',
  },
  ';': {
    role: 'Point-virgule de fin d’instruction (;)',
    detail: 'Marque la fin d’une instruction JavaScript.',
  },
  ':': {
    role: 'Deux-points (:)',
    detail: 'Associe une clé à sa valeur dans un objet ou introduit une branche d’expression.',
  },
};

function describeCssValue(val: string): { role: string; detail: string } {
  const trimmed = val.trim();
  if (/^#[0-9a-fA-F]{3,8}$/.test(trimmed)) {
    return {
      role: `Couleur hexadécimale CSS (${trimmed})`,
      detail: `Code couleur RGB hexadécimal utilisé pour colorer le texte, le fond ou la bordure.`,
    };
  }
  if (/^-?\d+(\.\d+)?px$/.test(trimmed)) {
    return {
      role: `Dimension CSS en pixels (${trimmed})`,
      detail: `Mesure fixe exprimée en pixels (${trimmed}) pour régler une taille, un espacement ou un arrondi.`,
    };
  }
  if (/^-?\d+(\.\d+)?(rem|em|%|vh|vw)$/.test(trimmed)) {
    return {
      role: `Dimension CSS relative (${trimmed})`,
      detail: `Valeur dimensionnelle relative (${trimmed}) qui s’adapte à la taille du parent, du texte ou de l’écran.`,
    };
  }
  return {
    role: `Valeur CSS « ${trimmed} »`,
    detail: `Paramètre attribué à la propriété CSS de cette ligne pour ajuster l’apparence ou le comportement visuel.`,
  };
}

function describeJsStatementLine(
  lineText: string,
  fnName?: string
): { summary: string; explanation: string } {
  const trimmed = lineText.trim();
  if (trimmed === '}' || trimmed === '});' || trimmed === '};') {
    return {
      summary: fnName ? `Fin du bloc ${fnName}()` : 'Fin de bloc JavaScript',
      explanation: fnName
        ? `Cette ligne referme le bloc d’instructions de la fonction ${fnName}().`
        : 'Cette accolade fermante termine le bloc d’instructions commencé plus haut.',
    };
  }
  if (trimmed.startsWith('console.log')) {
    return {
      summary: 'Affiche un message dans la console',
      explanation: `Cette instruction exécute console.log() pour afficher une trace ou la valeur d’une variable dans la console sous le programme (${trimmed}).`,
    };
  }
  const classListMatch = trimmed.match(/([a-zA-Z_$][a-zA-Z0-9_$]*)\.classList\.(add|remove|toggle)\(([^)]+)\)/);
  if (classListMatch) {
    const actionLabel =
      classListMatch[2] === 'add'
        ? 'ajoute'
        : classListMatch[2] === 'remove'
        ? 'retire'
        : 'bascule';
    return {
      summary: `${actionLabel === 'ajoute' ? 'Ajoute' : actionLabel === 'retire' ? 'Retire' : 'Bascule'} une classe CSS sur « ${classListMatch[1]} »`,
      explanation: `Cette instruction ${actionLabel} la classe ${classListMatch[3]} sur l’élément ${classListMatch[1]} afin de modifier son apparence ou sa visibilité.`,
    };
  }
  const textUpdateMatch = trimmed.match(/([a-zA-Z_$][a-zA-Z0-9_$]*)\.(textContent|innerText|innerHTML)\s*=\s*(.+);?$/);
  if (textUpdateMatch) {
    return {
      summary: `Met à jour le contenu affiché de « ${textUpdateMatch[1]} »`,
      explanation: `Cette ligne remplace le contenu (${textUpdateMatch[2]}) de l’élément HTML relié à « ${textUpdateMatch[1]} » par ${textUpdateMatch[3].replace(/;$/, '')}.`,
    };
  }
  const assignMatch = trimmed.match(/^([a-zA-Z_$][a-zA-Z0-9_$]*)\s*=\s*(.+?);?$/);
  if (assignMatch) {
    return {
      summary: `Met à jour la variable « ${assignMatch[1]} »`,
      explanation: `Cette ligne calcule « ${assignMatch[2]} » et enregistre le nouveau résultat dans la variable « ${assignMatch[1]} ».`,
    };
  }
  if (trimmed.startsWith('if')) {
    return {
      summary: 'Condition logique (if)',
      explanation: `Cette ligne teste une condition entre parenthèses avant d’exécuter le bloc suivant : ${trimmed}.`,
    };
  }
  if (trimmed.startsWith('return')) {
    return {
      summary: 'Renvoie le résultat de la fonction',
      explanation: `Cette ligne interrompt la fonction et retourne la valeur indiquée : ${trimmed}.`,
    };
  }
  return {
    summary: `Instruction JavaScript : ${trimmed.slice(0, 48)}`,
    explanation: `Cette ligne exécute l’instruction « ${trimmed} »${fnName ? ` à l’intérieur de ${fnName}()` : ''}.`,
  };
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

interface ParsedHtmlTag {
  tagName: string;
  id?: string;
  classes: string[];
  forAttr?: string;
  line: number;
  startCol: number;
  endCol: number;
  isSelfClosing: boolean;
  lineText: string;
  rawTag: string;
  innerText?: string;
  symbolId: string;
}

interface ParsedCssRule {
  selector: string;
  line: number;
  endLine: number;
  lineText: string;
  properties: string[];
}

interface ParsedJsVar {
  id: string;
  name: string;
  line: number;
  lineText: string;
  kind: 'const' | 'let' | 'var' | 'param';
  domTargetId?: string;
  domTargetSelector?: string;
  initialExpr: string;
  scopeStart?: number;
  scopeEnd?: number;
  parentFnName?: string;
}

interface ParsedJsFn {
  name: string;
  params: string[];
  line: number;
  endLine: number;
  lineText: string;
  body: string;
}

interface ParsedJsEvent {
  targetVar: string;
  eventType: string;
  handlerName?: string;
  line: number;
  endLine: number;
  lineText: string;
  inlineBody?: string;
}

function summarizeCssProps(props: string[]): string {
  const names = props
    .map((p) => p.split(':')[0]?.trim())
    .filter(Boolean)
    .slice(0, 4);
  if (names.length === 0) return 'Définit l’apparence visuelle de cet élément.';
  const hints: string[] = [];
  if (names.some((n) => n.startsWith('display'))) hints.push('la disposition');
  if (names.some((n) => n.startsWith('background') || n === 'color'))
    hints.push('les couleurs');
  if (names.some((n) => n.startsWith('padding') || n.startsWith('margin')))
    hints.push('les espacements');
  if (names.some((n) => n.startsWith('border'))) hints.push('les bordures/arrondis');
  if (names.some((n) => n === 'position' || n === 'inset'))
    hints.push('le positionnement (ex. fenêtre superposée)');
  return hints.length > 0
    ? `Règle CSS qui contrôle ${hints.join(', ')} (${names.join(', ')}).`
    : `Règle CSS appliquant les propriétés : ${names.join(', ')}.`;
}

function parseHtmlTags(html: string): ParsedHtmlTag[] {
  const lines = html.split('\n');
  const results: ParsedHtmlTag[] = [];

  lines.forEach((lineText, idx) => {
    const lineNum = idx + 1;
    const tagRegex = /<([a-zA-Z][a-zA-Z0-9-]*)([^>]*)>/g;
    let m: RegExpExecArray | null;
    while ((m = tagRegex.exec(lineText)) !== null) {
      const tagName = m[1].toLowerCase();
      const attrs = m[2] || '';
      const idMatch = attrs.match(/\bid\s*=\s*["']([^"']+)["']/i);
      const classMatch = attrs.match(/\bclass\s*=\s*["']([^"']+)["']/i);
      const forMatch = attrs.match(/\bfor\s*=\s*["']([^"']+)["']/i);

      const id = idMatch ? idMatch[1].trim() : undefined;
      const isSelfClosing = m[0].endsWith('/>') || VOID_HTML_TAGS.has(tagName);
      const after = lineText.slice(m.index + m[0].length);
      const innerMatch = after.match(/^([^<]{1,60})<\//);
      const symIdx = results.length;
      const symbolId = id ? `html:id:${id}` : `html:tag:${tagName}:${lineNum}:${symIdx}`;

      results.push({
        tagName,
        id,
        classes: classMatch ? classMatch[1].trim().split(/\s+/).filter(Boolean) : [],
        forAttr: forMatch ? forMatch[1].trim() : undefined,
        line: lineNum,
        startCol: m.index,
        endCol: m.index + m[0].length,
        isSelfClosing,
        lineText: lineText.trim(),
        rawTag: m[0],
        innerText: innerMatch ? innerMatch[1].trim() : undefined,
        symbolId,
      });
    }
  });

  return results;
}

function parseCssRules(css: string): ParsedCssRule[] {
  const lines = css.split('\n');
  const results: ParsedCssRule[] = [];

  for (let idx = 0; idx < lines.length; idx++) {
    const trimmed = lines[idx].trim();
    if (!trimmed || trimmed.startsWith('/*') || trimmed.startsWith('*')) continue;
    const openIdx = trimmed.indexOf('{');
    if (openIdx <= 0) continue;

    const selector = trimmed.slice(0, openIdx).trim();
    const props: string[] = [];
    let endLine = idx + 1;

    const restOnSameLine = trimmed.slice(openIdx + 1);
    if (restOnSameLine.includes('}')) {
      const inside = restOnSameLine.split('}')[0];
      inside
        .split(';')
        .map((s) => s.trim())
        .filter((s) => s.includes(':'))
        .forEach((p) => props.push(p));
      endLine = idx + 1;
    } else {
      for (let j = idx + 1; j < lines.length; j++) {
        const sub = lines[j].trim();
        if (sub.includes('}')) {
          endLine = j + 1;
          break;
        }
        if (sub.includes(':')) props.push(sub.replace(/;$/, ''));
        endLine = j + 1;
      }
    }

    results.push({
      selector,
      line: idx + 1,
      endLine,
      lineText: trimmed,
      properties: props,
    });
  }

  return results;
}

function extractBraceSpan(
  lines: string[],
  startIdx: number
): { body: string; endLine: number } {
  let depth = 0;
  let started = false;
  const collected: string[] = [];
  let endLine = startIdx + 1;

  for (let i = startIdx; i < lines.length && i < startIdx + 80; i++) {
    const line = lines[i];
    collected.push(line);
    for (const ch of line) {
      if (ch === '{') {
        depth++;
        started = true;
      } else if (ch === '}') {
        depth--;
      }
    }
    endLine = i + 1;
    if (started && depth <= 0) break;
  }

  return { body: collected.join('\n'), endLine };
}

function parseJsEntities(js: string): {
  vars: ParsedJsVar[];
  fns: ParsedJsFn[];
  events: ParsedJsEvent[];
} {
  const lines = js.split('\n');
  const vars: ParsedJsVar[] = [];
  const fns: ParsedJsFn[] = [];
  const events: ParsedJsEvent[] = [];

  lines.forEach((rawLine, idx) => {
    const lineText = rawLine.trim();
    const lineNum = idx + 1;
    if (!lineText || lineText.startsWith('//')) return;

    // Function declaration: function foo(a, b) {
    const fnMatch = lineText.match(/^function\s+([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\(([^)]*)\)/);
    if (fnMatch) {
      const params = fnMatch[2]
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean);
      const span = extractBraceSpan(lines, idx);
      fns.push({
        name: fnMatch[1],
        params,
        line: lineNum,
        endLine: span.endLine,
        lineText,
        body: span.body,
      });
      params.forEach((pName) => {
        vars.push({
          id: `js:param:${fnMatch[1]}:${pName}`,
          name: pName,
          kind: 'param',
          line: lineNum,
          lineText,
          initialExpr: `paramètre de ${fnMatch[1]}()`,
          scopeStart: lineNum,
          scopeEnd: span.endLine,
          parentFnName: fnMatch[1],
        });
      });
      return;
    }

    // Arrow function assigned to const/let: const foo = (a) => {
    const arrowMatch = lineText.match(
      /^(const|let|var)\s+([a-zA-Z_$][a-zA-Z0-9_$]*)\s*=\s*(?:\(([^)]*)\)|([a-zA-Z_$][a-zA-Z0-9_$]*))\s*=>/
    );
    if (arrowMatch) {
      const paramsRaw = arrowMatch[3] ?? arrowMatch[4] ?? '';
      const params = paramsRaw
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean);
      const span = extractBraceSpan(lines, idx);
      fns.push({
        name: arrowMatch[2],
        params,
        line: lineNum,
        endLine: span.endLine,
        lineText,
        body: span.body,
      });
      params.forEach((pName) => {
        vars.push({
          id: `js:param:${arrowMatch[2]}:${pName}`,
          name: pName,
          kind: 'param',
          line: lineNum,
          lineText,
          initialExpr: `paramètre de ${arrowMatch[2]}()`,
          scopeStart: lineNum,
          scopeEnd: span.endLine,
          parentFnName: arrowMatch[2],
        });
      });
      return;
    }

    // Loop variable inside for (let i = 0; ...) or for (const item of ...)
    const forVarMatch = lineText.match(
      /^for\s*\(\s*(const|let|var)\s+([a-zA-Z_$][a-zA-Z0-9_$]*)\s*(?:=\s*([^;]+)|of\s+([^)]+)|in\s+([^)]+))/
    );
    if (forVarMatch) {
      const span = extractBraceSpan(lines, idx);
      const loopVarName = forVarMatch[2];
      vars.push({
        id: `js:loop:${lineNum}:${loopVarName}`,
        name: loopVarName,
        kind: forVarMatch[1] as 'const' | 'let' | 'var',
        line: lineNum,
        lineText,
        initialExpr: (forVarMatch[3] || forVarMatch[4] || forVarMatch[5] || 'boucle').trim(),
        scopeStart: lineNum,
        scopeEnd: span.endLine,
      });
      return;
    }

    // Variable declaration: const/let/var x = ...
    const varMatch = lineText.match(
      /^(const|let|var)\s+([a-zA-Z_$][a-zA-Z0-9_$]*)\s*=\s*(.+?);?$/
    );
    if (varMatch) {
      const expr = varMatch[3].trim();
      const getByIdMatch = expr.match(/document\.getElementById\s*\(\s*["']([^"']+)["']\s*\)/);
      const queryMatch = expr.match(/document\.querySelector(?:All)?\s*\(\s*["']([^"']+)["']\s*\)/);
      vars.push({
        id: `js:var:${varMatch[2]}`,
        kind: varMatch[1] as 'const' | 'let' | 'var',
        name: varMatch[2],
        line: lineNum,
        lineText,
        domTargetId: getByIdMatch ? getByIdMatch[1] : undefined,
        domTargetSelector: queryMatch ? queryMatch[1] : undefined,
        initialExpr: expr,
      });
    }

    // Event listener: target.addEventListener("click", handler)
    const evMatch = lineText.match(
      /([a-zA-Z_$][a-zA-Z0-9_$]*)\.addEventListener\s*\(\s*["']([^"']+)["']\s*,\s*([^)]+)/
    );
    if (evMatch) {
      const targetVar = evMatch[1];
      const eventType = evMatch[2];
      const secondArg = evMatch[3].trim();
      const namedHandler = secondArg.match(/^([a-zA-Z_$][a-zA-Z0-9_$]*)\s*$/);
      const span = namedHandler ? { body: '', endLine: lineNum } : extractBraceSpan(lines, idx);
      events.push({
        targetVar,
        eventType,
        handlerName: namedHandler ? namedHandler[1] : undefined,
        line: lineNum,
        endLine: span.endLine,
        lineText,
        inlineBody: namedHandler ? undefined : span.body,
      });
    }
  });

  return { vars, fns, events };
}

function findLineOccurrences(
  code: string,
  file: CodeLanguage,
  regex: RegExp,
  roleResolver: (lineText: string, lineNum: number) => string,
  lineFilter?: (lineNum: number) => boolean
): CodeOccurrence[] {
  const lines = code.split('\n');
  const occurrences: CodeOccurrence[] = [];
  lines.forEach((raw, idx) => {
    const lineNum = idx + 1;
    if (lineFilter && !lineFilter(lineNum)) return;
    const lineText = raw.trim();
    if (!lineText || lineText.startsWith('//') || lineText.startsWith('/*') || lineText.startsWith('*')) return;
    regex.lastIndex = 0;
    if (regex.test(raw)) {
      occurrences.push({
        file,
        line: lineNum,
        lineText,
        role: roleResolver(lineText, lineNum),
      });
    }
  });
  return occurrences;
}

function findJsTokenOccurrences(
  code: string,
  targetText: string,
  roleResolver: (lineText: string, lineNum: number) => string,
  lineFilter?: (lineNum: number) => boolean,
  allowedTypes?: SyntaxTokenType[]
): CodeOccurrence[] {
  const lines = code.split('\n');
  const occurrences: CodeOccurrence[] = [];
  lines.forEach((raw, idx) => {
    const lineNum = idx + 1;
    if (lineFilter && !lineFilter(lineNum)) return;
    const lineText = raw.trim();
    if (!lineText || lineText.startsWith('//') || lineText.startsWith('/*') || lineText.startsWith('*')) return;
    const tokens = tokenizeLine(raw, 'js');
    const matched = tokens.some(
      (tok) =>
        tok.type !== 'comment' &&
        tok.type !== 'string' &&
        tok.text === targetText &&
        (!allowedTypes || allowedTypes.includes(tok.type))
    );
    if (matched) {
      occurrences.push({
        file: 'js',
        line: lineNum,
        lineText,
        role: roleResolver(lineText, lineNum),
      });
    }
  });
  return occurrences;
}

type SyntaxTokenType = CodeLineSegment['tokenType'];

/**
 * Analyzes HTML, CSS, and JS files into clickable pedagogical symbols with
 * occurrences, cross-file interactions, and per-line clickable segments.
 */
export function analyzeProgram(files: CodeFiles): ProgramAnalysis {
  const htmlTags = parseHtmlTags(files.html || '');
  const cssRules = parseCssRules(files.css || '');
  const { vars, fns, events } = parseJsEntities(files.js || '');

  const symbols: ProgramSymbol[] = [];

  // 1. Build HTML Element Symbols
  htmlTags.forEach((tag) => {
    const isLabel = tag.tagName === 'label';
    const doc = HTML_TAG_DOCS[tag.tagName] ?? {
      role: `Élément HTML <${tag.tagName}>`,
      detail: `Balise HTML <${tag.tagName}> structurant une partie de l’interface.`,
    };

    const displayName = tag.id
      ? `<${tag.tagName} id="${tag.id}">`
      : tag.classes.length > 0
      ? `<${tag.tagName} class="${tag.classes[0]}">`
      : tag.innerText
      ? `<${tag.tagName}> (${tag.innerText.slice(0, 22)})`
      : `<${tag.tagName}>`;

    const occurrences: CodeOccurrence[] = [
      {
        file: 'html',
        line: tag.line,
        lineText: tag.lineText,
        role: 'Déclaration dans le HTML',
      },
    ];

    if (tag.id) {
      const idRegex = new RegExp(`(#${escapeRegExp(tag.id)}\\b|["']${escapeRegExp(tag.id)}["'])`);
      occurrences.push(
        ...findLineOccurrences('' + files.css, 'css', idRegex, () => 'Sélecteur CSS par identifiant'),
        ...findLineOccurrences('' + files.js, 'js', idRegex, () => 'Ciblé en JavaScript')
      );
    }

    tag.classes.forEach((cls) => {
      const clsRegex = new RegExp(`\\.${escapeRegExp(cls)}(?![a-zA-Z0-9_-])`);
      occurrences.push(
        ...findLineOccurrences(files.css, 'css', clsRegex, () => `Style CSS .${cls}`),
        ...findLineOccurrences(files.js, 'js', clsRegex, () => `Sélection JS .${cls}`)
      );
    });

    const previewSelectors: string[] = [];
    if (tag.id) {
      previewSelectors.push(`#${tag.id}`);
    } else if (tag.classes.length > 0) {
      previewSelectors.push(`.${tag.classes.join('.')}`);
    } else {
      previewSelectors.push(tag.tagName);
    }

    const matchTokens = [`<${tag.tagName}`];
    if (tag.id) matchTokens.push(`"${tag.id}"`, `'${tag.id}'`, `#${tag.id}`);
    tag.classes.forEach((c) => matchTokens.push(`.${c}`, c));

    symbols.push({
      id: tag.symbolId,
      name: displayName,
      kind: isLabel ? 'html-label' : 'html-element',
      kindLabel: isLabel ? 'Label HTML' : 'Élément HTML',
      primaryFile: 'html',
      primaryLine: tag.line,
      summary: doc.role,
      explanation:
        isLabel && tag.forAttr
          ? `${doc.detail} Ici, il est relié au champ #${tag.forAttr}.`
          : tag.id
          ? `${doc.detail} Son identifiant unique #${tag.id} permet de le cibler directement en CSS et JavaScript.`
          : doc.detail,
      codePreview: tag.lineText,
      occurrences,
      interactions: [],
      previewSelectors,
      matchTokens,
    });
  });

  // 2. Build CSS Rule Symbols
  const cssRuleSymbols: { rule: ParsedCssRule; id: string }[] = [];
  cssRules.forEach((rule, idx) => {
    const cleanId = `css:${rule.selector}:${rule.line}:${idx}`;
    cssRuleSymbols.push({ rule, id: cleanId });

    const occurrences: CodeOccurrence[] = [
      {
        file: 'css',
        line: rule.line,
        lineText: rule.lineText,
        role: 'Définition du style CSS',
      },
    ];

    const previewSelectors: string[] = [];
    const matchTokens: string[] = [rule.selector];

    const selectorParts = rule.selector.split(',').map((s) => s.trim().split(':')[0].trim());
    selectorParts.forEach((part) => {
      if (!part) return;
      previewSelectors.push(part);
      if (part.startsWith('.')) {
        const classTokens = Array.from(part.matchAll(/\.([a-zA-Z0-9_-]+)/g)).map((m) => m[1]);
        const primaryCls = classTokens[classTokens.length - 1] || part.slice(1);
        classTokens.forEach((c) => {
          matchTokens.push(`.${c}`, c, `"${c}"`, `'${c}'`);
        });
        htmlTags.forEach((t) => {
          if (classTokens.every((c) => t.classes.includes(c))) {
            occurrences.push({
              file: 'html',
              line: t.line,
              lineText: t.lineText,
              role: `Élément HTML utilisant class="${primaryCls}"`,
            });
          }
        });
      } else if (part.startsWith('#')) {
        const idName = part.slice(1);
        matchTokens.push(idName, `"${idName}"`);
        htmlTags.forEach((t) => {
          if (t.id === idName) {
            occurrences.push({
              file: 'html',
              line: t.line,
              lineText: t.lineText,
              role: `Élément HTML avec id="${idName}"`,
            });
          }
        });
      } else if (/^[a-zA-Z0-9-]+$/.test(part)) {
        htmlTags.forEach((t) => {
          if (t.tagName === part.toLowerCase()) {
            occurrences.push({
              file: 'html',
              line: t.line,
              lineText: t.lineText,
              role: `Balise HTML <${t.tagName}> stylisée`,
            });
          }
        });
      }
    });

    symbols.push({
      id: cleanId,
      name: rule.selector,
      kind: 'css-rule',
      kindLabel: 'Règle CSS',
      primaryFile: 'css',
      primaryLine: rule.line,
      summary: `Style appliqué à « ${rule.selector} »`,
      explanation: summarizeCssProps(rule.properties),
      codePreview: rule.lineText,
      occurrences,
      interactions: [],
      previewSelectors,
      matchTokens,
    });
  });

  // 2b. Build CSS Property Symbols for every property used in style.css
  const cssPropMap = new Map<
    string,
    { occurrences: CodeOccurrence[]; ruleIds: Set<string> }
  >();
  const cssLines = (files.css || '').split('\n');
  cssLines.forEach((line, idx) => {
    const lineNum = idx + 1;
    const tokens = tokenizeLine(line, 'css');
    const enclosingRule = cssRuleSymbols.find(
      (r) => r.rule.line <= lineNum && lineNum <= r.rule.endLine
    );
    tokens.forEach((tok) => {
      if (tok.type !== 'property') return;
      const propName = tok.text.trim();
      if (!propName) return;
      let entry = cssPropMap.get(propName);
      if (!entry) {
        entry = { occurrences: [], ruleIds: new Set() };
        cssPropMap.set(propName, entry);
      }
      entry.occurrences.push({
        file: 'css',
        line: lineNum,
        lineText: line.trim(),
        role: enclosingRule
          ? `Utilisée dans ${enclosingRule.rule.selector}`
          : 'Propriété CSS',
      });
      if (enclosingRule) entry.ruleIds.add(enclosingRule.id);
    });
  });

  cssPropMap.forEach((entry, propName) => {
    const doc = CSS_PROPERTY_DOCS[propName] ?? {
      role: `Propriété CSS « ${propName} »`,
      detail: `Configure l’attribut visuel « ${propName} » sur l’élément ciblé par la règle CSS.`,
    };
    const firstOcc = entry.occurrences[0];
    symbols.push({
      id: `css:prop:${propName}`,
      name: propName,
      kind: 'css-property',
      kindLabel: 'Propriété CSS',
      primaryFile: 'css',
      primaryLine: firstOcc.line,
      summary: doc.role,
      explanation: doc.detail,
      codePreview: firstOcc.lineText,
      occurrences: entry.occurrences,
      interactions: [],
      previewSelectors: [],
      matchTokens: [propName],
    });
  });

  // 3. Build JS Function Symbols
  fns.forEach((fn) => {
    const occurrences = findJsTokenOccurrences(files.js, fn.name, (lineText, lineNum) =>
      lineNum === fn.line
        ? 'Déclaration de la fonction'
        : lineText.includes('addEventListener')
        ? 'Déclenchée par un événement'
        : 'Appel de la fonction'
    );

    const paramText =
      fn.params.length > 0
        ? `Elle reçoit ${fn.params.length} paramètre(s) (${fn.params.join(', ')}).`
        : 'Elle ne prend aucun paramètre en entrée.';

    const bodyEffects: string[] = [];
    if (/textContent|innerText|innerHTML/.test(fn.body)) {
      bodyEffects.push('met à jour le texte affiché dans la page');
    }
    if (/classList\.(add|remove|toggle)/.test(fn.body)) {
      bodyEffects.push('modifie les classes CSS d’un élément (ex. afficher/masquer une fenêtre)');
    }
    if (/console\.log/.test(fn.body)) {
      bodyEffects.push('écrit un message de suivi dans la console');
    }
    if (/\breturn\b/.test(fn.body)) {
      bodyEffects.push('renvoie une valeur calculée avec return');
    }

    const effectSummary =
      bodyEffects.length > 0
        ? `Dans ce programme, elle ${bodyEffects.join(' et ')}.`
        : 'Elle regroupe un bloc d’instructions réutilisable à la demande.';

    symbols.push({
      id: `js:fn:${fn.name}`,
      name: `${fn.name}(${fn.params.join(', ')})`,
      kind: 'js-function',
      kindLabel: 'Fonction JS',
      primaryFile: 'js',
      primaryLine: fn.line,
      summary: `Fonction JavaScript nommée « ${fn.name} »`,
      explanation: `${paramText} ${effectSummary}`,
      codePreview: fn.lineText,
      occurrences,
      interactions: [],
      previewSelectors: [],
      matchTokens: [fn.name],
    });
  });

  // 4. Build JS Variable, Parameter & Loop Variable Symbols
  vars.forEach((v) => {
    const lineFilter =
      v.scopeStart !== undefined && v.scopeEnd !== undefined
        ? (ln: number) => ln >= v.scopeStart! && ln <= v.scopeEnd!
        : undefined;

    const occurrences = findJsTokenOccurrences(
      files.js,
      v.name,
      (lineText, lineNum) => {
        if (lineNum === v.line) {
          return v.kind === 'param' ? 'Paramètre reçu par la fonction' : 'Déclaration et initialisation';
        }
        if (new RegExp(`\\b${escapeRegExp(v.name)}\\s*(\\+\\+|--|[+\\-*/]?=)`).test(lineText)) {
          return 'Modification de la valeur';
        }
        if (lineText.includes('addEventListener')) return 'Écoute d’un événement utilisateur';
        return 'Lecture / utilisation de la variable';
      },
      lineFilter
    );

    if (v.domTargetId) {
      const targetHtml = htmlTags.find((t) => t.id === v.domTargetId);
      if (targetHtml) {
        occurrences.push({
          file: 'html',
          line: targetHtml.line,
          lineText: targetHtml.lineText,
          role: `Élément HTML ciblé (#${v.domTargetId})`,
        });
      }
    }

    const explanation = v.domTargetId
      ? `Référence JavaScript vers l’élément HTML #${v.domTargetId} (${v.kind}). Permet de lire son contenu ou de réagir à ses événements.`
      : v.domTargetSelector
      ? `Référence JavaScript vers le sélecteur « ${v.domTargetSelector} » dans la page.`
      : v.kind === 'param'
      ? `Paramètre transmis à la fonction ${v.parentFnName}() lors de son appel. Il sert de donnée d’entrée à l’intérieur de ce bloc.`
      : v.kind === 'const'
      ? `Constante JavaScript (${v.initialExpr}). Sa référence reste fixe après initialisation.`
      : `Variable modifiable (${v.kind}) initialisée à ${v.initialExpr}. Sa valeur évolue pendant l’exécution.`;

    symbols.push({
      id: v.id,
      name: v.name,
      kind: v.domTargetId || v.domTargetSelector ? 'js-dom' : 'js-variable',
      kindLabel:
        v.domTargetId || v.domTargetSelector
          ? 'Référence DOM'
          : v.kind === 'param'
          ? 'Paramètre JS'
          : 'Variable JS',
      primaryFile: 'js',
      primaryLine: v.line,
      summary: v.domTargetId
        ? `Lien JS vers #${v.domTargetId}`
        : v.kind === 'param'
        ? `Paramètre « ${v.name} »`
        : `Variable « ${v.name} »`,
      explanation,
      codePreview: v.lineText,
      occurrences,
      interactions: [],
      previewSelectors: v.domTargetId
        ? [`#${v.domTargetId}`]
        : v.domTargetSelector
        ? [v.domTargetSelector]
        : [],
      matchTokens: [v.name],
    });
  });

  // 5. Build JS Event Listener Symbols
  events.forEach((ev, idx) => {
    const linkedVar = vars.find((v) => v.name === ev.targetVar);
    const targetDesc = linkedVar?.domTargetId ? `#${linkedVar.domTargetId}` : ev.targetVar;

    symbols.push({
      id: `js:event:${ev.targetVar}:${ev.eventType}:${ev.line}:${idx}`,
      name: `${ev.targetVar}.addEventListener("${ev.eventType}")`,
      kind: 'js-event',
      kindLabel: 'Événement JS',
      primaryFile: 'js',
      primaryLine: ev.line,
      summary: `Réagit à l’événement « ${ev.eventType} » sur ${targetDesc}`,
      explanation: ev.handlerName
        ? `Écoute l’action utilisateur « ${ev.eventType} » sur ${targetDesc} et exécute la fonction ${ev.handlerName}().`
        : `Écoute l’action utilisateur « ${ev.eventType} » sur ${targetDesc} et exécute le bloc de code associé.`,
      codePreview: ev.lineText,
      occurrences: [
        {
          file: 'js',
          line: ev.line,
          lineText: ev.lineText,
          role: 'Enregistrement de l’écouteur',
        },
      ],
      interactions: [],
      previewSelectors: linkedVar?.domTargetId ? [`#${linkedVar.domTargetId}`] : [],
      matchTokens: ['addEventListener', `"${ev.eventType}"`, `'${ev.eventType}'`],
    });
  });

  // 5b. Build JS API & Keyword symbols for tokens actually present in files.js
  const userDefinedNames = new Set([
    ...fns.map((f) => f.name),
    ...vars.map((v) => v.name),
  ]);
  const jsLines = (files.js || '').split('\n');
  const seenApis = new Set<string>();
  const seenKeywords = new Set<string>();

  jsLines.forEach((line) => {
    const toks = tokenizeLine(line, 'js');
    toks.forEach((t) => {
      if (t.type === 'keyword' && JS_KEYWORD_DOCS[t.text]) {
        seenKeywords.add(t.text);
      } else if (
        t.type === 'plain' &&
        JS_API_DOCS[t.text] &&
        !userDefinedNames.has(t.text)
      ) {
        seenApis.add(t.text);
      }
    });
  });

  seenApis.forEach((apiName) => {
    const doc = JS_API_DOCS[apiName];
    const occurrences = findJsTokenOccurrences(
      files.js,
      apiName,
      () => 'Appel / utilisation',
      undefined,
      ['plain']
    );
    if (occurrences.length === 0) return;
    symbols.push({
      id: `js:api:${apiName}`,
      name: apiName,
      kind: 'js-api',
      kindLabel: 'API / Propriété JS',
      primaryFile: 'js',
      primaryLine: occurrences[0].line,
      summary: doc.role,
      explanation: doc.detail,
      codePreview: occurrences[0].lineText,
      occurrences,
      interactions: [],
      previewSelectors: [],
      matchTokens: [apiName],
    });
  });

  seenKeywords.forEach((kw) => {
    const doc = JS_KEYWORD_DOCS[kw];
    const occurrences = findJsTokenOccurrences(
      files.js,
      kw,
      () => 'Instruction JavaScript',
      undefined,
      ['keyword']
    );
    if (occurrences.length === 0) return;
    symbols.push({
      id: `js:kw:${kw}`,
      name: kw,
      kind: 'js-keyword',
      kindLabel: 'Mot-clé JS',
      primaryFile: 'js',
      primaryLine: occurrences[0].line,
      summary: doc.role,
      explanation: doc.detail,
      codePreview: occurrences[0].lineText,
      occurrences,
      interactions: [],
      previewSelectors: [],
      matchTokens: [kw],
    });
  });

  // 6. Wire Cross-File & Intra-File Interactions
  const byId = new Map(symbols.map((s) => [s.id, s]));

  const addInteraction = (fromId: string, toId: string, relation: string) => {
    if (fromId === toId) return;
    const from = byId.get(fromId);
    const to = byId.get(toId);
    if (!from || !to) return;
    if (from.interactions.some((i) => i.targetSymbolId === toId && i.relation === relation)) {
      return;
    }
    from.interactions.push({
      targetSymbolId: to.id,
      targetName: to.name,
      targetFile: to.primaryFile,
      relation,
    });
  };

  // HTML label[for] <-> HTML #id
  htmlTags.forEach((tag) => {
    if (tag.tagName === 'label' && tag.forAttr) {
      const targetSym = byId.get(`html:id:${tag.forAttr}`);
      if (targetSym) {
        addInteraction(tag.symbolId, targetSym.id, 'Active ce champ au clic');
        addInteraction(targetSym.id, tag.symbolId, 'Décrit par ce label');
      }
    }
  });

  // HTML <-> CSS rules
  symbols
    .filter((s) => s.kind === 'css-rule')
    .forEach((cssSym) => {
      cssSym.occurrences
        .filter((o) => o.file === 'html')
        .forEach((occ) => {
          const htmlSym = symbols.find(
            (s) =>
              (s.kind === 'html-element' || s.kind === 'html-label') &&
              s.primaryLine === occ.line
          );
          if (htmlSym) {
            addInteraction(cssSym.id, htmlSym.id, 'Met en forme cet élément HTML');
            addInteraction(htmlSym.id, cssSym.id, 'Stylisé par cette règle CSS');
          }
        });
    });

  // CSS Properties <-> CSS Rules
  cssPropMap.forEach((entry, propName) => {
    const propId = `css:prop:${propName}`;
    entry.ruleIds.forEach((ruleId) => {
      addInteraction(propId, ruleId, 'Appliquée dans cette règle CSS');
    });
  });

  // JS DOM vars <-> HTML #id
  vars.forEach((v) => {
    const varSym = byId.get(v.id);
    if (!varSym) return;
    if (v.domTargetId) {
      const htmlSym = byId.get(`html:id:${v.domTargetId}`);
      if (htmlSym) {
        addInteraction(varSym.id, htmlSym.id, 'Sélectionne cet élément dans le DOM');
        addInteraction(htmlSym.id, varSym.id, 'Manipulé par cette référence JS');
      }
    }
    if (v.parentFnName) {
      addInteraction(varSym.id, `js:fn:${v.parentFnName}`, `Reçu par ${v.parentFnName}()`);
      addInteraction(`js:fn:${v.parentFnName}`, varSym.id, `Utilise le paramètre « ${v.name} »`);
    }
  });

  // JS Events <-> Target Var <-> HTML <-> Handler Function
  events.forEach((ev, idx) => {
    const evSym = byId.get(`js:event:${ev.targetVar}:${ev.eventType}:${ev.line}:${idx}`);
    if (!evSym) return;

    const varSym = vars.find((v) => v.name === ev.targetVar);
    if (varSym) {
      addInteraction(evSym.id, varSym.id, `Écoute les clics/actions sur ${ev.targetVar}`);
      addInteraction(varSym.id, evSym.id, `Déclenche l’événement "${ev.eventType}"`);

      if (varSym.domTargetId) {
        const htmlSym = byId.get(`html:id:${varSym.domTargetId}`);
        if (htmlSym) {
          addInteraction(htmlSym.id, evSym.id, `Réagit à l’événement "${ev.eventType}"`);
          addInteraction(evSym.id, htmlSym.id, 'Attaché à ce bouton/élément HTML');
        }
      }
    }

    if (ev.handlerName) {
      const fnSym = byId.get(`js:fn:${ev.handlerName}`);
      if (fnSym) {
        addInteraction(evSym.id, fnSym.id, `Appelle la fonction ${ev.handlerName}()`);
        addInteraction(fnSym.id, evSym.id, `Déclenchée par "${ev.eventType}"`);

        if (varSym?.domTargetId) {
          const htmlSym = byId.get(`html:id:${varSym.domTargetId}`);
          if (htmlSym) {
            addInteraction(htmlSym.id, fnSym.id, `Exécute ${ev.handlerName}() au "${ev.eventType}"`);
            addInteraction(fnSym.id, htmlSym.id, `Déclenchée depuis #${varSym.domTargetId}`);
          }
        }
      }
    } else if (ev.inlineBody) {
      fns.forEach((fn) => {
        if (new RegExp(`\\b${escapeRegExp(fn.name)}\\s*\\(`).test(ev.inlineBody || '')) {
          const fnSym = byId.get(`js:fn:${fn.name}`);
          if (fnSym) {
            addInteraction(evSym.id, fnSym.id, `Appelle ${fn.name}()`);
            addInteraction(fnSym.id, evSym.id, `Déclenchée par "${ev.eventType}"`);
          }
        }
      });
    }
  });

  // JS Functions <-> Variables & DOM elements modified inside function body
  fns.forEach((fn) => {
    const fnSym = byId.get(`js:fn:${fn.name}`);
    if (!fnSym) return;
    vars.forEach((v) => {
      if (v.kind === 'param') return;
      if (v.scopeStart !== undefined && (v.scopeStart < fn.line || v.scopeStart > fn.endLine)) {
        return;
      }
      if (new RegExp(`\\b${escapeRegExp(v.name)}\\b`).test(fn.body)) {
        addInteraction(fnSym.id, v.id, `Utilise ou modifie « ${v.name} »`);
        addInteraction(v.id, fnSym.id, `Manipulée dans ${fn.name}()`);
      }
    });
  });

  // JS APIs <-> Functions/Variables on the same lines
  seenApis.forEach((apiName) => {
    const apiSym = byId.get(`js:api:${apiName}`);
    if (!apiSym) return;
    apiSym.occurrences.forEach((occ) => {
      const fnOwner = fns.find((f) => f.line <= occ.line && occ.line <= f.endLine);
      if (fnOwner) {
        addInteraction(apiSym.id, `js:fn:${fnOwner.name}`, `Utilisée dans ${fnOwner.name}()`);
      }
      const varDecl = vars.find((v) => v.line === occ.line && v.kind !== 'param');
      if (varDecl) {
        addInteraction(apiSym.id, varDecl.id, `Sert à initialiser « ${varDecl.name} »`);
      }
    });
  });

  // 7. Build clickable segments per line for HTML, CSS, JS, and Python modules
  const registerSymbol = (sym: ProgramSymbol): ProgramSymbol => {
    const existing = byId.get(sym.id);
    if (existing) {
      sym.occurrences.forEach((occ) => {
        if (
          !existing.occurrences.some(
            (o) =>
              o.file === occ.file &&
              o.line === occ.line &&
              (o.moduleFile ?? 'main.py') === (occ.moduleFile ?? 'main.py')
          )
        ) {
          existing.occurrences.push(occ);
        }
      });
      sym.interactions.forEach((inter) => {
        if (
          !existing.interactions.some(
            (i) =>
              i.targetSymbolId === inter.targetSymbolId &&
              i.relation === inter.relation
          )
        ) {
          existing.interactions.push(inter);
        }
      });
      return existing;
    }
    byId.set(sym.id, sym);
    symbols.push(sym);
    return sym;
  };

  const pythonModuleSegments: Record<string, CodeLineSegment[][]> = {};
  if (files.pythonModules) {
    for (const [modFile, modCode] of Object.entries(files.pythonModules)) {
      if (modFile === 'main.py') continue;
      pythonModuleSegments[modFile] = analyzePythonCode(modCode || '', registerSymbol, modFile);
    }
  }
  const mainPySegments = analyzePythonCode(files.python || '', registerSymbol, 'main.py');
  pythonModuleSegments['main.py'] = mainPySegments;

  const fileSegments: Record<CodeLanguage, CodeLineSegment[][]> = {
    html: buildHtmlFileSegments(files.html || '', htmlTags, symbols, registerSymbol),
    css: buildCssFileSegments(files.css || '', cssRuleSymbols, symbols, registerSymbol),
    js: buildJsFileSegments(files.js || '', vars, fns, events, symbols, registerSymbol),
    python: mainPySegments,
  };

  return { symbols, fileSegments, pythonModuleSegments };
}

function buildHtmlFileSegments(
  code: string,
  htmlTags: ParsedHtmlTag[],
  symbols: ProgramSymbol[],
  registerSymbol: (sym: ProgramSymbol) => ProgramSymbol
): CodeLineSegment[][] {
  const lines = code.split('\n');
  const openStack: { tagName: string; symbolId: string }[] = [];

  return lines.map((line, idx) => {
    const lineNum = idx + 1;
    const tokens = tokenizeLine(line, 'html');
    const tagsOnLine = htmlTags.filter((t) => t.line === lineNum);
    const trimmedLine = line.trim();

    let col = 0;
    let activeOpening: ParsedHtmlTag | null = null;
    let activeClosingSymbolId: string | undefined;

    const lineFallbackId =
      tagsOnLine[0]?.symbolId ??
      openStack[openStack.length - 1]?.symbolId ??
      symbols.find(
        (s) =>
          (s.kind === 'html-element' || s.kind === 'html-label') &&
          s.primaryLine === lineNum
      )?.id;

    return tokens.map((tok) => {
      const startCol = col;
      col += tok.text.length;

      if (!tok.text.trim() || tok.type === 'comment') {
        return { text: tok.text, tokenType: tok.type };
      }

      if (tok.type === 'tag' && tok.text.startsWith('</')) {
        const closeName = tok.text.slice(2).toLowerCase();
        let foundIdx = -1;
        for (let k = openStack.length - 1; k >= 0; k--) {
          if (openStack[k].tagName === closeName) {
            foundIdx = k;
            break;
          }
        }
        if (foundIdx !== -1) {
          activeClosingSymbolId = openStack[foundIdx].symbolId;
          openStack.splice(foundIdx, 1);
        } else {
          activeClosingSymbolId = openStack[openStack.length - 1]?.symbolId;
        }
        const resolvedLineId = tagsOnLine[0]?.symbolId ?? activeClosingSymbolId ?? lineFallbackId;
        return {
          text: tok.text,
          tokenType: tok.type,
          symbolId: activeClosingSymbolId ?? resolvedLineId,
          lineSymbolId: resolvedLineId,
        };
      }

      if (tok.type === 'tag' && tok.text.startsWith('<')) {
        const matchedTag =
          tagsOnLine.find((t) => t.startCol === startCol) ??
          tagsOnLine.find((t) => `<${t.tagName}` === tok.text.toLowerCase());
        if (matchedTag) {
          activeOpening = matchedTag;
          if (!matchedTag.isSelfClosing) {
            openStack.push({ tagName: matchedTag.tagName, symbolId: matchedTag.symbolId });
          }
          return {
            text: tok.text,
            tokenType: tok.type,
            symbolId: matchedTag.symbolId,
            lineSymbolId: matchedTag.symbolId,
          };
        }
      }

      if (tok.type === 'tag' && (tok.text === '>' || tok.text === '/>')) {
        const ownerSymId = activeOpening?.symbolId ?? activeClosingSymbolId ?? lineFallbackId;
        if (activeOpening) activeOpening = null;
        if (activeClosingSymbolId) activeClosingSymbolId = undefined;

        const punctSym = registerSymbol({
          id: `html:punct:${tok.text}`,
          name: tok.text,
          kind: 'html-attr',
          kindLabel: 'Syntaxe HTML',
          primaryFile: 'html',
          primaryLine: lineNum,
          summary: tok.text === '/>' ? 'Fermeture de balise auto-fermante (/>)' : 'Fermeture de balise ouvrante (>)',
          explanation:
            tok.text === '/>'
              ? 'Referme directement une balise HTML qui ne contient pas d’enfants (comme <input />).'
              : 'Termine la balise ouvrante et ses attributs avant le contenu.',
          codePreview: trimmedLine,
          occurrences: [{ file: 'html', line: lineNum, lineText: trimmedLine, role: 'Syntaxe de balise HTML' }],
          interactions: [],
          previewSelectors: [],
          matchTokens: [tok.text],
        });

        return {
          text: tok.text,
          tokenType: tok.type,
          symbolId: punctSym.id,
          lineSymbolId: ownerSymId,
        };
      }

      if (activeOpening) {
        const lineSymId = activeOpening.symbolId;
        if (tok.type === 'attr') {
          const attrName = tok.text.trim().toLowerCase();
          const doc = HTML_ATTR_DOCS[attrName] ?? {
            role: `Attribut HTML « ${attrName} »`,
            detail: `Configure une propriété (« ${attrName} ») sur cette balise HTML.`,
          };
          const attrSym = registerSymbol({
            id: `html:attr:${attrName}`,
            name: attrName,
            kind: 'html-attr',
            kindLabel: 'Attribut HTML',
            primaryFile: 'html',
            primaryLine: lineNum,
            summary: doc.role,
            explanation: doc.detail,
            codePreview: trimmedLine,
            occurrences: [{ file: 'html', line: lineNum, lineText: trimmedLine, role: `Attribut sur <${activeOpening.tagName}>` }],
            interactions: [],
            previewSelectors: [],
            matchTokens: [attrName],
          });
          return {
            text: tok.text,
            tokenType: tok.type,
            symbolId: attrSym.id,
            lineSymbolId: lineSymId,
          };
        }

        if (tok.type === 'string') {
          const cleanVal = tok.text.replace(/^["']|["']$/g, '').trim();
          const idRef = symbols.find((s) => s.id === `html:id:${cleanVal}`);
          if (idRef) {
            return {
              text: tok.text,
              tokenType: tok.type,
              symbolId: idRef.id,
              lineSymbolId: lineSymId,
            };
          }
          const cssRef = symbols.find(
            (s) =>
              s.kind === 'css-rule' &&
              cleanVal.split(/\s+/).some((cls) => s.previewSelectors.includes(`.${cls}`))
          );
          if (cssRef) {
            return {
              text: tok.text,
              tokenType: tok.type,
              symbolId: cssRef.id,
              lineSymbolId: lineSymId,
            };
          }
          const valSym = registerSymbol({
            id: `html:val:${cleanVal || 'vide'}:${lineNum}`,
            name: tok.text,
            kind: 'html-attr',
            kindLabel: 'Valeur d’attribut HTML',
            primaryFile: 'html',
            primaryLine: lineNum,
            summary: `Valeur d’attribut « ${cleanVal} »`,
            explanation: `Valeur passée à l’attribut de la balise <${activeOpening.tagName}> sur cette ligne.`,
            codePreview: trimmedLine,
            occurrences: [{ file: 'html', line: lineNum, lineText: trimmedLine, role: 'Valeur d’attribut HTML' }],
            interactions: [],
            previewSelectors: [],
            matchTokens: [tok.text],
          });
          return {
            text: tok.text,
            tokenType: tok.type,
            symbolId: valSym.id,
            lineSymbolId: lineSymId,
          };
        }

        if (tok.type === 'punctuation') {
          const eqSym = registerSymbol({
            id: `html:punct:${tok.text}`,
            name: tok.text,
            kind: 'html-attr',
            kindLabel: 'Syntaxe HTML',
            primaryFile: 'html',
            primaryLine: lineNum,
            summary: `Symbole d’attribution HTML (${tok.text})`,
            explanation: `Relie le nom d’un attribut HTML à sa valeur entre guillemets.`,
            codePreview: trimmedLine,
            occurrences: [{ file: 'html', line: lineNum, lineText: trimmedLine, role: 'Syntaxe HTML' }],
            interactions: [],
            previewSelectors: [],
            matchTokens: [tok.text],
          });
          return {
            text: tok.text,
            tokenType: tok.type,
            symbolId: eqSym.id,
            lineSymbolId: lineSymId,
          };
        }

        return {
          text: tok.text,
          tokenType: tok.type,
          symbolId: activeOpening.symbolId,
          lineSymbolId: lineSymId,
        };
      }

      const fallbackId =
        tagsOnLine[0]?.symbolId ??
        openStack[openStack.length - 1]?.symbolId ??
        symbols.find(
          (s) =>
            (s.kind === 'html-element' || s.kind === 'html-label') &&
            s.primaryLine === lineNum
        )?.id;

      const textSym = registerSymbol({
        id: `html:text:${lineNum}:${tok.text.trim()}`,
        name: tok.text.trim(),
        kind: 'html-text',
        kindLabel: 'Texte HTML affiché',
        primaryFile: 'html',
        primaryLine: lineNum,
        summary: `Texte visible « ${tok.text.trim()} »`,
        explanation: `Texte affiché directement à l’écran à l’intérieur de sa balise HTML parente.`,
        codePreview: trimmedLine,
        occurrences: [{ file: 'html', line: lineNum, lineText: trimmedLine, role: 'Texte affiché dans la page' }],
        interactions: [],
        previewSelectors: [],
        matchTokens: [tok.text],
      });

      return {
        text: tok.text,
        tokenType: tok.type,
        symbolId: textSym.id,
        lineSymbolId: fallbackId ?? textSym.id,
      };
    });
  });
}

function buildCssFileSegments(
  code: string,
  cssRuleSymbols: { rule: ParsedCssRule; id: string }[],
  symbols: ProgramSymbol[],
  registerSymbol: (sym: ProgramSymbol) => ProgramSymbol
): CodeLineSegment[][] {
  const lines = code.split('\n');

  return lines.map((line, idx) => {
    const lineNum = idx + 1;
    const tokens = tokenizeLine(line, 'css');
    const trimmedLine = line.trim();
    const enclosingRule = cssRuleSymbols.find(
      (r) => r.rule.line <= lineNum && lineNum <= r.rule.endLine
    );

    let lineSymId = enclosingRule?.id;
    if (enclosingRule && lineNum !== enclosingRule.rule.line) {
      const propMatch = trimmedLine.match(/^([a-z-]+)\s*:\s*([^;]+);?$/i);
      const lineSym = registerSymbol({
        id: `css:line:${lineNum}`,
        name: trimmedLine,
        kind: 'code-line',
        kindLabel: 'Ligne CSS',
        primaryFile: 'css',
        primaryLine: lineNum,
        summary:
          trimmedLine === '}'
            ? `Fin de la règle « ${enclosingRule.rule.selector} »`
            : propMatch
            ? `Style « ${propMatch[1]} » dans « ${enclosingRule.rule.selector} »`
            : `Ligne de style dans « ${enclosingRule.rule.selector} »`,
        explanation:
          trimmedLine === '}'
            ? `Referme le bloc de propriétés CSS appliqué à « ${enclosingRule.rule.selector} ».`
            : propMatch
            ? `Applique la propriété CSS « ${propMatch[1]} » avec la valeur « ${propMatch[2].trim()} » à « ${enclosingRule.rule.selector} ».`
            : `Instruction CSS appliquée à « ${enclosingRule.rule.selector} ».`,
        codePreview: trimmedLine,
        occurrences: [{ file: 'css', line: lineNum, lineText: trimmedLine, role: `Dans ${enclosingRule.rule.selector}` }],
        interactions: [
          {
            targetSymbolId: enclosingRule.id,
            targetName: enclosingRule.rule.selector,
            targetFile: 'css',
            relation: 'Appartient à cette règle CSS',
          },
        ],
        previewSelectors: [enclosingRule.rule.selector],
        matchTokens: [],
      });
      lineSymId = lineSym.id;
    }

    return tokens.map((tok) => {
      if (!tok.text.trim() || tok.type === 'comment') {
        return { text: tok.text, tokenType: tok.type };
      }

      if (tok.type === 'property') {
        const propSym = symbols.find((s) => s.id === `css:prop:${tok.text.trim()}`);
        if (propSym) {
          return {
            text: tok.text,
            tokenType: tok.type,
            symbolId: propSym.id,
            lineSymbolId: lineSymId ?? propSym.id,
          };
        }
      }

      const isSelectorTokenOnHeaderLine =
        Boolean(enclosingRule) &&
        enclosingRule!.rule.line === lineNum &&
        tok.type !== 'punctuation';

      if (isSelectorTokenOnHeaderLine && enclosingRule) {
        return {
          text: tok.text,
          tokenType: tok.type,
          symbolId: enclosingRule.id,
          lineSymbolId: enclosingRule.id,
        };
      }

      if (tok.type === 'punctuation') {
        const cssPunctDesc =
          tok.text === '{'
            ? 'Ouvre le bloc des propriétés CSS appliquées au sélecteur.'
            : tok.text === '}'
            ? 'Ferme le bloc des propriétés CSS.'
            : tok.text === ':'
            ? 'Sépare le nom de la propriété CSS de sa valeur.'
            : tok.text === ';'
            ? 'Termine cette ligne de déclaration CSS.'
            : 'Séparateur CSS.';
        const punctSym = registerSymbol({
          id: `css:punct:${tok.text}`,
          name: tok.text,
          kind: 'css-value',
          kindLabel: 'Syntaxe CSS',
          primaryFile: 'css',
          primaryLine: lineNum,
          summary: `Symbole CSS (${tok.text})`,
          explanation: cssPunctDesc,
          codePreview: trimmedLine,
          occurrences: [{ file: 'css', line: lineNum, lineText: trimmedLine, role: 'Syntaxe CSS' }],
          interactions: [],
          previewSelectors: [],
          matchTokens: [tok.text],
        });
        return {
          text: tok.text,
          tokenType: tok.type,
          symbolId: punctSym.id,
          lineSymbolId: lineSymId ?? punctSym.id,
        };
      }

      const valDesc = describeCssValue(tok.text);
      const valSym = registerSymbol({
        id: `css:val:${tok.text.trim()}`,
        name: tok.text.trim(),
        kind: 'css-value',
        kindLabel: 'Valeur CSS',
        primaryFile: 'css',
        primaryLine: lineNum,
        summary: valDesc.role,
        explanation: valDesc.detail,
        codePreview: trimmedLine,
        occurrences: [{ file: 'css', line: lineNum, lineText: trimmedLine, role: enclosingRule ? `Utilisée dans ${enclosingRule.rule.selector}` : 'Valeur CSS' }],
        interactions: enclosingRule
          ? [
              {
                targetSymbolId: enclosingRule.id,
                targetName: enclosingRule.rule.selector,
                targetFile: 'css',
                relation: 'Appliquée dans cette règle CSS',
              },
            ]
          : [],
        previewSelectors: [],
        matchTokens: [tok.text.trim()],
      });

      return {
        text: tok.text,
        tokenType: tok.type,
        symbolId: valSym.id,
        lineSymbolId: lineSymId ?? valSym.id,
      };
    });
  });
}

function buildJsFileSegments(
  code: string,
  vars: ParsedJsVar[],
  fns: ParsedJsFn[],
  events: ParsedJsEvent[],
  symbols: ProgramSymbol[],
  registerSymbol: (sym: ProgramSymbol) => ProgramSymbol
): CodeLineSegment[][] {
  const lines = code.split('\n');
  const byId = new Map(symbols.map((s) => [s.id, s]));

  return lines.map((line, idx) => {
    const lineNum = idx + 1;
    const tokens = tokenizeLine(line, 'js');
    const trimmedLine = line.trim();

    const lineSymbols = symbols.filter((s) =>
      s.occurrences.some((o) => o.file === 'js' && o.line === lineNum)
    );

    const enclosingFn = fns.find((f) => f.line <= lineNum && lineNum <= f.endLine);
    const fnDeclOnLine = fns.find((f) => f.line === lineNum);
    const eventOnLine = symbols.find(
      (s) => s.kind === 'js-event' && s.primaryFile === 'js' && s.primaryLine === lineNum
    );
    const varDeclaredOnLine = vars.find(
      (v) => v.line === lineNum && v.kind !== 'param'
    );

    let lineSymId: string | undefined =
      eventOnLine?.id ??
      (fnDeclOnLine ? `js:fn:${fnDeclOnLine.name}` : undefined) ??
      varDeclaredOnLine?.id;

    if (!lineSymId && trimmedLine && !trimmedLine.startsWith('//')) {
      const lineDesc = describeJsStatementLine(trimmedLine, enclosingFn?.name);
      const relatedOnLine = lineSymbols
        .filter((s) => s.kind !== 'code-line')
        .slice(0, 4)
        .map((s) => ({
          targetSymbolId: s.id,
          targetName: s.name,
          targetFile: s.primaryFile,
          relation: `Élément utilisé sur cette ligne`,
        }));
      const lineSym = registerSymbol({
        id: `js:line:${lineNum}`,
        name: trimmedLine,
        kind: 'code-line',
        kindLabel: 'Ligne JavaScript',
        primaryFile: 'js',
        primaryLine: lineNum,
        summary: lineDesc.summary,
        explanation: lineDesc.explanation,
        codePreview: trimmedLine,
        occurrences: [
          {
            file: 'js',
            line: lineNum,
            lineText: trimmedLine,
            role: enclosingFn ? `Dans ${enclosingFn.name}()` : 'Instruction JavaScript',
          },
        ],
        interactions: relatedOnLine,
        previewSelectors: [],
        matchTokens: [],
      });
      lineSymId = lineSym.id;
    }

    return tokens.map((tok, sIdx) => {
      if (!tok.text.trim() || tok.type === 'comment') {
        return { text: tok.text, tokenType: tok.type };
      }

      // 1. Scoped parameter or loop variable on this line
      const scopedVar = vars.find(
        (v) =>
          v.scopeStart !== undefined &&
          v.scopeEnd !== undefined &&
          lineNum >= v.scopeStart &&
          lineNum <= v.scopeEnd &&
          v.name === tok.text
      );
      if (scopedVar) {
        return {
          text: tok.text,
          tokenType: tok.type,
          symbolId: scopedVar.id,
          lineSymbolId: lineSymId ?? scopedVar.id,
        };
      }

      // 2. Primary program symbols (functions, vars, DOM refs, events, HTML/CSS refs)
      const primaryMatch = lineSymbols.find(
        (s) =>
          s.kind !== 'js-api' &&
          s.kind !== 'js-keyword' &&
          s.kind !== 'js-event' &&
          s.kind !== 'code-line' &&
          s.matchTokens.some((mt) => mt === tok.text)
      );
      if (primaryMatch) {
        return {
          text: tok.text,
          tokenType: tok.type,
          symbolId: primaryMatch.id,
          lineSymbolId: lineSymId ?? primaryMatch.id,
        };
      }

      // 3. JS Keyword or JS/DOM API symbol
      if (tok.type === 'keyword') {
        const kwSym = byId.get(`js:kw:${tok.text}`);
        if (kwSym) {
          return {
            text: tok.text,
            tokenType: tok.type,
            symbolId: kwSym.id,
            lineSymbolId: lineSymId ?? kwSym.id,
          };
        }
      }
      const apiSym = byId.get(`js:api:${tok.text}`);
      if (apiSym) {
        return {
          text: tok.text,
          tokenType: tok.type,
          symbolId: apiSym.id,
          lineSymbolId: lineSymId ?? apiSym.id,
        };
      }

      // 4. Quoted ID/class selector inside a string literal, or general string literal
      if (tok.type === 'string') {
        const strRef = lineSymbols.find(
          (s) =>
            (s.kind === 'html-element' ||
              s.kind === 'html-label' ||
              s.kind === 'css-rule') &&
            s.matchTokens.some((mt) => mt === tok.text || tok.text.includes(mt))
        );
        if (strRef) {
          return {
            text: tok.text,
            tokenType: tok.type,
            symbolId: strRef.id,
            lineSymbolId: lineSymId ?? strRef.id,
          };
        }
        const strLitSym = registerSymbol({
          id: `js:lit:str:${lineNum}:${sIdx}`,
          name: tok.text,
          kind: 'js-literal',
          kindLabel: 'Chaîne de caractères JS',
          primaryFile: 'js',
          primaryLine: lineNum,
          summary: `Texte littéral ${tok.text}`,
          explanation: `Chaîne de caractères (string) écrite entre guillemets et utilisée directement par cette instruction.`,
          codePreview: trimmedLine,
          occurrences: [{ file: 'js', line: lineNum, lineText: trimmedLine, role: 'Texte littéral JS' }],
          interactions: [],
          previewSelectors: [],
          matchTokens: [tok.text],
        });
        return {
          text: tok.text,
          tokenType: tok.type,
          symbolId: strLitSym.id,
          lineSymbolId: lineSymId ?? strLitSym.id,
        };
      }

      // 5. Numeric literal
      if (tok.type === 'number') {
        const numSym = registerSymbol({
          id: `js:lit:num:${tok.text}`,
          name: tok.text,
          kind: 'js-literal',
          kindLabel: 'Nombre JS',
          primaryFile: 'js',
          primaryLine: lineNum,
          summary: `Valeur numérique ${tok.text}`,
          explanation: `Nombre utilisé directement dans cette expression (initialisation, calcul ou comparaison).`,
          codePreview: trimmedLine,
          occurrences: [{ file: 'js', line: lineNum, lineText: trimmedLine, role: 'Valeur numérique JS' }],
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

      // 6. JS Operators and Punctuation
      if (tok.type === 'punctuation') {
        const opDoc = JS_OPERATOR_DOCS[tok.text] ?? {
          role: `Opérateur ou symbole JS (${tok.text})`,
          detail: `Symbole syntaxique JavaScript (${tok.text}) utilisé dans cette expression.`,
        };
        const opSym = registerSymbol({
          id: `js:op:${tok.text}`,
          name: tok.text,
          kind: 'js-operator',
          kindLabel: 'Opérateur / Syntaxe JS',
          primaryFile: 'js',
          primaryLine: lineNum,
          summary: opDoc.role,
          explanation: opDoc.detail,
          codePreview: trimmedLine,
          occurrences: [{ file: 'js', line: lineNum, lineText: trimmedLine, role: 'Opérateur / syntaxe JS' }],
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

      // 7. Any other JS identifier / method / property
      const identSym = registerSymbol({
        id: `js:ident:${tok.text}`,
        name: tok.text,
        kind: 'js-api',
        kindLabel: 'Identifiant / Propriété JS',
        primaryFile: 'js',
        primaryLine: lineNum,
        summary: `Identifiant JavaScript « ${tok.text} »`,
        explanation: `Propriété, méthode ou identifiant utilisé dans cette instruction JavaScript (« ${trimmedLine} »).`,
        codePreview: trimmedLine,
        occurrences: [{ file: 'js', line: lineNum, lineText: trimmedLine, role: 'Utilisation dans le script' }],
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

/**
 * Resolves a clicked DOM element from the live preview iframe to the best matching
 * ProgramSymbol so the code highlights and the learning inspector explains it.
 */
export function findSymbolForPreviewElement(
  analysis: ProgramAnalysis,
  clicked: PreviewClickedElement
): ProgramSymbol | null {
  const candidates = [
    {
      tagName: clicked.tagName.toLowerCase(),
      id: clicked.id,
      classList: clicked.classList || [],
      forAttr: clicked.forAttr,
      isDirectTarget: true,
    },
    ...(clicked.ancestors || []).map((a) => ({
      tagName: a.tagName.toLowerCase(),
      id: a.id,
      classList: a.classList || [],
      forAttr: undefined,
      isDirectTarget: false,
    })),
  ];

  const cleanText = (clicked.textContent || '').trim().toLowerCase();

  for (const c of candidates) {
    if (c.tagName === 'body' || c.tagName === 'html') continue;

    // 1. Exact ID match
    if (c.id) {
      const byHtmlId = analysis.symbols.find((s) => s.id === `html:id:${c.id}`);
      if (byHtmlId) return byHtmlId;
      const byCssId = analysis.symbols.find((s) =>
        s.previewSelectors.includes(`#${c.id}`)
      );
      if (byCssId) return byCssId;
    }

    // 2. Class match
    for (const cls of c.classList) {
      const htmlWithClass = analysis.symbols.find(
        (s) =>
          (s.kind === 'html-element' || s.kind === 'html-label') &&
          s.previewSelectors.includes(`.${cls}`)
      );
      if (htmlWithClass) return htmlWithClass;

      const cssWithClass = analysis.symbols.find(
        (s) => s.kind === 'css-rule' && s.previewSelectors.includes(`.${cls}`)
      );
      if (cssWithClass) return cssWithClass;
    }

    // 3. Tag + optional for/text match
    const tagMatches = analysis.symbols.filter(
      (s) =>
        (s.kind === 'html-element' || s.kind === 'html-label') &&
        s.codePreview.toLowerCase().includes(`<${c.tagName}`)
    );
    if (tagMatches.length > 0) {
      if (c.forAttr) {
        const forHit = tagMatches.find(
          (s) =>
            s.codePreview.includes(`for="${c.forAttr}"`) ||
            s.codePreview.includes(`for='${c.forAttr}'`)
        );
        if (forHit) return forHit;
      }
      if (c.isDirectTarget && cleanText) {
        const textHit = tagMatches.find((s) =>
          s.codePreview.toLowerCase().includes(cleanText.slice(0, 18))
        );
        if (textHit) return textHit;
      }
      return tagMatches[0];
    }
  }

  return null;
}

/**
 * Resolves a line in a Python module (e.g. a clicked print() output line or input() prompt)
 * to its corresponding line-level ProgramSymbol so the Code pane and Learning Inspector
 * highlight and explain that exact instruction.
 */
export function findSymbolForPythonLine(
  analysis: ProgramAnalysis,
  line: number,
  moduleFile = 'main.py'
): ProgramSymbol | null {
  const segs =
    analysis.pythonModuleSegments?.[moduleFile]?.[line - 1] ??
    (moduleFile === 'main.py' ? analysis.fileSegments.python?.[line - 1] : undefined);

  if (segs) {
    const firstClickable = segs.find(
      (s) => s.text.trim().length > 0 && (s.lineSymbolId || s.symbolId)
    );
    const symId = firstClickable?.lineSymbolId ?? firstClickable?.symbolId;
    if (symId) {
      const found = analysis.symbols.find((s) => s.id === symId);
      if (found) return found;
    }
  }

  return (
    analysis.symbols.find(
      (s) =>
        s.primaryFile === 'python' &&
        (s.primaryModuleFile ?? 'main.py') === moduleFile &&
        s.primaryLine === line
    ) ?? null
  );
}

/**
 * Resolves a runtime Python variable, function, class, or module name
 * (clicked in the "Variables en fin d'exécution" panel) to its ProgramSymbol.
 */
export function findSymbolForPythonVariable(
  analysis: ProgramAnalysis,
  varName: string
): ProgramSymbol | null {
  const exactIds = [
    `py:class:${varName}`,
    `py:fn:${varName}`,
    `py:var:${varName}`,
    `py:module:${varName}`,
  ];
  for (const id of exactIds) {
    const hit = analysis.symbols.find((s) => s.id === id);
    if (hit) return hit;
  }

  return (
    analysis.symbols.find(
      (s) =>
        s.primaryFile === 'python' &&
        (s.name === varName || s.matchTokens.includes(varName))
    ) ?? null
  );
}

