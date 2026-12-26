import { photoSrc, type Photo } from "./photo";

type Caption = Pick<Photo, "name" | "details">;

/** Rough text width in ems for the pen font: wide scripts and emoji count as 1. */
const ems = (text: string) =>
  [...text].reduce((sum, char) => sum + (char.codePointAt(0)! > 0x2e7f ? 1 : 0.43), 0);

/** Font sizes as a percentage of the print's width, shrunk so long text fits. */
export function captionSizes({ name, details }: Caption) {
  const nameSize = Math.min(12.5, 86 / Math.max(1, ems(name)));
  let detailsSize = 7.6;
  while (detailsSize > 3.4) {
    const lines = Math.ceil((ems(details) * detailsSize * 1.12) / 88);
    if (lines * detailsSize * 1.02 <= 15.5) break;
    detailsSize -= 0.3;
  }
  return { nameSize, detailsSize };
}

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number) {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const joined = line ? `${line} ${word}` : word;
    if (ctx.measureText(joined).width <= max) {
      line = joined;
      continue;
    }
    if (line) lines.push(line);
    line = "";
    // Break words that are wider than the print, and scripts without spaces.
    for (const char of word) {
      if (line && ctx.measureText(line + char).width > max) {
        lines.push(line);
        line = "";
      }
      line += char;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export async function loadImage(src: string) {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

const toJpeg = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Could not encode the image"))),
      "image/jpeg",
      quality,
    ),
  );

/** Draws the centre square of an image, like `object-fit: cover`. */
function drawSquare(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  [x, y, size]: [x: number, y: number, size: number],
) {
  const side = Math.min(image.naturalWidth, image.naturalHeight);
  const sx = (image.naturalWidth - side) / 2;
  const sy = (image.naturalHeight - side) / 2;
  ctx.drawImage(image, sx, sy, side, side, x, y, size, size);
}

/** Crops to the square a print shows. Re-encoding also drops location metadata. */
export async function prepareUpload(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const image = await loadImage(url);
    const size = Math.min(image.naturalWidth, image.naturalHeight, 1400);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, size, size);
    drawSquare(ctx, image, [0, 0, size]);
    return await toJpeg(canvas, 0.88);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function renderPolaroid(photo: Photo): Promise<File> {
  const WIDTH = 1500;
  const unit = WIDTH / 100;
  const { nameSize, detailsSize } = captionSizes(photo);
  const pen = getComputedStyle(document.documentElement).getPropertyValue("--font-nanum");
  const nameFont = `${nameSize * unit}px ${pen}, cursive`;
  const detailsFont = `${detailsSize * unit}px ${pen}, cursive`;
  const [image] = await Promise.all([
    loadImage(photoSrc(photo.id)),
    document.fonts.load(nameFont, photo.name + photo.details),
  ]);

  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = 126 * unit;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fdfcf8";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  drawSquare(ctx, image, [6 * unit, 6 * unit, 88 * unit]);

  ctx.fillStyle = "#231310";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = detailsFont;
  const lines = photo.details ? wrap(ctx, photo.details, 88 * unit) : [];
  const lineHeight = detailsSize * 1.02;
  // The text block is centred in the strip between 95.5 and 123.5.
  let y = 109.5 - (nameSize + lines.length * lineHeight) / 2;
  ctx.font = nameFont;
  ctx.fillText(photo.name, WIDTH / 2, (y + nameSize / 2) * unit, 88 * unit);
  y += nameSize;
  ctx.font = detailsFont;
  lines.forEach((line, i) =>
    ctx.fillText(line, WIDTH / 2, (y + (i + 0.5) * lineHeight) * unit, 88 * unit),
  );

  const safeName = photo.name.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
  const filename = `polaroid-${safeName || "photo"}-${photo.seq}.jpg`;
  return new File([await toJpeg(canvas, 0.92)], filename, { type: "image/jpeg" });
}

/** Phones get the share sheet (which can save to Photos); others download. */
export async function savePolaroid(photo: Photo) {
  const file = await renderPolaroid(photo);
  const isTouch = matchMedia("(pointer: coarse)").matches;
  if (isTouch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      // Sharing was refused, so fall through to a normal download.
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
