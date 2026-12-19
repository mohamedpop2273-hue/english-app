import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lets a second local copy (test mode) run without clashing with the main one.
  distDir: process.env.NEXT_DIST_DIR || ".next",
};

export default nextConfig;
