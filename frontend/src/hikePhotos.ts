import { useEffect, useState } from 'react';
import { newId } from './journal';
import { shrinkPhoto } from './photo';
import { supabase } from './supabase';

export const MAX_PHOTOS = 5; // The database refuses more.
const LINK_SECONDS = 3600;

const files = () => supabase.storage.from('hike-photos');
// Photos are private, so each needs a temporary link. Links are kept while they last, so photos don't load twice.
const links = new Map<string, { uri: string; until: number }>();
const linkFor = (path: string) => { const link = links.get(path); return link && link.until > Date.now() ? link.uri : undefined; };

// Shrinks and stores one photo, and returns its place in storage. Throws 'unreadable' or 'unsent'.
export async function addPhoto(userId: string, uri: string): Promise<string> {
  const photo = await shrinkPhoto(uri).catch(() => { throw new Error('unreadable'); });
  const path = `${userId}/${newId()}.jpg`;
  if ((await files().upload(path, photo.data, { contentType: 'image/jpeg' })).error) throw new Error('unsent');
  links.set(path, { uri: photo.uri, until: Infinity });
  return path;
}

export function removePhotos(paths: string[]) {
  if (paths.length) files().remove(paths).catch(() => {}); // A file left behind is only visible to its owner.
}

// Links for photos, by their place in storage. `null` means the photo can't be opened right now.
export function usePhotoLinks(paths: string[], bucket = 'hike-photos') {
  const [found, setFound] = useState<Record<string, string | null>>({});
  const key = paths.join();
  useEffect(() => {
    let current = true;
    const missing = paths.filter(path => !linkFor(path));
    if (missing.length) supabase.storage.from(bucket).createSignedUrls(missing, LINK_SECONDS).then(({ data }) => {
      data?.forEach(({ path, signedUrl }) => { if (path && signedUrl) links.set(path, { uri: signedUrl, until: Date.now() + (LINK_SECONDS - 60) * 1000 }); });
      if (current) setFound(Object.fromEntries(paths.map(path => [path, linkFor(path) ?? null])));
    });
    return () => { current = false; };
  }, [key]);
  return (path: string) => linkFor(path) ?? found[path];
}
