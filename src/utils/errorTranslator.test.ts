import assert from 'node:assert/strict';
import test from 'node:test';
import { translateErrorToFrench } from './errorTranslator';

test('translateErrorToFrench translates common Python errors into plain French', () => {
  const nameErr = translateErrorToFrench("NameError: name 'score' is not defined", 'python', 4);
  assert.equal(nameErr.errorType, 'NameError');
  assert.match(nameErr.title, /score/);
  assert.equal(nameErr.line, 4);

  const indentErr = translateErrorToFrench('IndentationError: unexpected indent', 'python', 3);
  assert.equal(indentErr.errorType, 'IndentationError');
  assert.match(indentErr.suggestion, /4 espaces/i);

  const syntaxErr = translateErrorToFrench("SyntaxError: expected ':'", 'python', 2);
  assert.equal(syntaxErr.errorType, 'SyntaxError');
  assert.match(syntaxErr.suggestion, /:/);

  const indexErr = translateErrorToFrench('IndexError: list index out of range', 'python', 5);
  assert.equal(indexErr.errorType, 'IndexError');
  assert.match(indexErr.explanation, /indice 0/i);
});

test('translateErrorToFrench translates common JavaScript errors into plain French', () => {
  const refErr = translateErrorToFrench('ReferenceError: total is not defined', 'js', 7);
  assert.equal(refErr.errorType, 'ReferenceError');
  assert.match(refErr.title, /total/);

  const nullErr = translateErrorToFrench(
    "TypeError: Cannot read properties of null (reading 'addEventListener')",
    'js',
    12
  );
  assert.equal(nullErr.errorType, 'TypeError');
  assert.match(nullErr.title, /HTML introuvable/i);
  assert.match(nullErr.suggestion, /getElementById/i);

  const constErr = translateErrorToFrench('TypeError: Assignment to constant variable.', 'js', 5);
  assert.equal(constErr.errorType, 'TypeError');
  assert.match(constErr.suggestion, /let/);
});
