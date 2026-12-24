import { ImageManipulator, ImageRef, SaveFormat } from 'expo-image-manipulator';
import { launchImageLibraryAsync } from 'expo-image-picker';

const SIZE = 512;
const LONGEST_SIDE = 1600;
const MAX_BYTES = 1024 * 1024; // The most the hike-photos bucket accepts.

async function toJpeg(image: ImageRef, compress: number) {
  const { uri } = await image.saveAsync({ format: SaveFormat.JPEG, compress });
  return { uri, data: await (await fetch(uri)).arrayBuffer() };
}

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
  return (await toJpeg(small, 0.8)).data;
}

// Browsers ignore the limit, so the caller has to check how many came back.
export async function pickPhotos(limit: number): Promise<string[]> {
  const { assets } = await launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: limit });
  return assets?.map(asset => asset.uri) ?? [];
}

// Keeps the whole picture but makes it smaller. Like above, drawing it again leaves out the hidden details.
export async function shrinkPhoto(uri: string) {
  const original = await ImageManipulator.manipulate(uri).renderAsync();
  const image = Math.max(original.width, original.height) <= LONGEST_SIDE ? original
    : await ImageManipulator.manipulate(original).resize(original.width > original.height ? { width: LONGEST_SIDE } : { height: LONGEST_SIDE }).renderAsync();
  let photo = await toJpeg(image, 0.7);
  // Leaves and gravel make big files.
  for (const quality of [0.5, 0.3, 0.1]) if (photo.data.byteLength > MAX_BYTES) photo = await toJpeg(image, quality);
  return photo;
}
