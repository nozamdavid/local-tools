import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { expect, it } from 'vitest';

const HEX = /#[0-9a-f]{3,8}\b/i;
const TINTED = /\b(?:rgba?|hsla?)\((?!\s*(?:0[\s,]+0[\s,]+0|255[\s,]+255[\s,]+255)\b)/i;
const NAMED = /:\s*(?:white|black|red|green|blue|orange|gr[ae]y)\s*;/i;

function files(directory: string, suffix: string): string[] {
  return fs
    .readdirSync(directory, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith(suffix))
    .map((file) => path.join(directory, file));
}

it('keeps fixed colours out of CSS modules', () => {
  const found = files('src', '.module.css').flatMap((file) =>
    fs
      .readFileSync(file, 'utf8')
      .split('\n')
      .flatMap((line, index) =>
        HEX.test(line) || TINTED.test(line) || NAMED.test(line) || line.includes(':global(.dark)')
          ? [`${file}:${index + 1} ${line.trim()}`]
          : [],
      ),
  );
  expect(found).toEqual([]);
});

it('keeps fixed colours out of inline styles', () => {
  const found: string[] = [];
  for (const file of files('src', '.tsx')) {
    const source = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const check = (value: ts.Node) => {
      if (ts.isConditionalExpression(value)) {
        check(value.whenTrue);
        check(value.whenFalse);
      } else if (ts.isStringLiteral(value) && (HEX.test(value.text) || TINTED.test(value.text))) {
        found.push(`${file}:${source.getLineAndCharacterOfPosition(value.getStart()).line + 1} ${value.text}`);
      }
    };
    const visit = (node: ts.Node, inStyle: boolean) => {
      const style = inStyle || (ts.isJsxAttribute(node) && node.name.getText() === 'style');
      if (style && ts.isPropertyAssignment(node)) check(node.initializer);
      ts.forEachChild(node, (child) => visit(child, style));
    };
    visit(source, false);
  }
  expect(found).toEqual([]);
});
