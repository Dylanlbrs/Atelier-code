import type { TranslatedError } from '../types/studio';

/**
 * Translates raw Python or JavaScript runtime/syntax error messages into
 * clear, beginner-friendly French explanations with actionable fix suggestions.
 */
export function translateErrorToFrench(
  rawMessage: string,
  language: 'python' | 'js',
  line?: number
): TranslatedError {
  const msg = (rawMessage || 'Erreur inconnue').trim();

  if (language === 'python') {
    const nameMatch = msg.match(/NameError:\s*name\s+['"]([^'"]+)['"]\s+is not defined/i);
    if (nameMatch) {
      const varName = nameMatch[1];
      return {
        errorType: 'NameError',
        title: `Nom inconnu : « ${varName} »`,
        explanation: `Python ne connaît pas « ${varName} » à cet endroit du programme. Soit cette variable ou fonction n’a pas encore été créée, soit son nom contient une faute d’orthographe (attention aux majuscules/minuscules).`,
        suggestion: `Vérifiez que « ${varName} » est bien défini avant cette ligne (ex. ${varName} = ...) ou vérifiez son orthographe.`,
        rawMessage: msg,
        line,
      };
    }

    if (/IndentationError/i.test(msg)) {
      return {
        errorType: 'IndentationError',
        title: 'Problème d’indentation (espaces en début de ligne)',
        explanation:
          'En Python, les espaces au début des lignes indiquent quels blocs appartiennent à un if, un for, un while ou une fonction def. Ici, le décalage d’une ligne ne correspond pas à la structure attendue.',
        suggestion:
          'Utilisez toujours 4 espaces (ou la touche Tab) de façon régulière après une ligne qui se termine par « : ».',
        rawMessage: msg,
        line,
      };
    }

    if (/ZeroDivisionError/i.test(msg)) {
      return {
        errorType: 'ZeroDivisionError',
        title: 'Division par zéro impossible',
        explanation:
          'Votre calcul tente de diviser un nombre par 0 (avec /, // ou %), ce qui est mathématiquement interdit en Python.',
        suggestion:
          'Vérifiez la valeur du diviseur ou ajoutez une condition « if diviseur != 0: » avant de diviser.',
        rawMessage: msg,
        line,
      };
    }

    if (/IndexError/i.test(msg)) {
      return {
        errorType: 'IndexError',
        title: 'Position hors limites dans une liste ou un texte',
        explanation:
          'Vous essayez d’accéder à un élément qui n’existe pas dans cette liste (rappel : en Python, le premier élément est à l’indice 0 et le dernier à len(liste) - 1).',
        suggestion:
          'Vérifiez la taille de la liste avec len(...) ou assurez-vous que l’indice reste inférieur à sa longueur.',
        rawMessage: msg,
        line,
      };
    }

    const keyMatch = msg.match(/KeyError:\s*(.+)/i);
    if (keyMatch) {
      return {
        errorType: 'KeyError',
        title: `Clé absente du dictionnaire (${keyMatch[1].trim()})`,
        explanation: `Vous demandez la clé ${keyMatch[1].trim()}, mais elle n’existe pas dans ce dictionnaire.`,
        suggestion:
          'Vérifiez le nom exact de la clé ou utilisez dico.get("cle", valeur_par_defaut) pour éviter l’erreur.',
        rawMessage: msg,
        line,
      };
    }

    const assertMatch = msg.match(/AssertionError(?::\s*(.*))?/i);
    if (assertMatch) {
      const detail = assertMatch[1]?.trim();
      return {
        errorType: 'AssertionError',
        title: detail ? `Test assert échoué : ${detail}` : 'Un test assert a échoué',
        explanation: detail
          ? `L’instruction « assert » a vérifié une condition qui s’est révélée fausse (False) avec le message : « ${detail} ».`
          : 'Une condition vérifiée par « assert » est fausse (False). Un test automatique a détecté un résultat différent de celui attendu.',
        suggestion:
          'Comparez la valeur réellement renvoyée par votre fonction avec la valeur attendue dans l’instruction assert.',
        rawMessage: msg,
        line,
      };
    }

    const modMatch = msg.match(/(?:ModuleNotFoundError|ImportError):\s*(.+)/i);
    if (modMatch) {
      return {
        errorType: msg.includes('ImportError') ? 'ImportError' : 'ModuleNotFoundError',
        title: 'Module ou import introuvable',
        explanation: `Python n’a pas trouvé l’élément demandé lors de l’import (${modMatch[1].trim()}).`,
        suggestion:
          'Vérifiez le nom du fichier .py dans vos onglets (ex. models.py → import models) ou utilisez un module standard intégré (math, json, random, datetime, statistics).',
        rawMessage: msg,
        line,
      };
    }

    if (/JSONDecodeError/i.test(msg)) {
      return {
        errorType: 'JSONDecodeError',
        title: 'Texte JSON invalide',
        explanation:
          'La fonction json.loads() n’a pas réussi à lire ce texte car sa syntaxe JSON est incorrecte (guillemets simples au lieu de doubles, virgule en trop ou accolade manquante).',
        suggestion:
          'En JSON, toutes les clés et chaînes doivent utiliser des guillemets doubles ("cle": "valeur") sans virgule finale.',
        rawMessage: msg,
        line,
      };
    }

    const valMatch = msg.match(/ValueError:\s*(.+)/i);
    if (valMatch) {
      const detail = valMatch[1].trim();
      return {
        errorType: 'ValueError',
        title: 'Valeur invalide pour cette opération',
        explanation: `Une erreur ValueError a été déclenchée : ${detail}.`,
        suggestion:
          'Vérifiez la valeur transmise (ou encadrez l’opération sensible avec un bloc try / except ValueError:).',
        rawMessage: msg,
        line,
      };
    }

    if (/TypeError/i.test(msg)) {
      return {
        errorType: 'TypeError',
        title: 'Types incompatibles',
        explanation:
          'Vous combinez ou appelez des valeurs de types qui ne vont pas ensemble (par exemple additionner un texte et un nombre, ou appeler une variable qui n’est pas une fonction).',
        suggestion:
          'Convertissez vos valeurs si besoin avec str(...), int(...) ou float(...), ou utilisez une f-string : f"Total : {valeur}".',
        rawMessage: msg,
        line,
      };
    }

    if (/AttributeError/i.test(msg)) {
      return {
        errorType: 'AttributeError',
        title: 'Méthode ou attribut inexistant',
        explanation:
          'Cet objet ou module ne possède pas la méthode ou l’attribut demandé (ou son nom est mal orthographié).',
        suggestion:
          'Vérifiez le nom de l’attribut après le point « . » et assurez-vous qu’il est bien défini (ex. self.nom dans __init__).',
        rawMessage: msg,
        line,
      };
    }

    if (/RecursionError/i.test(msg)) {
      return {
        errorType: 'RecursionError',
        title: 'Trop d’appels récursifs',
        explanation:
          'Une fonction s’appelle elle-même trop de fois sans jamais atteindre de condition d’arrêt.',
        suggestion:
          'Ajoutez ou corrigez le cas de base (un « if ...: return ... ») qui stoppe les appels.',
        rawMessage: msg,
        line,
      };
    }

    if (/TimeoutError|Boucle infinie/i.test(msg)) {
      return {
        errorType: 'TimeoutError',
        title: 'Exécution arrêtée (boucle trop longue ou infinie)',
        explanation:
          'Le programme a exécuté trop d’étapes d’affilée. C’est souvent le signe d’une boucle while dont la condition ne devient jamais fausse.',
        suggestion:
          'Vérifiez que la variable testée dans votre boucle while est bien modifiée à chaque tour (ex. compteur += 1).',
        rawMessage: msg,
        line,
      };
    }

    if (/SyntaxError/i.test(msg)) {
      let suggestion =
        'Relisez la ligne indiquée : vérifiez les deux-points « : » après if/for/while/def, les parenthèses et les guillemets.';
      if (/expected ':'|deux-points/i.test(msg)) {
        suggestion =
          'Ajoutez « : » à la fin de l’en-tête (ex. if note >= 10: ou def ma_fonction():).';
      } else if (/unterminated|guillemet/i.test(msg)) {
        suggestion =
          'Fermez bien votre texte avec le même guillemet (" ou \') que celui utilisé au début.';
      } else if (/parenth|bracket|crochet|\)|\]/i.test(msg)) {
        suggestion =
          'Vérifiez que chaque parenthèse « ( » ou crochet « [ » ouvert est bien refermé.';
      }
      return {
        errorType: 'SyntaxError',
        title: 'Erreur de syntaxe Python',
        explanation:
          'Python n’arrive pas à lire cette ligne car une règle d’écriture n’est pas respectée (symbole manquant, parenthèse non fermée ou « : » oublié).',
        suggestion,
        rawMessage: msg,
        line,
      };
    }

    return {
      errorType: 'PythonError',
      title: 'Erreur lors de l’exécution Python',
      explanation: `Le programme Python s’est arrêté avec le message : ${msg}`,
      suggestion:
        'Relisez la ligne indiquée et vérifiez les noms de variables, les types et la ponctuation.',
      rawMessage: msg,
      line,
    };
  }

  // JavaScript errors
  const refMatch = msg.match(/([a-zA-Z_$][a-zA-Z0-9_$]*)\s+is not defined/i);
  if (/ReferenceError/i.test(msg) || refMatch) {
    const varName = refMatch ? refMatch[1] : 'cet identifiant';
    return {
      errorType: 'ReferenceError',
      title: `Variable ou fonction inconnue : « ${varName} »`,
      explanation: `JavaScript ne trouve pas « ${varName} ». Elle n’a peut-être pas encore été déclarée avec const/let/function ou contient une faute de frappe.`,
      suggestion: `Déclarez « ${varName} » avant de l’utiliser (ex. let ${varName} = ...;) ou vérifiez les majuscules/minuscules.`,
      rawMessage: msg,
      line,
    };
  }

  if (/Cannot read properties of null|Cannot set properties of null/i.test(msg)) {
    return {
      errorType: 'TypeError',
      title: 'Élément HTML introuvable (valeur null)',
      explanation:
        'Votre script essaie d’utiliser un élément HTML qui n’a pas été trouvé (document.getElementById a renvoyé null).',
      suggestion:
        'Vérifiez que l’attribut id="..." dans index.html correspond exactement au texte passé dans getElementById("...").',
      rawMessage: msg,
      line,
    };
  }

  if (/is not a function/i.test(msg)) {
    return {
      errorType: 'TypeError',
      title: 'Appel impossible : ce n’est pas une fonction',
      explanation:
        'Vous essayez d’appeler avec des parenthèses () quelque chose qui n’est pas une fonction (ou une méthode mal orthographiée).',
      suggestion:
        'Vérifiez l’orthographe de la fonction/méthode et le type de la variable devant le point « . ».',
      rawMessage: msg,
      line,
    };
  }

  if (/SyntaxError|Unexpected token|Unexpected end|Invalid or unexpected/i.test(msg)) {
    return {
      errorType: 'SyntaxError',
      title: 'Erreur de syntaxe JavaScript',
      explanation:
        'Une règle d’écriture JavaScript n’est pas respectée : accolade { }, parenthèse ( ) ou guillemet manquant.',
      suggestion:
        'Vérifiez que chaque bloc ouvert avec { est fermé avec } et que vos chaînes de texte sont bien fermées.',
      rawMessage: msg,
      line,
    };
  }

  if (/Assignment to constant variable/i.test(msg)) {
    return {
      errorType: 'TypeError',
      title: 'Modification d’une constante (const)',
      explanation:
        'Une variable déclarée avec const ne peut pas recevoir une nouvelle valeur ensuite.',
      suggestion:
        'Remplacez « const » par « let » sur la ligne où cette variable est déclarée.',
      rawMessage: msg,
      line,
    };
  }

  if (/RangeError|Maximum call stack/i.test(msg)) {
    return {
      errorType: 'RangeError',
      title: 'Boucle d’appels infinie (pile pleine)',
      explanation:
        'Une fonction s’appelle elle-même sans arrêt jusqu’à saturer la mémoire.',
      suggestion: 'Ajoutez une condition d’arrêt claire avant l’appel récursif.',
      rawMessage: msg,
      line,
    };
  }

  return {
    errorType: 'JavaScriptError',
    title: 'Erreur JavaScript détectée',
    explanation: `L’exécution a rencontré une erreur : ${msg}`,
    suggestion:
      'Relisez la ligne signalée ou cliquez sur « Expliquer l’erreur » dans le Tuteur Gemini pour obtenir de l’aide pas à pas.',
    rawMessage: msg,
    line,
  };
}
