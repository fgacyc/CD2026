import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Providers } from "./providers";
import "./globals.css";

const beautique = localFont({
  variable: "--font-beautique",
  adjustFontFallback: "Times New Roman",
  src: [
    { path: "../public/fonts/BeautiqueDisplay-Medium-BF63fd5fa832247.otf", weight: "500" },
    { path: "../public/fonts/BeautiqueDisplay-Bold-BF63fd5fa862a03.otf", weight: "700" },
    { path: "../public/fonts/BeautiqueDisplay-Black-BF63fd5fa82b67d.otf", weight: "900" },
    // The event mark on polaroids.
    {
      path: "../public/fonts/BeautiqueDisplay-BoldItalic-BF63fd5fa6b9908.otf",
      weight: "700",
      style: "italic",
    },
  ],
});
// Polaroid captions only.
const condensed = localFont({
  variable: "--font-beautique-condensed",
  adjustFontFallback: "Times New Roman",
  src: [
    { path: "../public/fonts/BeautiqueDisplayCondensed-Bold-BF63fd5fb154ef6.otf", weight: "700" },
    {
      path: "../public/fonts/BeautiqueDisplayCondensed-MediumItalic-BF63fd5fb374f0a.otf",
      weight: "500",
      style: "italic",
    },
  ],
});

export const metadata: Metadata = {
  title: "Disposable camera",
  description: "Take a photo and see it land on the big screen.",
};

export const viewport: Viewport = { themeColor: "#080606" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${beautique.variable} ${condensed.variable} antialiased`}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
