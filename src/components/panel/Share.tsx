"use client";
import { useEffect, useRef, useState } from "react";
import { Copy, Download, Share2 } from "lucide-react";
import { pt, t } from "@/content/pt-BR";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { usePanel } from "./PanelContext";

export function Share() {
  const { slug, config } = usePanel();
  const toast = useToast();
  const [link, setLink] = useState(`/${slug}`);
  const [qr, setQr] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const l = `${window.location.origin}/${slug}`;
    setLink(l);
    void import("qrcode").then(async (QR) => {
      setQr(await QR.toDataURL(l, { width: 480, margin: 1, color: { dark: "#05053F", light: "#FFFFFF" } }));
    });
  }, [slug]);

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast("Copiado!", "success");
    } catch {
      toast("Não deu pra copiar. Segure o texto e copie.", "error");
    }
  }

  async function share() {
    const text = t(pt.launch.clients, { link });
    if (navigator.share) {
      try {
        await navigator.share({ title: config.shop.name, text, url: link });
        return;
      } catch {
        /* cancelado: cai no WhatsApp */
      }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  }

  /** Arte A5 (148×210mm a 300dpi ≈ 1748×2480) com logo, texto e QR */
  async function downloadArt() {
    const QR = await import("qrcode");
    const canvas = canvasRef.current ?? document.createElement("canvas");
    const W = 1748;
    const H = 2480;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#05053F";
    ctx.fillRect(0, 0, W, H);
    // faixa do poste
    for (let x = -H; x < W + H; x += 160) {
      [["#C8CADF", 0], ["#04045C", 40], ["#F4F5FB", 80], ["#04045C", 120]].forEach(([c, o]) => {
        ctx.fillStyle = c as string;
        ctx.beginPath();
        const x0 = x + (o as number);
        ctx.moveTo(x0, 0);
        ctx.lineTo(x0 + 40, 0);
        ctx.lineTo(x0 + 40 - 40, 40);
        ctx.lineTo(x0 - 40, 40);
        ctx.fill();
      });
    }
    const logo = new Image();
    logo.src = "/brand/logo-estudio-e.png";
    await logo.decode();
    ctx.drawImage(logo, (W - 520) / 2, 170, 520, 520);
    ctx.fillStyle = "#F4F5FB";
    ctx.textAlign = "center";
    ctx.font = "700 120px Georgia, serif";
    ctx.fillText(config.shop.name, W / 2, 860);
    ctx.font = "500 78px system-ui, sans-serif";
    wrap(ctx, pt.launch.qr, W / 2, 1010, W - 260, 96);
    const qrUrl = await QR.toDataURL(link, { width: 1000, margin: 2, color: { dark: "#05053F", light: "#FFFFFF" } });
    const q = new Image();
    q.src = qrUrl;
    await q.decode();
    ctx.fillStyle = "#FFFFFF";
    roundRect(ctx, (W - 1060) / 2, 1240, 1060, 1060, 48);
    ctx.drawImage(q, (W - 1000) / 2, 1270, 1000, 1000);
    ctx.fillStyle = "#B3B5D6";
    ctx.font = "500 54px system-ui, sans-serif";
    ctx.fillText(link.replace(/^https?:\/\//, ""), W / 2, 2400);
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = "qr-agendamento-estudio-e-A5.png";
    a.click();
  }

  const texts = [
    { title: "Mensagem para clientes", text: t(pt.launch.clients, { link }) },
    { title: "Status / Instagram", text: t(pt.launch.status, { link }) },
    { title: "Texto do QR impresso", text: pt.launch.qr },
  ];

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-[28px]">{pt.panel.navShare}</h1>

      <section className="flex flex-col gap-3 rounded-[var(--radius)] border border-border-strong bg-surface p-4">
        <h2 className="text-[20px]">Link de agendamento</h2>
        <p className="break-all rounded-xl bg-bg px-3 py-3 font-mono text-[15px]">{link}</p>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" icon={<Copy className="size-5" aria-hidden="true" />} onClick={() => void copy(link)}>Copiar</Button>
          <Button variant="secondary" icon={<Share2 className="size-5" aria-hidden="true" />} onClick={() => void share()}>Compartilhar</Button>
        </div>
      </section>

      <section className="flex flex-col items-center gap-3 rounded-[var(--radius)] border border-border bg-surface p-4">
        <h2 className="self-start text-[20px]">QR code</h2>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {qr ? <img src={qr} alt={`QR code para ${link}`} width={240} height={240} className="rounded-xl" /> : <div className="skeleton size-60 rounded-xl" />}
        <p className="text-center text-muted">{pt.launch.qr}</p>
        <Button full icon={<Download className="size-5" aria-hidden="true" />} onClick={() => void downloadArt()}>
          Baixar arte A5 (PNG)
        </Button>
        <canvas ref={canvasRef} className="hidden" />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-[20px]">Textos prontos</h2>
        {texts.map((x) => (
          <div key={x.title} className="flex flex-col gap-2 rounded-[var(--radius)] border border-border bg-surface p-4">
            <p className="text-[14px] font-semibold text-muted">{x.title}</p>
            <p className="whitespace-pre-wrap">{x.text}</p>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" icon={<Copy className="size-4" aria-hidden="true" />} onClick={() => void copy(x.text)}>Copiar</Button>
              <a className="flex h-10 items-center px-2 text-[15px] underline underline-offset-4" href={`https://wa.me/?text=${encodeURIComponent(x.text)}`} target="_blank" rel="noopener noreferrer">
                Enviar no WhatsApp
              </a>
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}

function wrap(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, lh: number) {
  const words = text.split(" ");
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, y);
      line = w;
      y += lh;
    } else line = test;
  }
  ctx.fillText(line, x, y);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.fill();
}
