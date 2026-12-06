import { getPhotoDecodeScale } from "../project/photo.ts";
import type { Photo } from "../project/types.ts";

/** 同時にデコードするファイル数。大量の写真を一度に読み込んだときのメモリ使用量を抑える */
const DECODE_CONCURRENCY = 3;

export interface DecodedPhoto {
  photo: Photo;
  bitmap: ImageBitmap;
}

export interface DecodeResult {
  /** 読み込めた写真（入力と同じ順番） */
  decoded: DecodedPhoto[];
  /** デコードできなかったファイル名 */
  failed: string[];
}

/** 画像ファイルをデコードする。EXIF の向きを反映し、大きすぎる写真は縮小して保持する */
export async function decodePhotoFiles(files: readonly File[]): Promise<DecodeResult> {
  const results: (DecodedPhoto | null)[] = Array.from({ length: files.length }, () => null);
  let nextIndex = 0;

  const worker = async () => {
    while (nextIndex < files.length) {
      const index = nextIndex++;
      try {
        results[index] = await decodePhotoFile(files[index]!);
      } catch {
        results[index] = null;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(DECODE_CONCURRENCY, files.length) }, worker));

  const decoded: DecodedPhoto[] = [];
  const failed: string[] = [];
  for (const [i, result] of results.entries()) {
    if (result) decoded.push(result);
    else failed.push(files[i]!.name);
  }
  return { decoded, failed };
}

async function decodePhotoFile(file: File): Promise<DecodedPhoto> {
  if (!file.type.startsWith("image/")) throw new Error(`画像ではありません: ${file.name}`);

  let bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = getPhotoDecodeScale(bitmap);
  if (scale < 1) {
    try {
      const resized = await createImageBitmap(bitmap, {
        resizeWidth: Math.round(bitmap.width * scale),
        resizeHeight: Math.round(bitmap.height * scale),
        resizeQuality: "high",
      });
      bitmap.close();
      bitmap = resized;
    } catch (error) {
      bitmap.close();
      throw error;
    }
  }

  return {
    photo: { id: crypto.randomUUID(), name: file.name, width: bitmap.width, height: bitmap.height },
    bitmap,
  };
}
