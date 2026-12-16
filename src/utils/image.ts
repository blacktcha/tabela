const MAX_DATA_URL_LENGTH = 190000;

/**
 * Compresses and resizes an uploaded image file on a canvas into a compact JPEG data URL
 * guaranteed to fit within Firestore security rule bounds (< 200KB).
 */
export function compressImageToDataURL(
  file: File,
  maxDimension = 480,
  quality = 0.72
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Falha ao ler o arquivo de imagem.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Arquivo de imagem inválido.'));
      img.onload = () => {
        const encode = (dim: number, q: number): string => {
          let { width, height } = img;
          if (width > dim || height > dim) {
            if (width >= height) {
              height = Math.round((height * dim) / width);
              width = dim;
            } else {
              width = Math.round((width * dim) / height);
              height = dim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, width);
          canvas.height = Math.max(1, height);
          const ctx = canvas.getContext('2d');
          if (!ctx) throw new Error('Não foi possível processar a imagem.');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          return canvas.toDataURL('image/jpeg', q);
        };

        try {
          let dataUrl = encode(maxDimension, quality);
          if (dataUrl.length > MAX_DATA_URL_LENGTH) {
            dataUrl = encode(360, 0.58);
          }
          if (dataUrl.length > MAX_DATA_URL_LENGTH) {
            dataUrl = encode(280, 0.48);
          }
          if (dataUrl.length > MAX_DATA_URL_LENGTH) {
            reject(new Error('Imagem muito grande. Escolha uma foto menor.'));
            return;
          }
          resolve(dataUrl);
        } catch {
          reject(new Error('Não foi possível converter a imagem.'));
        }
      };
      img.src = typeof reader.result === 'string' ? reader.result : '';
    };
    reader.readAsDataURL(file);
  });
}
