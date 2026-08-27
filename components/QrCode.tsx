"use client";

import { useEffect, useRef } from "react";
import QRCode from "qrcode";

export default function QrCode({ value, size = 190 }: { value: string; size?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!canvas.current || !value) return;
    void QRCode.toCanvas(canvas.current, value, {
      width: size,
      margin: 2,
      errorCorrectionLevel: "M",
      color: { dark: "#17121f", light: "#eee5d2" },
    });
  }, [size, value]);

  return (
    <canvas
      ref={canvas}
      className="bb-qr"
      width={size}
      height={size}
      role="img"
      aria-label="QR code for joining this room"
    />
  );
}
