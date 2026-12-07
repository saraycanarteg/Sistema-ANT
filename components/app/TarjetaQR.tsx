"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

/** Código QR del turno: solo lleva el token firmado (id y vencimiento), nunca datos personales. */
export function TarjetaQR({ valor, leyenda }: { valor: string; leyenda?: string }) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let vigente = true;
    QRCode.toDataURL(valor, { errorCorrectionLevel: "M", margin: 1, width: 240 })
      .then((url) => vigente && setSrc(url))
      .catch(() => vigente && setSrc(null));
    return () => {
      vigente = false;
    };
  }, [valor]);

  return (
    <figure className="flex flex-col items-center gap-3 rounded-lg border border-borde bg-white p-3">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- data URL generada en el navegador
        <img src={src} alt="Código QR del turno" width={240} height={240} className="size-48" />
      ) : (
        <div aria-hidden className="size-48 animate-pulse rounded-lg bg-superficie" />
      )}
      {leyenda && <figcaption className="text-center text-sm text-texto-suave">{leyenda}</figcaption>}
    </figure>
  );
}
