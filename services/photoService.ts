import { supabase } from './supabaseClient';
import { getCurrentUserId } from './storageService';

// Task photos live in the private Supabase Storage bucket "todo-photos" (supabase/photos.sql),
// under <owner user id>/<task id>/<file>.jpg. Only paths are stored on the task.
const BUCKET = 'todo-photos';
const MAX_SIDE = 1600;

// Shrinks a phone photo to a JPEG of at most 1600 px on the long side.
const compress = (file: File): Promise<Blob> => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    const scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    URL.revokeObjectURL(url);
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Could not read the photo'))), 'image/jpeg', 0.82);
  };
  img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That file is not a photo this browser can open')); };
  img.src = url;
});

const friendly = (msg = '') =>
  /bucket not found|not found/i.test(msg) ? 'Photos are not set up yet: run supabase/photos.sql in Supabase.'
  : /row-level security|unauthorized|403/i.test(msg) ? 'Not allowed to save this photo. Please sign in again.'
  : /fetch|network/i.test(msg) ? 'No internet. Try again when you are online.'
  : msg || 'Could not upload the photo.';

// `folder` is the owner's user id (default) or shared/<list id> for a shared list.
export const uploadTodoPhoto = async (todoId: string, file: File, folder?: string): Promise<string> => {
  if (!supabase) throw new Error('Photos need the cloud account.');
  const uid = folder || getCurrentUserId();
  if (!uid) throw new Error('Please sign in again.');
  const blob = await compress(file);
  const path = `${uid}/${todoId}/${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}.jpg`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', upsert: false });
  if (error) throw new Error(friendly(error.message));
  return path;
};

export const deleteTodoPhotos = async (paths: string[]) => {
  if (!supabase || !paths.length) return;
  try { await supabase.storage.from(BUCKET).remove(paths); } catch { /* best effort */ }
};

// Signed links last an hour; keep them so thumbnails don't flicker.
const cache = new Map<string, { url: string; until: number }>();
export const photoUrls = async (paths: string[]): Promise<Record<string, string>> => {
  const out: Record<string, string> = {};
  const need = paths.filter(p => { const c = cache.get(p); if (c && c.until > Date.now()) { out[p] = c.url; return false; } return true; });
  if (need.length && supabase) {
    const { data } = await supabase.storage.from(BUCKET).createSignedUrls(need, 3600);
    (data || []).forEach(d => { if (d.signedUrl && d.path) { out[d.path] = d.signedUrl; cache.set(d.path, { url: d.signedUrl, until: Date.now() + 50 * 60 * 1000 }); } });
  }
  return out;
};
