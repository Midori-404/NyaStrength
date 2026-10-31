/**
 * Saving and opening user files: the share sheet on iOS/Android (save to Files, email,
 * Drive…), a download in the browser; the system document picker for opening a backup.
 */
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

export const MAX_IMPORT_BYTES = 200 * 1024 * 1024;

export async function shareTextFile(
  name: string,
  mimeType: string,
  text: string,
  uti?: string,
): Promise<void> {
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([text], { type: mimeType }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return;
  }
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  await file.write(text);
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('Sharing files is not available on this device.');
  }
  await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: name, UTI: uti });
}

/** Lets the user choose a file and returns its text, or null if they cancelled. */
export async function pickTextFile(): Promise<string | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain', '*/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled || result.assets.length === 0) return null;
  const asset = result.assets[0]!;
  if (asset.size && asset.size > MAX_IMPORT_BYTES) {
    throw new Error('This file is too large to be a NyaStrength backup.');
  }
  if (asset.file) return asset.file.text(); // web
  return new File(asset.uri).text();
}
