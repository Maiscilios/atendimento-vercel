import type { WorkCatalogMimeType } from '../../../shared/panelTypes';

const ALLOWED_TYPES: ReadonlySet<string> = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const MAX_DIMENSION_PX = 1400;
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
const COMPRESSION_QUALITY = 0.84;

function normalizeAllowedMime(type: string): WorkCatalogMimeType | null {
  if (ALLOWED_TYPES.has(type)) {
    return type as WorkCatalogMimeType;
  }
  return null;
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Não foi possível ler a imagem selecionada.'));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: WorkCatalogMimeType,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

/**
 * Validates and compresses/resizes large phone photos before upload so
 * gallery images remain crisp while uploading quickly over mobile networks.
 */
export async function prepareImageForUpload(file: File): Promise<{
  blob: Blob;
  mimeType: WorkCatalogMimeType;
}> {
  const originalMime = normalizeAllowedMime(file.type);
  if (!originalMime) {
    throw new Error(
      'Formato inválido. Selecione fotos nos formatos JPG, PNG ou WebP.',
    );
  }

  let img: HTMLImageElement;
  try {
    img = await loadImageElement(file);
  } catch (err) {
    if (file.size <= MAX_UPLOAD_BYTES) {
      return { blob: file, mimeType: originalMime };
    }
    throw err;
  }

  const width = img.naturalWidth || img.width;
  const height = img.naturalHeight || img.height;

  // Already compact and within bounds — keep untouched.
  if (
    Math.max(width, height) <= MAX_DIMENSION_PX &&
    file.size <= 700 * 1024
  ) {
    return { blob: file, mimeType: originalMime };
  }

  const scale = Math.min(1, MAX_DIMENSION_PX / Math.max(width, height));
  const targetWidth = Math.max(1, Math.round(width * scale));
  const targetHeight = Math.max(1, Math.round(height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    if (file.size <= MAX_UPLOAD_BYTES) {
      return { blob: file, mimeType: originalMime };
    }
    throw new Error('Não foi possível processar a imagem para envio.');
  }

  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  const preferredMime: WorkCatalogMimeType =
    originalMime === 'image/png' && file.size <= 900 * 1024
      ? 'image/png'
      : 'image/webp';

  let blob = await canvasToBlob(canvas, preferredMime, COMPRESSION_QUALITY);
  let outputMime: WorkCatalogMimeType = preferredMime;

  if (!blob || blob.type !== preferredMime) {
    blob = await canvasToBlob(canvas, 'image/jpeg', COMPRESSION_QUALITY);
    outputMime = 'image/jpeg';
  }

  if (!blob || blob.size === 0) {
    if (file.size <= MAX_UPLOAD_BYTES) {
      return { blob: file, mimeType: originalMime };
    }
    throw new Error('Não foi possível preparar a imagem para envio.');
  }

  if (blob.size > MAX_UPLOAD_BYTES) {
    const smallerBlob = await canvasToBlob(canvas, 'image/jpeg', 0.7);
    if (smallerBlob && smallerBlob.size <= MAX_UPLOAD_BYTES) {
      return { blob: smallerBlob, mimeType: 'image/jpeg' };
    }
    throw new Error('A imagem excede o limite de 4 MB mesmo após otimização.');
  }

  return { blob, mimeType: outputMime };
}
