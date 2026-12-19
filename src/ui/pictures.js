/**
 * Pictures for the PDF: loading them for drawing and making them small enough to keep.
 * @module ui/pictures
 */

const JPEG_QUALITY = 0.85;

/**
 * @param {string} url
 * @returns {Promise<HTMLImageElement|null>} null if it can't be read
 */
export function loadImage(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/**
 * A picture at most `maxPx` on its longest side, as a data URL: PNG when asked for and short
 * enough, otherwise JPEG.
 * @param {Blob|string} source a file or a data URL
 * @param {number} maxPx
 * @param {number} maxChars longest data URL kept
 * @param {boolean} png
 * @returns {Promise<string|null>} null if the picture can't be read or stays too big
 */
export async function shrinkPicture(source, maxPx, maxChars, png) {
  let picture;
  try {
    picture =
      typeof source === 'string' ? await loadImage(source) : await createImageBitmap(source);
  } catch {
    return null;
  }
  if (!picture) return null;
  const w = picture.width;
  const h = picture.height;
  const scale = Math.min(1, maxPx / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  canvas.getContext('2d').drawImage(picture, 0, 0, canvas.width, canvas.height);
  let url = png ? canvas.toDataURL('image/png') : '';
  if (!url || url.length > maxChars) url = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
  return url.length <= maxChars ? url : null;
}
