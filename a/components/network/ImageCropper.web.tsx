import { useCallback, useEffect, useRef, useState } from "react";

export type CropResult = { blob: Blob; uri: string; base64: string };

type Props = {
  file: Blob;
  /** genişlik / yükseklik: banner için 3, avatar için 1 */
  aspect: number;
  outputWidth: number;
  title: string;
  onCancel: () => void;
  onDone: (result: CropResult) => void;
};

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const value = String(reader.result ?? "");
      resolve(value.slice(value.indexOf(",") + 1));
    };
    reader.onerror = () => reject(new Error("Görsel okunamadı."));
    reader.readAsDataURL(blob);
  });
}

/**
 * Web kırpma penceresi: görseli sürükleyerek konumlandır, kaydırıcıyla yakınlaştır.
 * Çıktı her zaman JPEG'dir (kapak 3:1, avatar 1:1).
 */
export function ImageCropper({
  file,
  aspect,
  outputWidth,
  title,
  onCancel,
  onDone,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(
    null,
  );
  const [ready, setReady] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const frameWidth = Math.min(
    560,
    (typeof window !== "undefined" ? window.innerWidth : 600) - 48,
  );
  const frameHeight = Math.round(frameWidth / aspect);

  const baseScale = useCallback(() => {
    const img = imageRef.current;
    if (!img) return 1;
    return Math.max(frameWidth / img.naturalWidth, frameHeight / img.naturalHeight);
  }, [frameWidth, frameHeight]);

  const clamp = useCallback(
    (x: number, y: number, z: number) => {
      const img = imageRef.current;
      if (!img) return { x: 0, y: 0 };
      const scale = baseScale() * z;
      const minX = frameWidth - img.naturalWidth * scale;
      const minY = frameHeight - img.naturalHeight * scale;
      return {
        x: Math.min(0, Math.max(minX, x)),
        y: Math.min(0, Math.max(minY, y)),
      };
    },
    [baseScale, frameWidth, frameHeight],
  );

  useEffect(() => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      imageRef.current = img;
      const scale = Math.max(
        frameWidth / img.naturalWidth,
        frameHeight / img.naturalHeight,
      );
      setZoom(1);
      setOffset({
        x: (frameWidth - img.naturalWidth * scale) / 2,
        y: (frameHeight - img.naturalHeight * scale) / 2,
      });
      setReady(true);
    };
    img.onerror = () => setError("Bu dosya görsel olarak açılamadı.");
    img.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file, frameWidth, frameHeight]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const img = imageRef.current;
    if (!canvas || !img || !ready) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    const scale = baseScale() * zoom;
    context.clearRect(0, 0, frameWidth, frameHeight);
    context.drawImage(
      img,
      offset.x,
      offset.y,
      img.naturalWidth * scale,
      img.naturalHeight * scale,
    );
  }, [ready, zoom, offset, baseScale, frameWidth, frameHeight]);

  const changeZoom = (next: number) => {
    const clampedZoom = Math.min(4, Math.max(1, next));
    const img = imageRef.current;
    if (!img) return;
    const oldScale = baseScale() * zoom;
    const newScale = baseScale() * clampedZoom;
    // Çerçevenin merkezindeki nokta yakınlaştırmada yerinde kalsın.
    const centerX = (frameWidth / 2 - offset.x) / oldScale;
    const centerY = (frameHeight / 2 - offset.y) / oldScale;
    setZoom(clampedZoom);
    setOffset(
      clamp(
        frameWidth / 2 - centerX * newScale,
        frameHeight / 2 - centerY * newScale,
        clampedZoom,
      ),
    );
  };

  const confirm = async () => {
    const img = imageRef.current;
    if (!img) return;
    setBusy(true);
    setError(null);
    try {
      const scale = baseScale() * zoom;
      const output = document.createElement("canvas");
      output.width = outputWidth;
      output.height = Math.round(outputWidth / aspect);
      const context = output.getContext("2d");
      if (!context) throw new Error("Tarayıcı kırpmayı desteklemiyor.");
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, output.width, output.height);
      context.drawImage(
        img,
        -offset.x / scale,
        -offset.y / scale,
        frameWidth / scale,
        frameHeight / scale,
        0,
        0,
        output.width,
        output.height,
      );
      const blob = await new Promise<Blob>((resolve, reject) =>
        output.toBlob(
          (value) => (value ? resolve(value) : reject(new Error("Kırpılamadı."))),
          "image/jpeg",
          0.9,
        ),
      );
      const base64 = await blobToBase64(blob);
      onDone({ blob, uri: URL.createObjectURL(blob), base64 });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Kırpılamadı.");
      setBusy(false);
    }
  };

  const buttonStyle = {
    minHeight: 44,
    padding: "0 18px",
    borderRadius: 8,
    border: "1px solid #c7ccd6",
    background: "#ffffff",
    color: "#1F3354",
    fontWeight: 700,
    cursor: "pointer",
  } as const;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1000,
        background: "rgba(10, 14, 22, 0.72)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
        overflowY: "auto",
      }}
    >
      <div
        style={{
          background: "#ffffff",
          color: "#1E293B",
          borderRadius: 12,
          padding: 20,
          width: frameWidth + 40,
          maxWidth: "100%",
          boxSizing: "border-box",
          fontFamily: "system-ui, sans-serif",
        }}
      >
        <div style={{ fontWeight: 800, fontSize: 18, marginBottom: 4 }}>
          {title}
        </div>
        <div style={{ fontSize: 13, color: "#5B6473", marginBottom: 12 }}>
          Görseli sürükleyerek konumlandır, kaydırıcıyla yakınlaştır.
        </div>
        <div
          style={{
            width: frameWidth,
            height: frameHeight,
            maxWidth: "100%",
            overflow: "hidden",
            borderRadius: aspect === 1 ? "50%" : 8,
            background: "#e5e7eb",
            touchAction: "none",
            cursor: drag.current ? "grabbing" : "grab",
          }}
          onPointerDown={(event) => {
            (event.currentTarget as HTMLElement).setPointerCapture(
              event.pointerId,
            );
            drag.current = {
              x: event.clientX,
              y: event.clientY,
              ox: offset.x,
              oy: offset.y,
            };
          }}
          onPointerMove={(event) => {
            const start = drag.current;
            if (!start) return;
            setOffset(
              clamp(
                start.ox + (event.clientX - start.x),
                start.oy + (event.clientY - start.y),
                zoom,
              ),
            );
          }}
          onPointerUp={() => {
            drag.current = null;
          }}
          onPointerCancel={() => {
            drag.current = null;
          }}
        >
          <canvas
            ref={canvasRef}
            width={frameWidth}
            height={frameHeight}
            style={{ display: "block", width: "100%", height: "100%" }}
          />
        </div>
        <label
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            marginTop: 14,
            fontSize: 13,
            fontWeight: 700,
          }}
        >
          Yakınlaştır
          <input
            type="range"
            min={1}
            max={4}
            step={0.01}
            value={zoom}
            disabled={!ready}
            onChange={(event) => changeZoom(Number(event.target.value))}
            style={{ flex: 1 }}
          />
        </label>
        {error ? (
          <div role="alert" style={{ color: "#B42335", marginTop: 10 }}>
            {error}
          </div>
        ) : null}
        <div
          style={{
            display: "flex",
            gap: 10,
            justifyContent: "flex-end",
            marginTop: 16,
          }}
        >
          <button type="button" style={buttonStyle} onClick={onCancel}>
            Vazgeç
          </button>
          <button
            type="button"
            disabled={!ready || busy}
            onClick={confirm}
            style={{
              ...buttonStyle,
              background: "#B42335",
              borderColor: "#B42335",
              color: "#ffffff",
              opacity: !ready || busy ? 0.6 : 1,
            }}
          >
            {busy ? "Hazırlanıyor…" : "Kırp ve kullan"}
          </button>
        </div>
      </div>
    </div>
  );
}
