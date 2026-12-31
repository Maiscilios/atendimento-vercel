import type { StudioVideoMimeType } from '../../../shared/panelTypes';

const ALLOWED_VIDEO_TYPES: ReadonlySet<string> = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
]);

export const MAX_STUDIO_VIDEO_BYTES = 25 * 1024 * 1024;

export function validateVideoFileForUpload(file: File): {
  file: File;
  mimeType: StudioVideoMimeType;
} {
  let mimeType: StudioVideoMimeType | null = null;
  if (ALLOWED_VIDEO_TYPES.has(file.type)) {
    mimeType = file.type as StudioVideoMimeType;
  } else {
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.mp4')) mimeType = 'video/mp4';
    else if (lower.endsWith('.webm')) mimeType = 'video/webm';
    else if (lower.endsWith('.mov')) mimeType = 'video/quicktime';
  }

  if (!mimeType) {
    throw new Error(
      'Formato de vídeo inválido. Envie arquivos MP4, WebM ou MOV.',
    );
  }
  if (file.size === 0) {
    throw new Error('O arquivo de vídeo está vazio.');
  }
  if (file.size > MAX_STUDIO_VIDEO_BYTES) {
    throw new Error('O vídeo excede o limite máximo de 25 MB.');
  }
  return { file, mimeType };
}

/**
 * Safely converts standard YouTube watch/shorts/youtu.be links into a
 * privacy-enhanced embed URL, or returns null for non-YouTube URLs.
 */
export function getSafeYouTubeEmbedUrl(rawUrl: string | null): string | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    let videoId: string | null = null;
    if (host === 'youtu.be') {
      videoId = parsed.pathname.slice(1).split('/')[0] || null;
    } else if (host === 'youtube.com' || host === 'm.youtube.com') {
      if (parsed.pathname === '/watch') {
        videoId = parsed.searchParams.get('v');
      } else if (
        parsed.pathname.startsWith('/shorts/') ||
        parsed.pathname.startsWith('/embed/')
      ) {
        videoId = parsed.pathname.split('/')[2] || null;
      }
    }
    if (videoId && /^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
      return `https://www.youtube-nocookie.com/embed/${videoId}`;
    }
    return null;
  } catch {
    return null;
  }
}

export function isDirectVideoFileUrl(rawUrl: string | null): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }
    const lowerPath = parsed.pathname.toLowerCase();
    return (
      lowerPath.endsWith('.mp4') ||
      lowerPath.endsWith('.webm') ||
      lowerPath.endsWith('.mov')
    );
  } catch {
    return false;
  }
}

export function isSafeHttpUrl(rawUrl: string | null): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
