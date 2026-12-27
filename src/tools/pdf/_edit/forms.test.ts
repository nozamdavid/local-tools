import fs from 'node:fs';
import { PDFBool, PDFDocument, PDFName } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyFormValues } from './forms';

beforeEach(() => {
  vi.stubGlobal('fetch', async () => new Response(fs.readFileSync('node_modules/pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf')));
});

async function blankForm(): Promise<PDFDocument> {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([400, 400]);
  const form = pdf.getForm();
  form.createTextField('name').addToPage(page, { x: 20, y: 320, width: 300, height: 24 });
  form.createTextField('city').addToPage(page, { x: 20, y: 280, width: 300, height: 24 });
  const role = form.createDropdown('role');
  role.addOptions(['Guest', 'Admin']);
  role.addToPage(page, { x: 20, y: 240, width: 300, height: 24 });
  form.createCheckBox('terms').addToPage(page, { x: 20, y: 200, width: 16, height: 16 });
  return PDFDocument.load(await pdf.save());
}

async function save(pdf: PDFDocument) {
  const bytes = await pdf.save({ updateFieldAppearances: false });
  return { bytes, pdf: await PDFDocument.load(bytes) };
}

async function pageText(bytes: Uint8Array): Promise<string> {
  const pdf = await getDocument({ data: bytes.slice() }).promise;
  const { items } = await (await pdf.getPage(1)).getTextContent();
  await pdf.loadingTask.destroy();
  return items.map((item) => ('str' in item ? item.str : '')).join('|');
}

describe('applyFormValues', () => {
  it('flattens Cyrillic and Latin values into the page', async () => {
    const pdf = await blankForm();
    await expect(applyFormValues(pdf, { name: 'Иван Петров', city: 'Málaga', role: 'Admin', terms: true }, true)).resolves.toEqual([]);
    const saved = await save(pdf);
    expect(saved.pdf.getForm().getFields()).toEqual([]);
    const text = await pageText(saved.bytes);
    expect(text).toContain('Иван Петров');
    expect(text).toContain('Málaga');
    expect(text).toContain('Admin');
  });

  it('keeps values it has no font for and leaves drawing them to the reader', async () => {
    const pdf = await blankForm();
    await expect(applyFormValues(pdf, { name: '田中', city: 'Иваново' })).resolves.toEqual(['name']);
    const form = (await save(pdf)).pdf.getForm();
    expect(form.getTextField('name').getText()).toBe('田中');
    expect(form.getTextField('city').getText()).toBe('Иваново');
    expect(form.acroForm.dict.get(PDFName.of('NeedAppearances'))).toBe(PDFBool.True);
    expect(form.getTextField('name').acroField.getWidgets()[0].getAppearances()?.normal).toBeUndefined();
    expect(form.getTextField('city').acroField.getWidgets()[0].getAppearances()?.normal).toBeDefined();
  });

  it('reports the fields that cannot be flattened', async () => {
    await expect(applyFormValues(await blankForm(), { name: '田中', city: 'Oslo' }, true)).rejects.toThrow(
      /cannot be drawn.*name\. Turn off/,
    );
  });

  it('reports a failed flatten', async () => {
    const pdf = await blankForm();
    vi.spyOn(pdf.getForm(), 'flatten').mockImplementation(() => {
      throw new Error('Could not find page for PDFRef');
    });
    await expect(applyFormValues(pdf, { name: 'Ana' }, true)).rejects.toThrow('The form fields could not be flattened.');
  });

  it('flattens unchecked boxes and unsigned signatures that have no appearance', async () => {
    const pdf = await blankForm();
    const form = pdf.getForm();
    const appearances = form.getCheckBox('terms').acroField.getWidgets()[0].getAppearances();
    (appearances?.normal as { delete?: (key: PDFName) => void }).delete?.(PDFName.of('Off'));
    const { context } = pdf;
    const signature = context.register(
      context.obj({ Type: 'Annot', Subtype: 'Widget', FT: 'Sig', T: 'signature', Rect: [20, 100, 200, 140], P: pdf.getPage(0).ref }),
    );
    pdf.getPage(0).node.addAnnot(signature);
    form.acroForm.addField(signature);

    await applyFormValues(pdf, { terms: false }, true);
    expect((await save(pdf)).pdf.getForm().getFields()).toEqual([]);
  });
});
