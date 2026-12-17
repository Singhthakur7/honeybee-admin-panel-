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

export interface CloudinaryRawUploadResult {
  secureUrl: string;
  publicId: string;
  bytes: number;
  originalFilename: string;
}

export function uploadApkToCloudinary(
  file: File,
  onProgress?: (percent: number) => void
): Promise<CloudinaryRawUploadResult> {
  const { cloudinary } = getRuntimeConfig();
  const rawEndpoint = `https://api.cloudinary.com/v1_1/${cloudinary.cloudName}/raw/upload`;

  const formData = new FormData();
  formData.append('file', file);
  formData.append('upload_preset', cloudinary.uploadPreset);

  return new Promise<CloudinaryRawUploadResult>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', rawEndpoint, true);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        const pct = Math.min(100, Math.max(0, Math.round((event.loaded / event.total) * 100)));
        onProgress?.(pct);
      }
    };

    xhr.onload = () => {
      let data: Record<string, unknown> = {};
      try {
        data = JSON.parse(xhr.responseText || '{}') as Record<string, unknown>;
      } catch {
        data = {};
      }

      if (xhr.status >= 200 && xhr.status < 300 && typeof data.secure_url === 'string') {
        onProgress?.(100);
        resolve({
          secureUrl: data.secure_url,
          publicId: typeof data.public_id === 'string' ? data.public_id : '',
          bytes: typeof data.bytes === 'number' ? data.bytes : file.size,
          originalFilename:
            typeof data.original_filename === 'string' ? data.original_filename : file.name,
        });
        return;
      }

      const errObj = data.error as Record<string, unknown> | undefined;
      const cloudinaryMessage =
        errObj && typeof errObj.message === 'string' ? errObj.message : null;
      reject(
        new Error(
          cloudinaryMessage ||
            `Cloudinary raw upload failed (HTTP ${xhr.status}). Check file size or unsigned upload preset settings.`
        )
      );
    };

    xhr.onerror = () => {
      reject(
        new Error(
          'Network error while uploading APK to Cloudinary. Please check your connection or paste a direct APK URL.'
        )
      );
    };

    xhr.onabort = () => {
      reject(new Error('APK upload was cancelled.'));
    };

    xhr.send(formData);
  });
}

export async function uploadRawAssetToCloudinary(file: File): Promise<CloudinaryRawUploadResult> {
  if (file.size > 20 * 1024 * 1024) {
    throw new Error('File exceeds the 20 MB upload limit.');
  }
  const { cloudinary } = getRuntimeConfig();
  const rawEndpoint = `https://api.cloudinary.com/v1_1/${cloudinary.cloudName}/raw/upload`;

  const formData = new FormData();
  formData.append('file', file);
  formData.append('upload_preset', cloudinary.uploadPreset);

  const response = await fetch(rawEndpoint, {
    method: 'POST',
    body: formData,
  });
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok || typeof data.secure_url !== 'string') {
    const errObj = data.error as Record<string, unknown> | undefined;
    const msg =
      (errObj && typeof errObj.message === 'string' ? errObj.message : null) ||
      `Upload failed (${response.status})`;
    throw new Error(msg);
  }
  return {
    secureUrl: data.secure_url,
    publicId: typeof data.public_id === 'string' ? data.public_id : '',
    bytes: typeof data.bytes === 'number' ? data.bytes : file.size,
    originalFilename:
      typeof data.original_filename === 'string' ? data.original_filename : file.name,
  };
}
