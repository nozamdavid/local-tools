import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { beforeAll, expect, it } from 'vitest';
import { describeError } from './errors';
import { LOCALES, loadLocale, messagesByLocale, translateMessage } from './i18n';

const TRANSLATORS = /^(?:t|translate|translateMessage)$/;
const PLACEHOLDER_VALUE = '7';

/** Broken invariants, superseded work and codes that callers handle. None of them becomes interface text. */
const INTERNAL = new Set([
  'AVIF client disposed.',
  'JXL client disposed.',
  'Unexpected worker encode response',
  'Unexpected worker decode response',
  'Unsupported request type: 7',
  'Pixel buffer size does not match specified dimensions.',
  'encodeIco needs at least one canvas.',
  'A video range refers to an invalid source index.',
  'Preview cancelled.',
  'HTTP 7',
  'Sample unavailable',
  'Frame unavailable',
]);

interface Found {
  where: string;
  text: string;
  thrown: boolean;
}

function sourceFiles(directory: string): string[] {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) return entry.name === 'locales' ? [] : sourceFiles(file);
    return /\.tsx?$/.test(file) && !/\.(?:test|verify|d)\.tsx?$|[\\/]verify\.ts$/.test(file) ? [file] : [];
  });
}

function literalText(node: ts.Node): string | null {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (ts.isTemplateExpression(node)) {
    return node.head.text + node.templateSpans.map((span) => PLACEHOLDER_VALUE + span.literal.text).join('');
  }
  return null;
}

/** Literals that can become the value of an expression, skipping those already passed to a translator. */
function resultLiterals(node: ts.Node, visit: (node: ts.Node, text: string) => void) {
  const text = literalText(node);
  if (text !== null) visit(node, text);
  else if (ts.isConditionalExpression(node)) {
    resultLiterals(node.whenTrue, visit);
    resultLiterals(node.whenFalse, visit);
  } else if (ts.isParenthesizedExpression(node)) resultLiterals(node.expression, visit);
  else if (
    ts.isBinaryExpression(node) &&
    (node.operatorToken.kind === ts.SyntaxKind.BarBarToken || node.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken)
  ) {
    resultLiterals(node.left, visit);
    resultLiterals(node.right, visit);
  }
}

function collectMessages(): Found[] {
  const found: Found[] = [];
  for (const file of sourceFiles('src')) {
    const kind = file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
    const source = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, kind);
    const add = (thrown: boolean) => (node: ts.Node, text: string) => {
      // Lowercase single words are state names.
      if (!/\p{L}{2}/u.test(text) || (thrown && /^[a-z-]+$/.test(text))) return;
      found.push({ where: `${file}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}`, text, thrown });
    };
    const visit = (node: ts.Node) => {
      if (ts.isNewExpression(node) && /Error$/.test(node.expression.getText()) && node.arguments?.[0]) {
        resultLiterals(node.arguments[0], add(true));
      } else if (ts.isCallExpression(node)) {
        const name = node.expression.getText();
        if (/^(?:describeError|notifyError)$/.test(name) && node.arguments[1]) resultLiterals(node.arguments[1], add(true));
        else if (TRANSLATORS.test(name) && node.arguments[0]) resultLiterals(node.arguments[0], add(false));
        else if (/^set\w*Error(?:Message)?$/.test(name) && node.arguments[0]) resultLiterals(node.arguments[0], add(true));
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  return found;
}

beforeAll(async () => {
  await Promise.all(LOCALES.map((locale) => loadLocale(locale)));
});

it('has a translation in every locale for error text and translated literals', () => {
  const missing = new Set<string>();
  for (const { where, text, thrown } of collectMessages()) {
    if (INTERNAL.has(text)) continue;
    const english = thrown ? describeError(new Error(text)) : text;
    const covered = LOCALES.every(
      (locale) => locale === 'en' || Object.hasOwn(messagesByLocale[locale], english) || translateMessage(english, locale) !== english,
    );
    if (!covered) missing.add(`${where} ${text}`);
  }
  expect([...missing]).toEqual([]);
});
