import { ImageResponse } from "next/og";

/** Draws the app icon at any size (used for PWA + Apple icons). */
export function iconImage(size: number, rounded = false) {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(135deg, #6366f1 0%, #4338ca 100%)",
          borderRadius: rounded ? size * 0.22 : 0,
          color: "white",
          fontSize: size * 0.42,
          fontWeight: 800,
          letterSpacing: -size * 0.01,
        }}
      >
        En
      </div>
    ),
    { width: size, height: size },
  );
}
