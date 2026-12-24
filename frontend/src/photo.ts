import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { launchImageLibraryAsync } from 'expo-image-picker';

const SIZE = 512;

// Lets someone pick a photo and makes it a small square JPEG. Drawing it again leaves out everything hidden in the
// original file, such as where it was taken. Returns undefined when nothing was picked.
export async function pickSquarePhoto(): Promise<ArrayBuffer | undefined> {
  const { assets } = await launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1] });
  if (!assets?.length) return undefined;
  const original = await ImageManipulator.manipulate(assets[0].uri).renderAsync();
  const side = Math.min(original.width, original.height);
  const small = await ImageManipulator.manipulate(original)
    .crop({ originX: Math.floor((original.width - side) / 2), originY: Math.floor((original.height - side) / 2), width: side, height: side })
    .resize({ width: SIZE, height: SIZE })
    .renderAsync();
  const { uri } = await small.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
  return (await fetch(uri)).arrayBuffer();
}
