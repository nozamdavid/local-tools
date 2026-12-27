import { beforeEach, describe, expect, it, vi } from 'vitest';
import { decodeImage, imageToCanvas } from '../../../lib/image';
import { signatureToPng } from './signatureImage';

vi.mock('../../../lib/image', () => ({
  decodeImage: vi.fn(),
  imageToCanvas: vi.fn((_image: unknown, width: number, height: number) => ({
    width,
    height,
    toDataURL: (type: string) => `data:${type};base64,`,
  })),
}));

const decoded = (width: number, height: number) => vi.mocked(decodeImage).mockResolvedValue({ width, height } as HTMLImageElement);

beforeEach(() => vi.clearAllMocks());

describe('signatureToPng', () => {
  it.each([
    ['signature.jpg', 'image/jpeg'],
    ['signature.webp', 'image/webp'],
    ['signature.png', 'image/png'],
  ])('converts %s to PNG at its own size', async (name, type) => {
    decoded(400, 100);
    const { url, aspect } = await signatureToPng(new File(['x'], name, { type }));
    expect(url).toMatch(/^data:image\/png;/);
    expect(aspect).toBe(0.25);
    expect(vi.mocked(imageToCanvas).mock.calls[0].slice(1)).toEqual([400, 100]);
  });

  it('shrinks large photos', async () => {
    decoded(4000, 3000);
    await signatureToPng(new File(['x'], 'photo.jpg', { type: 'image/jpeg' }));
    expect(vi.mocked(imageToCanvas).mock.calls[0].slice(1)).toEqual([1600, 1200]);
  });

  it('draws small vector signatures at full size', async () => {
    decoded(160, 40);
    await signatureToPng(new File(['<svg/>'], 'signature.svg', { type: 'image/svg+xml' }));
    expect(vi.mocked(imageToCanvas).mock.calls[0].slice(1)).toEqual([1600, 400]);
  });
});
