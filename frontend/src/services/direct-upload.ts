/* Files go from the browser straight to Cloudinary, never through our /api proxy: Vercel refuses a request over
   4.5 MB before it reaches the backend. Used for verification documents, card files and chat files:
     1. POST <signaturePath> { file_type } → where and under which name to upload (backend/config/directUpload.js)
     2. the file goes to Cloudinary (photos over SHRINK_OVER_MB are made smaller first, see shrinkImage)
     3. the caller sends Cloudinary's answer (UploadRef) to the save API, which checks it and keeps the file */
import { api, postForm } from './api-client';
import type { ApiResponse, UploadSignature } from '@/types/api';

/** What the save APIs get for one uploaded file. */
export interface UploadRef {
  public_id: string;
  version: number;
  signature: string;
  file_name: string;
}

/** ref = uploaded; fallback = Cloudinary isn't set up on this backend (send form-data instead); error = say why. */
export type DirectUpload = { ref: UploadRef } | { fallback: true } | { error: ApiResponse<never> };

const SHRINK_OVER_MB = 2;
const MAX_SIDE_PX = 2400;
const JPEG_QUALITY = 0.85;

/** The type the backend checks the file against: its extension, jpeg as jpg. */
export function fileTypeOf(file: File): string {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  return ext === 'jpeg' ? 'jpg' : ext;
}

/**
 * A JPG or PNG over SHRINK_OVER_MB becomes a JPEG at most MAX_SIDE_PX on its longer side (quality 85 %), still
 * easy to read for a document check. PDFs, Word files, small photos and any photo the browser can't read stay as
 * they are, and so does a photo that would not get smaller.
 */
export async function shrinkImage(file: File): Promise<File> {
  const type = fileTypeOf(file);
  if ((type !== 'jpg' && type !== 'png') || file.size <= SHRINK_OVER_MB * 1024 * 1024) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE_PX / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.fillStyle = '#fff'; // a PNG's transparent parts would turn black in a JPEG
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY));
    if (!blob || blob.size >= file.size) return file;
    const base = file.name.replace(/\.[^.]+$/, '') || 'photo';
    return new File([blob], base + '.jpg', { type: 'image/jpeg', lastModified: file.lastModified });
  } catch {
    return file;
  }
}

/** Uploads one file to Cloudinary with a signature from signaturePath. onProgress: 0–100 while it goes up. */
export async function uploadDirect(signaturePath: string, file: File, onProgress?: (percent: number) => void): Promise<DirectUpload> {
  const sig = await api<UploadSignature>('POST', signaturePath, { file_type: fileTypeOf(file) });
  if (sig.code !== 1 || !sig.data) return { error: sig as ApiResponse<never> };
  if (!sig.data.direct) return { fallback: true };

  const { upload_url, max_mb, direct: _direct, ...fields } = sig.data;
  if (max_mb && file.size > max_mb * 1024 * 1024) {
    return { error: { code: 0, message: `${file.name} is larger than ${max_mb} MB.` } };
  }
  const fd = new FormData();
  fd.append('file', file);
  Object.entries(fields).forEach(([k, v]) => fd.append(k, String(v)));
  const up = await postForm<{ public_id?: string; version?: number; signature?: string; error?: { message?: string } }>(upload_url, fd, onProgress);
  if (!up) return { error: { code: 0, message: 'Could not upload the file. Check your connection and try again.' } };
  if (up.error || !up.public_id || !up.version || !up.signature) {
    return { error: { code: 0, message: up.error?.message || 'The upload failed. Please try again.' } };
  }
  return { ref: { public_id: up.public_id, version: up.version, signature: up.signature, file_name: file.name } };
}
