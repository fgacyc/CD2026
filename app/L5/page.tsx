import type { Metadata } from "next";
import { Wall } from "./wall";

export const metadata: Metadata = { title: "Big screen" };

export default function ScreenPage() {
  return <Wall />;
}
