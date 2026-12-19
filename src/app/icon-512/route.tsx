import { iconImage } from "@/lib/iconArt";

export const dynamic = "force-static";

export function GET() {
  return iconImage(512);
}
