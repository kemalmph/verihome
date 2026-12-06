/**
 * Shrinks a chosen photo in the browser before it is sent: at most `max`
 * pixels on the long side, JPEG. A phone photo of several MB becomes a few
 * hundred KB, well inside the server action's 1 MB body limit, and the
 * server never has to decode images. createImageBitmap applies the photo's
 * EXIF orientation, so portraits stay upright.
 */
export async function compressPhoto(file: File, max = 800, quality = 0.85): Promise<Blob> {
  let bmp: ImageBitmap;
  try { bmp = await createImageBitmap(file); }
  catch { throw new Error("Format foto tidak didukung. Pakai JPG atau PNG."); }
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * scale));
  const h = Math.max(1, Math.round(bmp.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Foto tidak bisa diproses di peramban ini.");
  ctx.fillStyle = "#fff"; // a transparent PNG would turn black as JPEG
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", quality));
  if (!blob) throw new Error("Foto tidak bisa diproses di peramban ini.");
  return blob;
}
