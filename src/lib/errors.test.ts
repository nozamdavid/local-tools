import { afterEach, describe, it, expect } from 'vitest';
import { describeError } from './errors';
import { loadLocale, setLocale } from './i18n';

afterEach(() => setLocale('en'));

describe('describeError', () => {
  it('returns a generic message for empty input', () => {
    expect(describeError(null)).toBe('An unexpected error occurred.');
    expect(describeError(undefined)).toBe('An unexpected error occurred.');
    expect(describeError('   ')).toBe('An unexpected error occurred.');
  });

  it('maps an AVIF encoder failure', () => {
    expect(describeError('This browser cannot encode AVIF images')).toContain('AVIF encoding is unsupported');
  });

  it('maps a HEIC decode failure', () => {
    expect(describeError('HEIC/HEIF decode failure: could not decode "photo.HEIC"')).toContain('HEIC/HEIF decode failure');
  });

  it('maps a JPEG XL decode failure', () => {
    expect(describeError('Failed to decode JPEG XL image: corrupted codestream')).toContain('JPEG XL decode failure');
  });

  it('maps unreadable media and missing encoders', () => {
    expect(describeError('[mov,mp4 @ 0x1] Invalid data found when processing input')).toContain('Unsupported or corrupt media');
    expect(describeError('Encoder not found: libx265')).toContain('Encoder not found');
  });

  it('maps memory and canvas failures', () => {
    expect(describeError('RangeError: Array buffer allocation failed')).toContain('Out of memory');
    expect(describeError('Canvas 2D is not available in this browser.')).toContain('Canvas 2D is not available');
  });

  it('maps corrupt image errors', () => {
    expect(describeError('This image could not be decoded. The file may be corrupt.')).toContain('Unreadable or corrupt image');
  });

  it('does not report encoder and engine load failures as unreadable files', () => {
    expect(describeError('Failed to encode JPEG XL image: Unknown encoding error')).toContain('Failed to encode JPEG XL image');
    expect(describeError('Failed to load JXL decoder WASM asset: Not Found')).toContain('Failed to load JXL decoder');
  });

  it('localizes mapped, thrown and fallback text', async () => {
    await loadLocale('es');
    setLocale('es');
    expect(describeError(new Error('Invalid data found when processing input'))).toContain('Archivo multimedia dañado');
    expect(describeError(new Error('This file does not contain a video track.'))).toBe('Este archivo no contiene ninguna pista de vídeo.');
    expect(describeError(new Error(''), 'Failed to open the PDF.')).toBe('No se pudo abrir el PDF.');
  });

  it('reads a message property from non-Error objects', () => {
    expect(describeError({ message: 'custom failure' })).toBe('custom failure');
  });

  it('preserves an unmapped message', () => {
    expect(describeError(new Error('Special custom error occurred.'))).toBe('Special custom error occurred.');
  });
});
