export const UNREADABLE_PHOTO = 'We couldn’t open that photo. Try another image, such as a JPEG or PNG.';

export async function decodePhoto(file: File): Promise<HTMLImageElement> {
  const image = new Image();
  const url = URL.createObjectURL(file);
  try {
    image.src = url;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}
