import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AppProvider } from "@/components/AppProvider";
import { SWRegister } from "@/components/SWRegister";

export const metadata: Metadata = {
  title: "English App",
  description: "Learn English from beginner to advanced, step by step.",
  appleWebApp: { capable: true, title: "English App", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#4f46e5",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" dir="ltr">
      <body className="antialiased min-h-dvh">
        <AppProvider>
          <main className="mx-auto w-full max-w-md min-h-dvh px-4">{children}</main>
        </AppProvider>
        <SWRegister />
      </body>
    </html>
  );
}
