import {
  PDFBool,
  PDFButton,
  PDFCheckBox,
  PDFDict,
  PDFDocument,
  PDFDropdown,
  PDFName,
  PDFOptionList,
  PDFRadioGroup,
  PDFTextField,
  type PDFField,
  type PDFForm,
} from 'pdf-lib';
import { translate } from '../../../lib/i18n';
import { embedStandardFont, embedUnicodeFont } from '../_fonts/textFont';
import type { FormFieldInfo } from './types';

/**
 * Extracts all form fields from a PDF document.
 * Returns an empty array if the document does not contain an AcroForm.
 */
export function extractFormFields(doc: PDFDocument): FormFieldInfo[] {
  try {
    const form = doc.getForm();
    const fields = form.getFields();
    const results: FormFieldInfo[] = [];

    for (const field of fields) {
      const name = field.getName();

      if (field instanceof PDFTextField) {
        results.push({
          name,
          type: 'text',
          isMultiline: field.isMultiline(),
          isPassword: field.isPassword(),
          isReadOnly: field.isReadOnly(),
          value: field.getText() ?? '',
        });
      } else if (field instanceof PDFCheckBox) {
        results.push({
          name,
          type: 'checkbox',
          isReadOnly: field.isReadOnly(),
          value: field.isChecked(),
        });
      } else if (field instanceof PDFRadioGroup) {
        results.push({
          name,
          type: 'radio',
          isReadOnly: field.isReadOnly(),
          value: field.getSelected() ?? '',
          options: field.getOptions(),
        });
      } else if (field instanceof PDFDropdown) {
        results.push({
          name,
          type: 'dropdown',
          isReadOnly: field.isReadOnly(),
          value: field.getSelected()[0] ?? '',
          options: field.getOptions(),
        });
      } else if (field instanceof PDFOptionList) {
        results.push({
          name,
          type: 'list',
          isReadOnly: field.isReadOnly(),
          value: field.getSelected(),
          options: field.getOptions(),
        });
      }
    }

    return results;
  } catch {
    return [];
  }
}

/** The text that a field shows, which its font has to cover. */
function shownText(field: PDFField): string {
  if (field instanceof PDFTextField) return field.getText() ?? '';
  if (field instanceof PDFDropdown) return field.getSelected().join(' ');
  if (field instanceof PDFOptionList) return field.getOptions().join(' ');
  if (field instanceof PDFButton) {
    const captions = field.acroField.getWidgets().map((widget) => widget.getAppearanceCharacteristics()?.getCaptions());
    return captions.flatMap((caption) => (caption ? [caption.normal, caption.rollover, caption.down] : [])).join('');
  }
  return '';
}

/**
 * Draws the changed fields, and returns the names of those with characters that no embedded font has.
 * Their old appearance is removed, and the PDF asks the reader to draw them.
 */
async function drawFields(doc: PDFDocument, form: PDFForm): Promise<string[]> {
  const standard = await embedStandardFont(doc);
  let unicode: Awaited<ReturnType<typeof embedUnicodeFont>> | undefined;
  const undrawn: string[] = [];

  for (const field of form.getFields()) {
    if (!field.needsAppearancesUpdate()) continue;
    const text = shownText(field);
    const choice = standard.supports(text) ? standard : (unicode ??= await embedUnicodeFont(doc));
    if (choice.supports(text)) {
      field.defaultUpdateAppearances(choice.font);
      continue;
    }
    for (const widget of field.acroField.getWidgets()) widget.dict.delete(PDFName.of('AP'));
    undrawn.push(field.getName());
  }

  if (undrawn.length > 0) form.acroForm.dict.set(PDFName.of('NeedAppearances'), PDFBool.True);
  return undrawn;
}

/** Gives an empty appearance to states that show nothing, such as an unsigned signature. pdf-lib cannot flatten without one. */
function addEmptyAppearances(doc: PDFDocument, form: PDFForm): void {
  const empty = doc.context.register(doc.context.formXObject([]));
  for (const field of form.getFields()) {
    for (const widget of field.acroField.getWidgets()) {
      const normal = widget.getAppearances()?.normal;
      if (!normal) widget.setNormalAppearance(empty);
      else if (normal instanceof PDFDict && !normal.has(PDFName.of('Off'))) normal.set(PDFName.of('Off'), empty);
    }
  }
}

/**
 * Applies values to form fields in a PDF document and optionally flattens them.
 * Returns the names of fields that the PDF reader has to draw itself. Save the document with
 * `updateFieldAppearances: false`, because pdf-lib would otherwise redraw them with Helvetica.
 */
export async function applyFormValues(
  doc: PDFDocument,
  values: Record<string, string | boolean | string[]>,
  flatten = false,
): Promise<string[]> {
  const form = doc.getForm();

  for (const [name, val] of Object.entries(values)) {
    try {
      const field = form.getField(name);

      if (field instanceof PDFTextField && typeof val === 'string') {
        field.setText(val);
      } else if (field instanceof PDFCheckBox && typeof val === 'boolean') {
        if (val) field.check();
        else field.uncheck();
      } else if (field instanceof PDFRadioGroup && typeof val === 'string') {
        if (val) field.select(val);
      } else if (field instanceof PDFDropdown && typeof val === 'string') {
        if (val) field.select(val);
      } else if (field instanceof PDFOptionList) {
        const listVal = Array.isArray(val) ? val : [String(val)];
        field.select(listVal);
      }
    } catch {
      // Ignore errors for individual fields that may be missing or locked
    }
  }

  const undrawn = await drawFields(doc, form);
  if (!flatten) return undrawn;

  if (undrawn.length > 0) {
    throw new Error(
      translate('These fields have characters that cannot be drawn into the page: {fields}. Turn off flattening and try again.', {
        fields: undrawn.join(', '),
      }),
    );
  }
  addEmptyAppearances(doc, form);
  try {
    form.flatten({ updateFieldAppearances: false });
  } catch (cause) {
    throw new Error('The form fields could not be flattened. Turn off flattening and try again.', { cause });
  }
  return [];
}
