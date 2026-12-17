import type {
  ChallengeAssertion,
  ChallengeCheckResult,
  CodeFiles,
  LearningChallenge,
} from '../types/studio';
import { LEARNING_CHALLENGES } from '../data/challenges';
import { traceJavaScriptScript } from './jsStepTracer';
import { runPythonProgram } from './pythonEngine';

function normalizeVarString(val: string): string {
  const trimmed = val.trim();
  if (
    (trimmed.startsWith("'") && trimmed.endsWith("'")) ||
    (trimmed.startsWith('"') && trimmed.endsWith('"'))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function runDeclarativeAssertions(
  challenge: LearningChallenge,
  assertions: ChallengeAssertion[],
  files: CodeFiles
): ChallengeCheckResult {
  const checks: { label: string; passed: boolean; detail?: string }[] = [];
  const pyCode = files.python ?? '';
  const jsCode = files.js ?? '';

  const pyModules = files.pythonModules ?? {};

  // Cache executions per input vector to avoid redundant runs
  const pyRunCache = new Map<string, ReturnType<typeof runPythonProgram>>();
  const getPyRun = (inputs: string[] = []) => {
    const key = JSON.stringify(inputs);
    if (!pyRunCache.has(key)) {
      pyRunCache.set(key, runPythonProgram(pyCode, inputs, pyModules));
    }
    return pyRunCache.get(key)!;
  };

  let jsRunCache: ReturnType<typeof traceJavaScriptScript> | null = null;
  const getJsRun = () => {
    if (!jsRunCache) {
      jsRunCache = traceJavaScriptScript(jsCode);
    }
    return jsRunCache;
  };

  for (const assertion of assertions) {
    if (assertion.type === 'code-matches') {
      const targetFile = assertion.file ?? challenge.solutionFile;
      let source = '';
      if (assertion.moduleFile && assertion.moduleFile !== 'main.py') {
        source = pyModules[assertion.moduleFile] ?? '';
      } else {
        source = (files[targetFile] as string | undefined) ?? '';
      }
      let matched = false;
      try {
        matched = new RegExp(assertion.pattern, 'i').test(source);
      } catch {
        matched = source.toLowerCase().includes(assertion.pattern.toLowerCase());
      }
      checks.push({ label: assertion.label, passed: matched });
      continue;
    }

    if (challenge.language === 'python') {
      const res = getPyRun(assertion.inputs ?? []);
      if (!res.ok) {
        return {
          passed: false,
          summary: `Votre script Python contient une erreur : ${res.error?.title ?? 'Erreur'}.`,
          checks: [
            {
              label: 'Exécution sans erreur',
              passed: false,
              detail: res.error?.explanation,
            },
          ],
        };
      }

      if (assertion.type === 'output-contains') {
        const expected = assertion.expected.trim();
        const passed = res.output.some((line) =>
          assertion.caseInsensitive !== false
            ? line.toLowerCase().includes(expected.toLowerCase())
            : line.includes(expected)
        );
        checks.push({ label: assertion.label, passed });
      } else if (assertion.type === 'output-equals') {
        const joined = res.output.map((l) => l.trim()).join('\n').trim();
        const expected = assertion.expected.trim();
        const passed =
          joined === expected ||
          res.output.some((line) => line.trim() === expected);
        checks.push({ label: assertion.label, passed });
      } else if (assertion.type === 'variable-equals') {
        const found = res.finalVariables.find((v) => v.name === assertion.variableName);
        const passed = found
          ? normalizeVarString(found.value) === normalizeVarString(assertion.expected) ||
            found.value.trim() === assertion.expected.trim()
          : false;
        checks.push({
          label: assertion.label,
          passed,
          detail: !passed && found ? `Actuellement : ${found.value}` : undefined,
        });
      }
    } else if (challenge.language === 'js') {
      const res = getJsRun();
      if (!res.ok) {
        return {
          passed: false,
          summary: `Erreur JavaScript : ${res.error?.title ?? 'Erreur'}.`,
          checks: [
            {
              label: 'Exécution sans erreur',
              passed: false,
              detail: res.error?.explanation,
            },
          ],
        };
      }

      if (assertion.type === 'output-contains') {
        const expected = assertion.expected.trim();
        const passed = res.output.some((line) =>
          assertion.caseInsensitive !== false
            ? line.toLowerCase().includes(expected.toLowerCase())
            : line.includes(expected)
        );
        checks.push({ label: assertion.label, passed });
      } else if (assertion.type === 'output-equals') {
        const joined = res.output.map((l) => l.trim()).join('\n').trim();
        const expected = assertion.expected.trim();
        const passed =
          joined === expected ||
          res.output.some((line) => line.trim() === expected);
        checks.push({ label: assertion.label, passed });
      } else if (assertion.type === 'variable-equals') {
        const lastVars =
          res.steps.length > 0 ? res.steps[res.steps.length - 1].variables : [];
        const found = lastVars.find((v) => v.name === assertion.variableName);
        const passed = found
          ? normalizeVarString(found.value) === normalizeVarString(assertion.expected) ||
            found.value.trim() === assertion.expected.trim()
          : false;
        checks.push({
          label: assertion.label,
          passed,
          detail: !passed && found ? `Actuellement : ${found.value}` : undefined,
        });
      }
    } else {
      // Web challenges primarily use code-matches; output assertions fall back gracefully
      checks.push({ label: assertion.label, passed: false });
    }
  }

  const passed = checks.length > 0 && checks.every((c) => c.passed);
  return {
    passed,
    summary: passed
      ? 'Bravo ! Tous les tests automatiques de ce défi sont validés.'
      : 'Presque ! Vérifiez les critères non cochés ci-dessous puis relancez le test.',
    checks,
  };
}

/**
 * Verifies that a generated challenge's own solution snippet actually passes
 * its declarative assertions before showing it to the learner.
 */
export function verifyGeneratedChallengeIntegrity(
  challenge: LearningChallenge,
  baseFiles: CodeFiles
): boolean {
  if (!challenge.assertions || challenge.assertions.length === 0) return false;
  const solutionFiles: CodeFiles =
    challenge.solutionFile === 'python' &&
    challenge.solutionModuleFile &&
    challenge.solutionModuleFile !== 'main.py'
      ? {
          ...baseFiles,
          pythonModules: {
            ...(baseFiles.pythonModules ?? {}),
            [challenge.solutionModuleFile]: challenge.solutionSnippet,
          },
        }
      : {
          ...baseFiles,
          [challenge.solutionFile]: challenge.solutionSnippet,
        };
  const result = verifyChallenge(challenge.id, solutionFiles, challenge);
  return result.passed;
}

/**
 * Automatically verifies a learner's code against a specific guided challenge
 * by actually executing Python or JS code and inspecting live outputs/variables.
 */
export function verifyChallenge(
  challengeId: string,
  files: CodeFiles,
  challengeObj?: LearningChallenge
): ChallengeCheckResult {
  const resolved =
    challengeObj ?? LEARNING_CHALLENGES.find((c) => c.id === challengeId);
  if (resolved?.assertions && resolved.assertions.length > 0) {
    return runDeclarativeAssertions(resolved, resolved.assertions, files);
  }

  const pyCode = files.python ?? '';
  const jsCode = files.js ?? '';
  const htmlCode = files.html ?? '';

  switch (challengeId) {
    case 'py1-budget-remise': {
      const res = runPythonProgram(pyCode);
      if (!res.ok) {
        return {
          passed: false,
          summary: `Votre script Python contient une erreur : ${res.error?.title ?? 'Erreur'}.`,
          checks: [{ label: 'Exécution sans erreur', passed: false, detail: res.error?.explanation }],
        };
      }
      const budgetVar = res.finalVariables.find((v) => v.name === 'budget');
      const qtyVar = res.finalVariables.find((v) => v.name === 'quantite');
      const resteVar = res.finalVariables.find((v) => v.name === 'reste');
      const hasBudget80 = budgetVar?.value === '80';
      const hasQty3 = qtyVar?.value === '3';
      const hasReste26 = resteVar?.value === '26' || res.output.some((l) => l.includes('26'));
      const checks = [
        { label: 'Variable budget égale à 80', passed: hasBudget80 },
        { label: 'Variable quantite égale à 3', passed: hasQty3 },
        { label: 'Reste calculé égal à 26 €', passed: hasReste26 },
      ];
      const passed = checks.every((c) => c.passed);
      return {
        passed,
        summary: passed
          ? 'Bravo ! Votre budget et votre quantité sont bien mis à jour et le reste vaut 26 €.'
          : 'Presque ! Vérifiez les critères non cochés ci-dessous.',
        checks,
      };
    }

    case 'py1-tva': {
      const res = runPythonProgram(pyCode);
      if (!res.ok) {
        return {
          passed: false,
          summary: `Erreur Python : ${res.error?.title ?? 'Erreur'}.`,
          checks: [{ label: 'Exécution sans erreur', passed: false, detail: res.error?.explanation }],
        };
      }
      const hasRemise = res.finalVariables.some((v) => v.name === 'remise' && v.value === '5');
      const hasReduced =
        res.finalVariables.some((v) => v.value === '31') ||
        res.output.some((l) => l.includes('31'));
      const checks = [
        { label: 'Variable remise = 5 créée', passed: hasRemise },
        { label: 'Nouveau total après remise calculé et affiché (31)', passed: hasReduced },
      ];
      const passed = checks.every((c) => c.passed);
      return {
        passed,
        summary: passed
          ? 'Super ! La remise a bien été appliquée et affichée.'
          : 'Vérifiez que `remise = 5` est bien déduite du total et affichée.',
        checks,
      };
    }

    case 'py2-felicitations': {
      const test19 = runPythonProgram(pyCode, ['19']);
      const test16 = runPythonProgram(pyCode, ['16']);
      if (!test19.ok) {
        return {
          passed: false,
          summary: `Erreur Python : ${test19.error?.title ?? 'Erreur'}.`,
          checks: [{ label: 'Exécution sans erreur', passed: false, detail: test19.error?.explanation }],
        };
      }
      const ok19 = test19.output.some((l) => /f[eé]licitations/i.test(l));
      const ok16 = test16.ok && test16.output.some((l) => /tr[eè]s bien/i.test(l));
      const checks = [
        { label: 'Note 19/20 → affiche « Félicitations »', passed: ok19 },
        { label: 'Note 16/20 → affiche toujours « Très bien »', passed: ok16 },
      ];
      const passed = checks.every((c) => c.passed);
      return {
        passed,
        summary: passed
          ? 'Parfait ! Vos conditions sont dans le bon ordre pour 19/20 comme pour 16/20.'
          : 'Assurez-vous de tester `note >= 18` avant `note >= 16`.',
        checks,
      };
    }

    case 'py3-ajouter-article': {
      const res = runPythonProgram(pyCode);
      if (!res.ok) {
        return {
          passed: false,
          summary: `Erreur Python : ${res.error?.title ?? 'Erreur'}.`,
          checks: [{ label: 'Exécution sans erreur', passed: false, detail: res.error?.explanation }],
        };
      }
      const panier = res.finalVariables.find((v) => v.name === 'prix_panier');
      const total = res.finalVariables.find((v) => v.name === 'total');
      const has45 = Boolean(panier?.value.includes('45'));
      const hasTotal120 = total?.value === '120';
      const checks = [
        { label: 'Liste prix_panier contient 45', passed: has45 },
        { label: 'Total cumulé égal à 120 €', passed: hasTotal120 },
      ];
      const passed = checks.every((c) => c.passed);
      return {
        passed,
        summary: passed
          ? 'Bien joué ! La boucle for a automatiquement intégré le 5e article pour atteindre 120 €.'
          : 'Ajoutez `45` dans la liste `prix_panier` puis relancez la vérification.',
        checks,
      };
    }

    case 'py3-seuil-cher': {
      const res = runPythonProgram(pyCode);
      if (!res.ok) {
        return {
          passed: false,
          summary: `Erreur Python : ${res.error?.title ?? 'Erreur'}.`,
          checks: [{ label: 'Exécution sans erreur', passed: false, detail: res.error?.explanation }],
        };
      }
      const usesMax = /\bmax\s*\(/.test(pyCode);
      const hasVar = res.finalVariables.some((v) => v.name === 'prix_max');
      const maxVal = res.finalVariables.find((v) => v.name === 'prix_max')?.value;
      const printed = maxVal ? res.output.some((l) => l.includes(maxVal)) : false;
      const checks = [
        { label: 'Utilise la fonction intégrée max(...)', passed: usesMax },
        { label: 'Variable prix_max calculée', passed: hasVar },
        { label: 'Prix maximum affiché avec print()', passed: printed },
      ];
      const passed = checks.every((c) => c.passed);
      return {
        passed,
        summary: passed
          ? 'Excellent ! Vous maîtrisez la fonction intégrée max() en Python.'
          : 'Calculez `prix_max = max(prix_panier)` puis affichez-le avec `print(...)`.',
        checks,
      };
    }

    case 'py4-ajouter-eleve': {
      const res = runPythonProgram(pyCode);
      if (!res.ok) {
        return {
          passed: false,
          summary: `Erreur Python : ${res.error?.title ?? 'Erreur'}.`,
          checks: [{ label: 'Exécution sans erreur', passed: false, detail: res.error?.explanation }],
        };
      }
      const hasFourLines = res.output.length >= 4;
      const hasLeo = res.output.some((l) => /l[eé]o/i.test(l) && l.includes('13'));
      const checks = [
        { label: 'Au moins 4 élèves affichés dans la console', passed: hasFourLines },
        { label: 'Bulletin de « Léo » affiché avec sa moyenne (13.0)', passed: hasLeo },
      ];
      const passed = checks.every((c) => c.passed);
      return {
        passed,
        summary: passed
          ? 'Bravo ! Votre boucle et vos fonctions ont traité Léo automatiquement.'
          : 'Ajoutez `"Léo": [12, 13, 14]` dans le dictionnaire `classe`.',
        checks,
      };
    }

    case 'py4-mention-excellence': {
      const res = runPythonProgram(pyCode);
      if (!res.ok) {
        return {
          passed: false,
          summary: `Erreur Python : ${res.error?.title ?? 'Erreur'}.`,
          checks: [{ label: 'Exécution sans erreur', passed: false, detail: res.error?.explanation }],
        };
      }
      const mayaExcellent = res.output.some((l) => /maya/i.test(l) && /excellent/i.test(l));
      const linaAdmis = res.output.some((l) => /lina/i.test(l) && /admis/i.test(l));
      const checks = [
        { label: 'Maya (17.0/20) reçoit le statut « Excellent »', passed: mayaExcellent },
        { label: 'Lina (15.0/20) garde le statut « Admis »', passed: linaAdmis },
      ];
      const passed = checks.every((c) => c.passed);
      return {
        passed,
        summary: passed
          ? 'Parfait ! `determiner_statut()` distingue maintenant les moyennes >= 16.'
          : 'Vérifiez que `if moyenne >= 16: return "Excellent"` est placé avant `if moyenne >= 10:`.',
        checks,
      };
    }

    case 'web1-btn-reset': {
      const hasHtmlBtn = /id\s*=\s*["']btn-reset["']/.test(htmlCode);
      const hasJsRef = /getElementById\s*\(\s*["']btn-reset["']\s*\)/.test(jsCode);
      const hasResetLogic = /compteur\s*=\s*0/.test(jsCode) && /addEventListener\s*\(\s*["']click["']/.test(jsCode);
      const checks = [
        { label: 'Bouton id="btn-reset" présent dans index.html', passed: hasHtmlBtn },
        { label: 'Bouton sélectionné en JS via getElementById("btn-reset")', passed: hasJsRef },
        { label: 'Remise à zéro de compteur reliée au clic', passed: hasResetLogic },
      ];
      const passed = checks.every((c) => c.passed);
      return {
        passed,
        summary: passed
          ? 'Super ! Votre bouton de réinitialisation est connecté entre HTML et JavaScript.'
          : 'Complétez les étapes manquantes dans index.html et script.js.',
        checks,
      };
    }

    case 'js-algo-note-20': {
      const trace = traceJavaScriptScript(jsCode);
      if (!trace.ok) {
        return {
          passed: false,
          summary: `Erreur JavaScript : ${trace.error?.title ?? 'Erreur'}.`,
          checks: [{ label: 'Exécution sans erreur', passed: false, detail: trace.error?.explanation }],
        };
      }
      const has20 = /notes\s*=\s*\[[^\]]*\b20\b[^\]]*\]/.test(jsCode);
      const avg16 = trace.output.some((l) => l.includes('16'));
      const checks = [
        { label: 'La note 20 est présente dans le tableau notes', passed: has20 },
        { label: 'La moyenne affichée vaut 16', passed: avg16 },
      ];
      const passed = checks.every((c) => c.passed);
      return {
        passed,
        summary: passed
          ? 'Bravo ! La moyenne calculée par la boucle vaut bien 16.'
          : 'Ajoutez `20` dans le tableau `notes` puis vérifiez à nouveau.',
        checks,
      };
    }

    default:
      return {
        passed: false,
        summary: 'Vérificateur introuvable pour ce défi.',
        checks: [],
      };
  }
}
