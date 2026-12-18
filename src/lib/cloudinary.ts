import axios from 'axios';

const CLOUD_NAME = 'doaxziqm7';
const UPLOAD_PRESET = 'nadjib dali';
const MAX_DIRECT_SIZE_BYTES = 1.8 * 1024 * 1024; // Compress large mobile photos (> 1.8MB)
const MAX_DIMENSION_PX = 1600;
const MAX_ALLOWED_IMAGE_BYTES = 20 * 1024 * 1024; // 20MB hard limit per image

export function validateUploadImageFile(file: File): void {
  if (!file || !(file instanceof Blob)) {
    throw new Error('ملف الصورة غير صالح.');
  }
  if (!file.type || !file.type.startsWith('image/')) {
    throw new Error(`الملف "${file.name || 'المحدد'}" ليس صورة صالحة (JPG / PNG / WEBP).`);
  }
  if (file.size <= 0) {
    throw new Error('ملف الصورة فارغ أو تالف.');
  }
  if (file.size > MAX_ALLOWED_IMAGE_BYTES) {
    throw new Error('حجم الصورة يتجاوز الحد الأقصى المسموح (20 ميجابايت).');
  }
}

async function optimizeImageForUpload(file: File): Promise<File> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') {
    return file;
  }
  if (file.size <= MAX_DIRECT_SIZE_BYTES) {
    return file;
  }

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      try {
        let { width, height } = img;
        if (width > MAX_DIMENSION_PX || height > MAX_DIMENSION_PX) {
          const ratio = Math.min(MAX_DIMENSION_PX / width, MAX_DIMENSION_PX / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve(file);
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            if (!blob || blob.size >= file.size) {
              resolve(file);
              return;
            }
            const cleanName = (file.name || 'photo').replace(/\.[^.]+$/, '') + '.jpg';
            resolve(new File([blob], cleanName, { type: 'image/jpeg' }));
          },
          'image/jpeg',
          0.86
        );
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };

    img.src = objectUrl;
  });
}

export const uploadToCloudinary = async (
  file: File,
  onProgress?: (progress: number) => void
): Promise<string> => {
  validateUploadImageFile(file);
  const preparedFile = await optimizeImageForUpload(file);

  const formData = new FormData();
  formData.append('file', preparedFile);
  formData.append('upload_preset', UPLOAD_PRESET);

  try {
    const response = await axios.post(
      `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`,
      formData,
      {
        timeout: 45000,
        onUploadProgress: (progressEvent) => {
          if (onProgress && progressEvent.total) {
            const percentCompleted = Math.round((progressEvent.loaded * 100) / progressEvent.total);
            onProgress(percentCompleted);
          }
        },
      }
    );

    const secureUrl = response.data?.secure_url;
    if (!secureUrl) {
      throw new Error('لم يتم إرجاع رابط الصورة من Cloudinary.');
    }
    return secureUrl;
  } catch (error: any) {
    const cloudMsg = error?.response?.data?.error?.message;
    console.error('Error uploading to Cloudinary:', cloudMsg || error?.message || 'upload failed');
    throw new Error(
      cloudMsg
        ? `فشل رفع الصورة (${cloudMsg}). يرجى المحاولة بصورة أخرى.`
        : 'فشل رفع الصورة إلى Cloudinary. تحقق من الاتصال بالإنترنت وحاول مرة أخرى.'
    );
  }
};
