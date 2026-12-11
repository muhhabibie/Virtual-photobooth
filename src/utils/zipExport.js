import JSZip from 'jszip';
import { renderMasterPhotoStrip, renderBotanicalWeddingStrip } from './stripRenderer';
import { generatePhotostripVideo } from './videoGenerator';
import { getEventHeaderTitle, getEventDisplayName } from './eventHeader';
import { MITUFAYA_FRAMES, getEventGraphicFrames, getCachedFrameImage } from '../data/eventFrames';

/**
 * Sanitize strings for safe filesystem filenames across Windows, macOS, and Linux
 */
export function sanitizeFilename(str) {
  if (!str) return '';
  return str
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
    .replace(/\s+/g, ' ');
}

/**
 * Convert Data URL (Base64) or remote HTTP URL into an ArrayBuffer / Uint8Array
 */
async function getAssetBinary(url) {
  if (!url) return null;

  // Case 1: Base64 Data URL
  if (url.startsWith('data:')) {
    const parts = url.split(',');
    const binaryStr = atob(parts[1]);
    const len = binaryStr.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binaryStr.charCodeAt(i);
    }
    return bytes;
  }

  // Case 2: Remote URL (Firebase Storage / Unsplash / Web)
  try {
    const res = await fetch(url, { mode: 'cors' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buffer = await res.arrayBuffer();
    return new Uint8Array(buffer);
  } catch (err) {
    // Canvas fallback if remote CORS is restricted
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth || 600;
          canvas.height = img.naturalHeight || 800;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0);
          canvas.toBlob((blob) => {
            if (!blob) return resolve(null);
            const reader = new FileReader();
            reader.onloadend = () => {
              const resStr = reader.result;
              const b64 = resStr.split(',')[1];
              const bin = atob(b64);
              const u8 = new Uint8Array(bin.length);
              for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
              resolve(u8);
            };
            reader.readAsDataURL(blob);
          }, 'image/jpeg', 0.95);
        } catch (e) {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = url;
    });
  }
}

/**
 * Render complete Photostrip canvas (with preloaded graphic frame overlays) and JPEG binary
 */
async function renderSubmissionStrip(item, event) {
  try {
    const photosList = Array.isArray(item.photos) && item.photos.length > 0
      ? item.photos
      : (item.photo ? [item.photo] : []);

    if (photosList.length === 0) return null;

    if (document.fonts?.ready) {
      try { await document.fonts.ready; } catch {}
    }

    // Preload image elements to ensure canvas renders with actual pixels
    const loadedImgs = await Promise.all(
      photosList.map(src => {
        return new Promise((resolve) => {
          if (!src) return resolve(null);
          const url = typeof src === 'string' ? src : (src.dataUrl || src.canvas?.toDataURL?.() || '');
          if (!url) return resolve(null);
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => resolve(img);
          img.onerror = () => resolve(null);
          img.src = url;
        });
      })
    );

    const validPhotoObjects = loadedImgs
      .filter(Boolean)
      .map(img => ({ canvas: img, dataUrl: img.src }));

    if (validPhotoObjects.length === 0) return null;

    // Ensure graphic frame overlay PNG is completely loaded before offscreen canvas draw
    const graphicId = item.graphicFrameId || null;
    if (graphicId) {
      const allFrames = [...MITUFAYA_FRAMES, ...getEventGraphicFrames(event)];
      const gFrame = allFrames.find((f) => f.id === graphicId);
      if (gFrame?.overlayUrl) {
        const overlayImg = getCachedFrameImage(gFrame.overlayUrl);
        if (overlayImg && !overlayImg.complete) {
          await new Promise((resolve) => {
            const timer = setTimeout(resolve, 4000);
            const done = () => { clearTimeout(timer); resolve(); };
            overlayImg.addEventListener('load', done, { once: true });
            overlayImg.addEventListener('error', done, { once: true });
          });
        }
      }
    }

    const canvas = document.createElement('canvas');
    if (item.stripStyle === 'botanical-wedding') {
      renderBotanicalWeddingStrip(canvas, {
        photos: validPhotoObjects,
        targetCount: validPhotoObjects.length,
        guestName: item.guestName,
        guestMessage: item.message || item.guestMessage,
        activeEvent: event,
        scale: 2,
      });
    } else {
      renderMasterPhotoStrip(canvas, {
        photos: validPhotoObjects,
        targetCount: validPhotoObjects.length,
        stripColor: item.colorHex || item.stripColor || '#FFFFFF',
        guestName: item.guestName,
        guestMessage: item.message || item.guestMessage,
        activeEvent: event,
        graphicFrameId: graphicId,
        scale: 2,
      });
    }

    const binary = await new Promise((resolve) => {
      canvas.toBlob((blob) => {
        if (!blob) return resolve(null);
        blob.arrayBuffer().then(buf => resolve(new Uint8Array(buf))).catch(() => resolve(null));
      }, 'image/jpeg', 0.95);
    });

    return binary ? { canvas, binary } : null;
  } catch (err) {
    console.warn('Failed to render strip for submission:', err);
    return null;
  }
}

