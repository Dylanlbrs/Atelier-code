import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPreviewDocument,
  parsePastedProgram,
  tokenizeLine,
} from './codeRunner';

test('parsePastedProgram extracts HTML, CSS, and JS from a full HTML document', () => {
  const input = `<!doctype html>
<html>
  <head>
    <style>
      h1 { color: red; }
    </style>
  </head>
  <body>
    <h1>Bonjour</h1>
    <script>
      console.log("ok");
    </script>
  </body>
</html>`;

  const res = parsePastedProgram(input);
  assert.equal(res.mode, 'web');
  assert.equal(res.detectedType, 'Document HTML complet');
  assert.equal(res.files.html, '<h1>Bonjour</h1>');
  assert.equal(res.files.css, 'h1 { color: red; }');
  assert.equal(res.files.js, 'console.log("ok");');
});

test('parsePastedProgram detects standalone JavaScript scripts', () => {
  const input = `const x = 42;\nfunction double(n) { return n * 2; }\nconsole.log(double(x));`;
  const res = parsePastedProgram(input);
  assert.equal(res.mode, 'script');
  assert.equal(res.defaultFile, 'js');
  assert.match(res.files.js, /function double/);
});

test('parsePastedProgram detects standalone CSS stylesheets', () => {
  const input = `.boite {\n  padding: 16px;\n  color: #111;\n}`;
  const res = parsePastedProgram(input);
  assert.equal(res.mode, 'web');
  assert.equal(res.defaultFile, 'css');
  assert.match(res.files.css, /padding: 16px/);
});

test('buildPreviewDocument escapes closing script tags in user JS and injects runId', () => {
  const doc = buildPreviewDocument(
    {
      html: '<p>Test</p>',
      css: 'p { color: blue; }',
      js: 'const s = "</script>"; console.log(s);',
    },
    'web',
    'run-123'
  );
  assert.ok(doc.includes('"run-123"'));
  assert.ok(doc.includes('<\\/script>'));
  assert.ok(doc.includes('<p>Test</p>'));
});

test('tokenizeLine produces syntax tokens for HTML, CSS, and JS', () => {
  const htmlTokens = tokenizeLine('<h1 class="titre">Salut</h1>', 'html');
  assert.ok(htmlTokens.some((t) => t.type === 'tag' && t.text === '<h1'));
  assert.ok(htmlTokens.some((t) => t.type === 'attr' && t.text === 'class'));
  assert.ok(htmlTokens.some((t) => t.type === 'string' && t.text === '"titre"'));

  const jsTokens = tokenizeLine('const total = 10; // note', 'js');
  assert.ok(jsTokens.some((t) => t.type === 'keyword' && t.text === 'const'));
  assert.ok(jsTokens.some((t) => t.type === 'number' && t.text === '10'));
  assert.ok(jsTokens.some((t) => t.type === 'comment' && t.text === '// note'));
});
