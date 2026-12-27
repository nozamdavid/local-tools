import { useEffect, useRef, type CSSProperties } from 'react';

interface DecodedImageProps {
  image: HTMLImageElement;
  alt: string;
  className?: string;
  style?: CSSProperties;
}

/**
 * Shows an image from `decodeImage`. Its object URL is revoked after decoding, so a new `<img>` with the
 * same `src` stays blank. HEIC and JPEG XL files cannot be shown from their own bytes either.
 */
export function DecodedImage({ image, alt, className, style }: DecodedImageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    canvas.getContext('2d')?.drawImage(image, 0, 0);
  }, [image]);

  return <canvas ref={canvasRef} role="img" aria-label={alt} className={className} style={style} />;
}
