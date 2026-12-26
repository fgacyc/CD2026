import type { Metadata, Viewport } from "next";
import { Archivo, Nanum_Pen_Script } from "next/font/google";
import { Providers } from "./providers";
import "./globals.css";

const archivo = Archivo({ variable: "--font-archivo", subsets: ["latin"], axes: ["wdth"] });
const pen = Nanum_Pen_Script({ variable: "--font-nanum", subsets: ["latin"], weight: "400" });

export const metadata: Metadata = {
  title: "Disposable camera",
  description: "Take a photo and see it land on the big screen.",
};

export const viewport: Viewport = { themeColor: "#d4351c" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${archivo.variable} ${pen.variable} antialiased`}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
