import { describe, expect, it } from 'vitest';
import { escapeHtml, insertFirstInHead, sanitizeCssText } from './inertMarkup';

const PNG = 'data:image/png;base64,AAAA';

describe('sanitizeCssText', () => {
  it.each([
    ['a quoted URL that contains a closing parenthesis', 'a{background:url("https://evil.example/a)b.png")}'],
    ['a single-quoted URL', "a{background:url('https://evil.example/x')}"],
    ['an unquoted URL', 'a{background:url( https://evil.example/x )}'],
    ['an escaped URL', 'a{background:url(ht\\tps\\:\\/\\/evil.example/x)}'],
    ['an escaped function name', 'a{background:u\\72 l(https://evil.example/x)}'],
    ['a comment open delimiter before the function', 'a{--x:<!--url(https://evil.example/x)}'],
    ['a string argument of image-set', 'a{background:image-set("https://evil.example/x" 1x)}'],
    ['the src function', 'a{background:src("https://evil.example/x")}'],
    ['a string import', '@import "https://evil.example/x.css";'],
    ['a URL import split by a comment', '@import/**/url(https://evil.example/x.css) screen;'],
    ['an escaped import', '@\\69mport "https://evil.example/x.css";'],
    ['a string that hides a line continuation', 'a{content:"x\\\r\n"; background:url(https://evil.example/x) "}'],
    ['an unterminated URL', 'a{background:url("https://evil.example/x'],
  ])('removes %s', (_label, css) => {
    expect(sanitizeCssText(css)).not.toContain('evil.example');
  });

  it('blocks a custom property that would supply an image-set URL', () => {
    expect(sanitizeCssText('a{--x:"https://evil.example/x";background:image-set(var(--x) 1x)}')).toContain('image-set(blocked(--x) 1x)');
  });

  it('keeps embedded images, fragments, strings and ordinary functions', () => {
    const css = `a{background:url("${PNG}") , linear-gradient(red, rgb(0 0 0 / 50%));clip-path:url("#shape");content:"url(x)";width:calc(1px + var(--w))}`;
    expect(sanitizeCssText(css)).toBe(css);
  });

  it('escapes a decoded URL so it cannot leave the string or the style element', () => {
    const css = sanitizeCssText(`a{background:url(${PNG}\\22 \\29 \\3c \\2f style\\3e )}`);
    expect(css).not.toMatch(/<|AAAA"\)/);
    expect(css).toContain('AAAA\\22 )\\3c /style\\3e ');
  });

  it('routes every reference through the resolver', () => {
    const seen: string[] = [];
    const css = sanitizeCssText('@import "a.css" screen; a{background:url(b.png);mask:image-set("c.png" 1x)}', (url) => {
      seen.push(url);
      return `./assets/${url}`;
    });
    expect(seen).toEqual(['a.css', 'b.png', 'c.png']);
    expect(css).toContain('@import url("./assets/a.css") screen;');
  });
});

describe('insertFirstInHead', () => {
  it('ignores a head tag inside a comment', () => {
    const html = insertFirstInHead('<!-- <head> --><html><head><title>x</title></head></html>', '<meta>');
    expect(html).toBe('<!-- <head> --><html><head>\n  <meta><title>x</title></head></html>');
  });

  it.each([
    '<img src=x><head></head>',
    '<html a=b"c><img src=x> "><head></head>',
    '<!--><img src=x><!-- --><head></head>',
    '\u00a0<head></head>',
    '<p>No head</p>',
  ])('puts the markup first when content could come before the head: %s', (html) => {
    expect(insertFirstInHead(html, '<meta>')).toBe(`<meta>${html}`);
  });

  it('keeps the doctype first', () => {
    expect(insertFirstInHead('<!doctype html><p>x</p>', '<meta>')).toBe('<!doctype html>\n  <meta><p>x</p>');
  });
});

it('escapes markup in text', () => {
  expect(escapeHtml(`</title><script>"&'`)).toBe('&#60;/title&#62;&#60;script&#62;&#34;&#38;&#39;');
});
