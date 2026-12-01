import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import path from "node:path";

export const runtime = "nodejs";
export const alt = "Estudio É · Agende seu horário";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OgImage() {
  const logo = await readFile(path.join(process.cwd(), "public/brand/logo-estudio-e.png"));
  const src = `data:image/png;base64,${logo.toString("base64")}`;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#05053F", color: "#F4F5FB" }}>
        <div
          style={{
            height: 14,
            width: "100%",
            display: "flex",
            backgroundImage: "repeating-linear-gradient(-45deg, #C8CADF 0 20px, #04045C 20px 40px, #F4F5FB 40px 60px, #04045C 60px 80px)",
          }}
        />
        <div style={{ flex: 1, display: "flex", alignItems: "center", padding: "0 80px", gap: 64 }}>
          <img src={src} width={380} height={380} alt="" />
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <div style={{ fontSize: 84, fontWeight: 700, fontFamily: "serif", lineHeight: 1 }}>Estudio É</div>
            <div style={{ fontSize: 52, lineHeight: 1.1 }}>Agende seu horário</div>
            <div style={{ fontSize: 30, color: "#B3B5D6" }}>Corte, barba e sobrancelha na Cachoeirinha</div>
          </div>
        </div>
      </div>
    ),
    size,
  );
}
