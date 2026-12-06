import type { Photo } from "../project/types.ts";

/** 保持する写真の長辺の上限。出力（長辺 1920px）にズームの余裕を足した大きさ */
const MAX_PHOTO_LONG_SIDE = 2560;

export interface DecodedPhoto {
  photo: Photo;
  bitmap: ImageBitmap;
}

export interface DecodeResult {
  decoded: DecodedPhoto[];
  /** デコードできなかったファイル名 */
  failed: string[];
}

/** 画像ファイルをデコードする。EXIF の向きを反映し、大きすぎる写真は縮小して保持する */
export async function decodePhotoFiles(files: readonly File[]): Promise<DecodeResult> {
  const results = await Promise.allSettled(files.map((file) => decodePhotoFile(file)));

  const decoded: DecodedPhoto[] = [];
  const failed: string[] = [];
  for (const [i, result] of results.entries()) {
    if (result.status === "fulfilled") decoded.push(result.value);
    else failed.push(files[i]!.name);
  }
  return { decoded, failed };
}

async function decodePhotoFile(file: File): Promise<DecodedPhoto> {
  if (!file.type.startsWith("image/")) throw new Error(`画像ではありません: ${file.name}`);

  let bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = MAX_PHOTO_LONG_SIDE / Math.max(bitmap.width, bitmap.height);
  if (scale < 1) {
    const resized = await createImageBitmap(bitmap, {
      resizeWidth: Math.round(bitmap.width * scale),
      resizeHeight: Math.round(bitmap.height * scale),
      resizeQuality: "high",
    });
    bitmap.close();
    bitmap = resized;
  }

  return {
    photo: { id: crypto.randomUUID(), name: file.name, width: bitmap.width, height: bitmap.height },
    bitmap,
  };
}
