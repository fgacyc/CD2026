/** Sharing and saving files from the browser. */

/** iPads report themselves as Macs, but Macs have no touch screen. */
export const isApplePhone = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);

function download(file: File) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * Opens the phone's share menu. Must run directly in a tap: browsers refuse it
 * after waiting for something else. Returns false when sharing isn't possible.
 */
async function openShareMenu(file: File) {
  if (!navigator.canShare?.({ files: [file] })) return false;
  try {
    await navigator.share({ files: [file] });
    return true;
  } catch (error) {
    // Closing the menu is not a failure.
    return error instanceof DOMException && error.name === "AbortError";
  }
}

/**
 * Websites can't open Instagram's story editor themselves, so the guest picks
 * Instagram in the share menu. Without one, the image is downloaded.
 */
export async function shareStory(file: File): Promise<"shared" | "downloaded"> {
  if (await openShareMenu(file)) return "shared";
  download(file);
  return "downloaded";
}

/**
 * On iPhones a download lands in Files, and only the share menu's "Save Image"
 * reaches Photos. Elsewhere a download shows up in the gallery.
 */
export async function saveImage(file: File): Promise<"shared" | "downloaded"> {
  if (isApplePhone() && (await openShareMenu(file))) return "shared";
  download(file);
  return "downloaded";
}
