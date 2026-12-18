import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const isConfigured = Boolean(url && key);

export const supabase = createClient(url || 'https://example.supabase.co', key || 'missing-key', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

/** Calls a server (Edge) function and always returns { data, error } with a readable message. */
export async function callFunction(name, body) {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (!error) return { data, error: null };
  let message = error.message || 'Something went wrong';
  try {
    const j = await error.context.json();
    if (j?.error) message = j.error;
  } catch { /* keep the generic message */ }
  return { data: null, error: { message } };
}

export const BUCKET = 'materials';

export async function signedUrl(path, download = false) {
  if (!path) return null;
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 60 * 60, download ? { download: true } : undefined);
  if (error) throw new Error(error.message);
  return data.signedUrl;
}

export async function uploadPdf(path, file) {
  if (!file) throw new Error('Choose a PDF file');
  if (file.type && file.type !== 'application/pdf') throw new Error('Please choose a PDF file');
  if (file.size > 25 * 1024 * 1024) throw new Error('The PDF is larger than 25 MB');
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: 'application/pdf', upsert: true });
  if (error) throw new Error(error.message);
  return path;
}