async function binaryToCanvas(u8) {
  if (!u8) return null;
  return new Promise((resolve) => {
    const blob = new Blob([u8], { type: 'image/jpeg' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth || img.width;
      c.height = img.naturalHeight || img.height;
      c.getContext('2d').drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      resolve(c);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

/**
 * Export all wedding photo submissions into a structured ZIP file
 * Format Penamaan: [Nama Pengunjung]_[Nama Pengantin].jpg
 * Berisi seluruh hasil strip photobooth berbingkai HD siap cetak
 */
export async function exportEventSubmissionsZip({ event, submissions = [], onProgress = () => {} }) {
  const zip = new JSZip();

  const coupleName = sanitizeFilename(event?.displayName) || 'Pengantin';
  const eventFolder = zip.folder(`Foto_Strip_${coupleName}`);
  const withDoaFolder = eventFolder.folder('Dengan_Doa');
  const withoutDoaFolder = eventFolder.folder('Tanpa_Doa');

  // Collect all valid photo entries
  const itemsToProcess = submissions.length > 0 ? submissions : [];

  if (itemsToProcess.length === 0) {
    throw new Error('Belum ada foto yang tersimpan untuk diunduh.');
  }

  onProgress({ current: 0, total: itemsToProcess.length, message: 'Menyiapkan file foto strip...' });

  const nameOccurrences = new Map();
  let stripCount = 0;

  for (let idx = 0; idx < itemsToProcess.length; idx++) {
    const item = itemsToProcess[idx];
    const rawGuest = item.guestName || `Tamu_${idx + 1}`;
    const cleanGuest = sanitizeFilename(rawGuest) || `Tamu_${idx + 1}`;

    const hasWrittenDoa = Boolean(item.message && item.message.trim());
    const hasVoiceDoa = Boolean(item.hasVoice || item.voiceUrl || item.voiceBlob);
    const hasDoa = hasWrittenDoa || hasVoiceDoa;
    const targetFolder = hasDoa ? withDoaFolder : withoutDoaFolder;

    // Manage duplicate guest names (e.g. Haris, Haris (2))
    const currentCount = nameOccurrences.get(cleanGuest) || 0;
    nameOccurrences.set(cleanGuest, currentCount + 1);

    const suffix = currentCount > 0 ? ` (${currentCount + 1})` : '';
    // Format wajib: Nama Pengunjung_Nama Pengantin
    const baseFilename = `${cleanGuest}${suffix}_${coupleName}`;

    onProgress({
      current: idx + 1,
      total: itemsToProcess.length,
      message: `Mengompres strip dari ${cleanGuest}...`
    });

    // 1. Process Finished Photostrip
    let stripBinary = null;
    let stripCanvas = null;
    if (item.stripUrl || item.stripPhoto) {
      stripBinary = await getAssetBinary(item.stripUrl || item.stripPhoto);
    }
    if (!stripBinary) {
      const rendered = await renderSubmissionStrip(item, event);
      if (rendered) {
        stripBinary = rendered.binary;
        stripCanvas = rendered.canvas;
      }
    }

    if (stripBinary) {
      stripCount++;
      const stripFilename = `${baseFilename}.jpg`;
      targetFolder.file(stripFilename, stripBinary);
    }

    // 2. Process Voice Story Video (Photo + Audio Equalizer) for Dengan_Doa
    if (item.voiceUrl || item.voiceBlob) {
      let exportedVideo = false;
      try {
        if (!stripCanvas && stripBinary) {
          stripCanvas = await binaryToCanvas(stripBinary);
        }
        if (stripCanvas) {
          onProgress({
            current: idx + 1,
            total: itemsToProcess.length,
            message: `Membuat Video Story + Suara dari ${cleanGuest}...`
          });
          const isWeddingEvent = (event?.eventType || 'wedding') === 'wedding' &&
            !(event?.slug || '').toLowerCase().includes('mitufaya');
          const videoResult = await generatePhotostripVideo({
            photoCanvas: stripCanvas,
            voiceUrl: item.voiceUrl,
            voiceBlob: item.voiceBlob || null,
            guestName: item.guestName || 'Tamu',
            coupleName: getEventDisplayName(event) || coupleName,
            eventName: getEventHeaderTitle(event) || coupleName,
            audioLabel: isWeddingEvent ? 'Pesan Suara & Doa Restu' : 'Pesan Suara & Ucapan',
          });
          if (videoResult?.blob) {
            const videoBuf = new Uint8Array(await videoResult.blob.arrayBuffer());
            const videoFilename = `${baseFilename}_voice_story.${videoResult.extension || 'mp4'}`;
            targetFolder.file(videoFilename, videoBuf);
            exportedVideo = true;
          }
        }
      } catch (videoErr) {
        console.warn("Gagal merender video story di ZIP, fallback ke file audio:", videoErr);
      }

      if (!exportedVideo) {
        try {
          let voiceBinary = item.voiceUrl ? await getAssetBinary(item.voiceUrl) : null;
          if (!voiceBinary && item.voiceBlob && typeof item.voiceBlob.arrayBuffer === 'function') {
            voiceBinary = new Uint8Array(await item.voiceBlob.arrayBuffer());
          }
          if (voiceBinary) {
            const ext = item.voiceUrl && (item.voiceUrl.includes('mp4') || item.voiceUrl.includes('m4a')) ? 'mp4' : (item.voiceUrl && item.voiceUrl.includes('aac') ? 'aac' : 'webm');
            const voiceFilename = `${baseFilename}_voice.${ext}`;
            targetFolder.file(voiceFilename, voiceBinary);
          }
        } catch (err) {
          console.warn("Gagal mengekspor audio:", err);
        }
      }
    }
  }

  // 3. Generate Final ZIP Blob
  onProgress({ current: itemsToProcess.length, total: itemsToProcess.length, message: 'Menyusun file ZIP...' });

  const zipBlob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });

  // 6. Trigger Browser Download
  const zipFilename = `Foto_Strip_${coupleName}.zip`;
  const blobUrl = URL.createObjectURL(zipBlob);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = zipFilename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 20000);

  return {
    success: true,
    totalPhotos: stripCount,
    totalStrips: stripCount,
    totalSubmissions: itemsToProcess.length,
    filename: zipFilename,
  };
}
