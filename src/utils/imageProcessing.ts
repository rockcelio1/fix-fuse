import { supabase } from "@/integrations/supabase/client";

export async function processAndResizeImage(file: File, maxSizeMB: number = 5): Promise<File> {
  // Se o arquivo já for menor que o limite, apenas retornar
  if (file.size <= maxSizeMB * 1024 * 1024 && file.type !== 'image/png') {
    // Para PNGs, ainda tentamos converter para JPEG para economizar mais espaço
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target?.result as string;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;

        // Redimensionar se for muito grande (max 1920px de largura/altura)
        const maxDimension = 1920;
        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = (height / width) * maxDimension;
            width = maxDimension;
          } else {
            width = (width / height) * maxDimension;
            height = maxDimension;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, width, height);

        // Exportar como JPEG com qualidade progressiva para reduzir tamanho
        let quality = 0.8;
        canvas.toBlob((blob) => {
          if (!blob) {
            reject(new Error("Erro ao processar imagem"));
            return;
          }
          const resizedFile = new File([blob], file.name.replace(/\.[^/.]+$/, ".jpg"), {
            type: 'image/jpeg',
            lastModified: Date.now(),
          });
          resolve(resizedFile);
        }, 'image/jpeg', quality);
      };
      img.onerror = (err) => reject(err);
    };
    reader.onerror = (err) => reject(err);
  });
}

export async function uploadProcessedImage(file: File, bucket: string = 'ticket-attachments'): Promise<string> {
  const processedFile = await processAndResizeImage(file);
  const fileName = `${crypto.randomUUID()}.jpg`;

  const { data, error } = await supabase.storage
    .from(bucket)
    .upload(fileName, processedFile);

  if (error) throw error;

  // Bucket privado — gera URL assinada (válida por 7 dias) para acesso seguro.
  const { data: signed, error: signedError } = await supabase.storage
    .from(bucket)
    .createSignedUrl(data.path, 60 * 60 * 24 * 7);

  if (signedError) throw signedError;
  return signed.signedUrl;
}
