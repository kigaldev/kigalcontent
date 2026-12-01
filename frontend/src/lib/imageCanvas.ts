export function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines?: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (maxLines !== undefined && lines.length >= maxLines - 1) {
        const rest = [current, ...words.slice(i + 1)].join(" ");
        let trimmed = rest;
        while (trimmed.length > 3 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
          trimmed = trimmed.slice(0, -1).trimEnd();
        }
        lines.push(trimmed === rest ? trimmed : `${trimmed}…`);
        return lines;
      }
    }
  }
  lines.push(current);
  return maxLines !== undefined ? lines.slice(0, maxLines) : lines;
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("No se pudo cargar la imagen."));
    img.src = src;
  });
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("No se pudo leer el archivo."));
    reader.readAsDataURL(file);
  });
}

export async function compressImageFileToJpeg(
  file: File,
  options?: {
    maxDim?: number;
    quality?: number;
    background?: string;
    fallbackToRawDataUrl?: boolean;
  }
): Promise<{
  filename: string;
  content_type: string;
  data_base64: string;
}> {
  const maxDim = options?.maxDim ?? 1440;
  const quality = options?.quality ?? 0.92;
  const background = options?.background ?? "#0B0D10";
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      if (options?.fallbackToRawDataUrl) {
        const rawUrl = await fileToDataUrl(file);
        return {
          filename: file.name,
          content_type: file.type || "image/jpeg",
          data_base64: rawUrl,
        };
      }
      throw new Error("Canvas no disponible.");
    }
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    const stem = file.name.replace(/\.[^.]+$/, "") || "slide";
    return {
      filename: `${stem}.jpg`,
      content_type: "image/jpeg",
      data_base64: canvas.toDataURL("image/jpeg", quality),
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
