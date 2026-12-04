import { getRuntimeConfig } from '../config';

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export interface CloudinaryUploadResult {
  secureUrl: string;
  publicId: string;
  width: number;
  height: number;
}

export async function uploadImageToCloudinary(file: File): Promise<CloudinaryUploadResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Only image files (JPG, PNG, WebP, GIF) are supported.');
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error('Image exceeds the 10 MB upload limit.');
  }

  const { cloudinary } = getRuntimeConfig();

  const formData = new FormData();
  formData.append('file', file);
  formData.append('upload_preset', cloudinary.uploadPreset);

  const response = await fetch(cloudinary.uploadUrl, {
    method: 'POST',
    body: formData,
  });

  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok || typeof data.secure_url !== 'string') {
    const errObj = data.error as Record<string, unknown> | undefined;
    const msg =
      (errObj && typeof errObj.message === 'string' ? errObj.message : null) ||
      `Cloudinary upload failed (${response.status})`;
    throw new Error(msg);
  }

  return {
    secureUrl: data.secure_url,
    publicId: typeof data.public_id === 'string' ? data.public_id : '',
    width: typeof data.width === 'number' ? data.width : 0,
    height: typeof data.height === 'number' ? data.height : 0,
  };
}
