import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { db } from '../lib/supabase';
/** Lets a host choose a picture, shrinks it and uploads it. Returns its path, or null if they changed their mind. */
export async function choosePicture(uid: string, old: string): Promise<string | null> {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [4, 5], quality: 1 });
  if (r.canceled) return null;
  const small = await (await ImageManipulator.manipulate(r.assets[0].uri).resize({ width: 800 }).renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.82 });
  const path = `${uid}/${Date.now().toString(36)}.jpg`;
  const { error } = await db.storage.from('faces').upload(path, await (await fetch(small.uri)).arrayBuffer(), { contentType: 'image/jpeg' });
  if (error) throw error;
  if (old) await db.storage.from('faces').remove([old]);
  return path;
}
