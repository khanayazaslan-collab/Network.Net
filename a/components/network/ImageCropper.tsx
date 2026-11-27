/** Yerel (native) yedek: kırpma yalnızca web'de sunulur; native'de sistem seçicisi kullanılır. */
export type CropResult = { blob: Blob; uri: string; base64: string };

export function ImageCropper(_props: {
  file: Blob;
  aspect: number;
  outputWidth: number;
  title: string;
  onCancel: () => void;
  onDone: (result: CropResult) => void;
}) {
  return null;
}
