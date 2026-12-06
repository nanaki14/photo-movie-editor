import {
  COMPACT_MAX_PHOTO_SHORT_SIDE,
  getPhotoDecodeScale,
  MAX_PHOTO_SHORT_SIDE,
} from "../project/photo.ts";
import type { Photo } from "../project/types.ts";

/** 同時にデコードするファイル数。大量の写真を一度に読み込んだときのメモリ使用量を抑える */
const DECODE_CONCURRENCY = 3;

export interface DecodedPhoto {
  photo: Photo;
  bitmap: ImageBitmap;
  /** 元の画像データ。プロジェクトの保存に使う */
  source: Blob;
}

export interface DecodeResult {
  /** 読み込めた写真（入力と同じ順番） */
  decoded: DecodedPhoto[];
  /** デコードできなかったファイル名 */
  failed: string[];
}

/** デコードする画像。保存したプロジェクトを復元するときは、写真の id を引き継ぐ */
export interface PhotoSource {
  id: string;
  name: string;
  blob: Blob;
}

/** 画像ファイルを新しい写真としてデコードする */
export function decodePhotoFiles(files: readonly File[]): Promise<DecodeResult> {
  return decodePhotos(
    files.map((file) => ({ id: crypto.randomUUID(), name: file.name, blob: file })),
  );
}

/** 画像をデコードする。EXIF の向きを反映し、大きすぎる写真は縮小して保持する */
export async function decodePhotos(sources: readonly PhotoSource[]): Promise<DecodeResult> {
  const results: (DecodedPhoto | null)[] = Array.from({ length: sources.length }, () => null);
  let nextIndex = 0;

  const worker = async () => {
    while (nextIndex < sources.length) {
      const index = nextIndex++;
      try {
        results[index] = await decodePhoto(sources[index]!);
      } catch {
        results[index] = null;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(DECODE_CONCURRENCY, sources.length) }, worker));

  const decoded: DecodedPhoto[] = [];
  const failed: string[] = [];
  for (const [i, result] of results.entries()) {
    if (result) decoded.push(result);
    else failed.push(sources[i]!.name);
  }
  return { decoded, failed };
}

async function decodePhoto({ id, name, blob }: PhotoSource): Promise<DecodedPhoto> {
  if (!blob.type.startsWith("image/")) throw new Error(`画像ではありません: ${name}`);

  let bitmap = await createImageBitmap(blob, { imageOrientation: "from-image" });
  const scale = getPhotoDecodeScale(bitmap, getMaxShortSide());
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

  return { photo: { id, name, width: bitmap.width, height: bitmap.height }, bitmap, source: blob };
}

/**
 * 保持する写真の短辺の上限。タッチ操作が主の端末（スマホ・タブレット）はメモリが少ないため小さくする。
 * 元の画像データ（保存に使う Blob）は縮小しないので、端末を変えて開き直せば元の大きさで読み込める。
 */
function getMaxShortSide(): number {
  const isTouchDevice = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
  return isTouchDevice ? COMPACT_MAX_PHOTO_SHORT_SIDE : MAX_PHOTO_SHORT_SIDE;
}
