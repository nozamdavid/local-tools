import { decodeImage, imageToCanvas } from '../../../lib/image';

/** Longest side of the embedded image. It prints sharply at any size a signature can take on the page. */
const MAX_SIDE = 1600;

const isSvg = (file: File) => file.type === 'image/svg+xml' || /\.svg$/i.test(file.name);

/** Converts an uploaded signature to a PNG data URL. The signing step embeds only PNG. */
export async function signatureToPng(file: File): Promise<{ url: string; aspect: number }> {
  const image = await decodeImage(file);
  const fit = MAX_SIDE / Math.max(image.width, image.height);
  // Vector signatures are drawn at full size. Photos are only made smaller.
  const scale = isSvg(file) ? fit : Math.min(1, fit);
  const canvas = imageToCanvas(image, image.width * scale, image.height * scale);
  return { url: canvas.toDataURL('image/png'), aspect: canvas.height / canvas.width };
}
