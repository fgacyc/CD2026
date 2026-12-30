import { MARK_COLOR, markFor, type Mark } from "./marks";
import { photoSrc, type Photo } from "./photo";

type Caption = Pick<Photo, "name" | "details">;

/** Rough text width in ems for the caption font: wide scripts and emoji count as 1. */
function ems(text: string) {
  let sum = 0;
  for (const char of text) {
    if (char.codePointAt(0)! > 0x2e7f) sum += 1;
    else if (/[MWmw@%]/.test(char)) sum += 0.8;
    else sum += /\p{Lu}/u.test(char) ? 0.6 : 0.48;
  }
  return sum;
}

/** Font sizes as a percentage of the print's width, shrunk so long text fits. */
export function captionSizes({ name, details }: Caption) {
  const nameSize = Math.min(8.4, 86 / Math.max(1, ems(name)));
  let detailsSize = 5.4;
  while (detailsSize > 3.4) {
    const lines = Math.ceil((ems(details) * detailsSize * 1.12) / 88);
    if (lines * detailsSize * 1.15 <= 11.5) break;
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
  await new Promise((resolve, reject) => {
    image.onload = resolve;
    image.onerror = () => reject(new Error("The image didn't load"));
    image.src = src;
  });
  // Only avoids a stutter when the image is first drawn. Some phones refuse
  // this for images that draw perfectly well, so a refusal is not a failure.
  await image.decode().catch(() => {});
  return image;
}

/** Names the step that failed, so a report from a guest's phone is useful. */
async function step<T>(name: string, work: Promise<T>) {
  try {
    return await work;
  } catch (error) {
    throw new Error(`${name}: ${error instanceof Error ? error.message : error}`);
  }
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

function drawMark(
  ctx: CanvasRenderingContext2D,
  mark: Mark,
  unit: number,
  markFont: (heavy: boolean) => string,
) {
  ctx.save();
  ctx.scale(unit, unit);
  for (const { path, color } of mark.shapes) {
    ctx.fillStyle = color;
    ctx.fill(new Path2D(path));
  }
  ctx.restore();

  ctx.save();
  ctx.translate(mark.x * unit, mark.y * unit);
  ctx.rotate((mark.turn * Math.PI) / 180);
  ctx.fillStyle = MARK_COLOR;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  const words = mark.words.map(({ text, heavy }) => {
    ctx.font = markFont(heavy);
    return { text, font: ctx.font, width: ctx.measureText(text).width };
  });
  const total = words.reduce((sum, word) => sum + word.width, 0);
  let x = -total * { start: 0, middle: 0.5, end: 1 }[mark.anchor];
  for (const { text, font, width } of words) {
    ctx.font = font;
    ctx.fillText(text, x, 0);
    x += width;
  }
  ctx.restore();
}

async function drawPolaroid(photo: Photo) {
  const WIDTH = 1500;
  const unit = WIDTH / 100;
  const { nameSize, detailsSize } = captionSizes(photo);
  const family = getComputedStyle(document.documentElement).getPropertyValue(
    "--font-beautique-condensed",
  );
  const nameFont = `700 ${nameSize * unit}px ${family}, Georgia, serif`;
  const detailsFont = `italic 500 ${detailsSize * unit}px ${family}, Georgia, serif`;
  const mark = markFor(photo.seq);
  const markFamily = getComputedStyle(document.documentElement).getPropertyValue("--font-beautique");
  const markFont = (heavy: boolean) =>
    `${heavy ? "900" : "italic 700"} ${mark.size * unit}px ${markFamily}, Georgia, serif`;
  const [image] = await Promise.all([
    step("photo", loadImage(photoSrc(photo.id))),
    // Without a font the text is drawn in a similar one, which beats no image.
    Promise.allSettled([
      document.fonts.load(nameFont, photo.name),
      document.fonts.load(detailsFont, photo.details),
      ...mark.words.map(({ text, heavy }) => document.fonts.load(markFont(heavy), text)),
    ]),
  ]);

  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = 130 * unit;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fbf9f8";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  drawSquare(ctx, image, [6 * unit, 6 * unit, 88 * unit]);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = detailsFont;
  const lines = photo.details ? wrap(ctx, photo.details, 88 * unit) : [];
  const nameHeight = nameSize * 1.1;
  const lineHeight = detailsSize * 1.15;
  // The text block is centred in the strip between 95 and captionEnd.
  let y = (95 + mark.captionEnd) / 2 - (nameHeight + lines.length * lineHeight) / 2;
  ctx.font = nameFont;
  ctx.fillStyle = "#a00d11";
  ctx.fillText(photo.name, WIDTH / 2, (y + nameHeight / 2) * unit, 88 * unit);
  y += nameHeight;
  ctx.font = detailsFont;
  ctx.fillStyle = "#160506";
  lines.forEach((line, i) =>
    ctx.fillText(line, WIDTH / 2, (y + (i + 0.5) * lineHeight) * unit, 88 * unit),
  );

  drawMark(ctx, mark, unit, markFont);

  return canvas;
}

const STORY = { width: 1080, height: 1920, print: 800 };

/** The print on a full-screen background, in the size Instagram stories use. */
async function drawStory(polaroid: HTMLCanvasElement) {
  const background = await loadImage("/story-background.jpg").catch(() => null);
  const canvas = document.createElement("canvas");
  canvas.width = STORY.width;
  canvas.height = STORY.height;
  const ctx = canvas.getContext("2d")!;
  if (background) {
    ctx.drawImage(background, 0, 0, STORY.width, STORY.height);
  } else {
    const gradient = ctx.createLinearGradient(0, 0, STORY.width, STORY.height);
    gradient.addColorStop(0, "#690507");
    gradient.addColorStop(0.45, "#340102");
    gradient.addColorStop(1, "#c61118");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, STORY.width, STORY.height);
  }

  const height = (STORY.print * polaroid.height) / polaroid.width;
  // A little above the middle: Instagram covers more of the bottom than the top.
  ctx.translate(STORY.width / 2, 920);
  ctx.rotate((-3 * Math.PI) / 180);
  ctx.shadowColor = "rgb(0 0 0 / 0.6)";
  ctx.shadowBlur = 70;
  ctx.shadowOffsetY = 30;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(polaroid, -STORY.print / 2, -height / 2, STORY.print, height);
  return canvas;
}

export type Exports = { polaroid: File; story: File };

export async function renderExports(photo: Photo): Promise<Exports> {
  const polaroid = await step("polaroid", drawPolaroid(photo));
  const story = await step("story", drawStory(polaroid));
  const safeName = photo.name.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
  const name = `${safeName || "photo"}-${photo.seq}.jpg`;
  const toFile = async (canvas: HTMLCanvasElement, prefix: string) =>
    new File([await step(`${prefix} file`, toJpeg(canvas, 0.92))], `${prefix}-${name}`, { type: "image/jpeg" });
  return { polaroid: await toFile(polaroid, "polaroid"), story: await toFile(story, "story") };
}
