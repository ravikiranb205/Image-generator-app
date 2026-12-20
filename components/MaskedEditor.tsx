"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Generator } from "./Generator";

const FileTypes = ["image/png", "image/jpeg", "image/webp"];
const Tips = [
  "A tailored navy wool blazer with natural folds and matching light",
  "A cream linen shirt with realistic texture and the original fit",
];

function usePreview(file: Blob | null) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!file) { setUrl(""); return; }
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url;
}

export function MaskedEditor({ configured, bedrockEnabled }: { configured: boolean; bedrockEnabled: boolean }) {
  const [mode, setMode] = useState<"mask" | "bedrock">("mask");
  const [file, setFile] = useState<File | null>(null);
  const [output, setOutput] = useState<Blob | null>(null);
  const url = usePreview(file);
  const result = usePreview(output);
  const canvas = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<ImageData[]>([]);
  const last = useRef<{ x: number; y: number; pointer: number } | null>(null);
  const [brush, setBrush] = useState(6);
  const [ready, setReady] = useState(false);
  const [painted, setPainted] = useState(false);
  const [undo, setUndo] = useState(0);
  const [prompt, setPrompt] = useState("");
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [compare, setCompare] = useState(50);

  function initMask(width: number, height: number) {
    const c = canvas.current;
    if (!c || !width || !height) return;
    const scale = Math.min(1, 960 / Math.max(width, height));
    c.width = Math.max(1, Math.round(width * scale));
    c.height = Math.max(1, Math.round(height * scale));
    strokes.current = [];
    last.current = null;
    setUndo(0);
    setPainted(false);
    setReady(true);
  }

  function brushAt(event: PointerEvent<HTMLCanvasElement>, start = false) {
    if (!ready || busy || (!start && last.current?.pointer !== event.pointerId)) return;
    if (start && (event.button !== 0 || last.current)) return;
    const c = event.currentTarget;
    const context = c.getContext("2d");
    if (!context) return;
    const rect = c.getBoundingClientRect();
    const x = (event.clientX - rect.left) * c.width / rect.width;
    const y = (event.clientY - rect.top) * c.height / rect.height;
    const size = Math.min(c.width, c.height) * brush / 100;
    if (start) {
      c.setPointerCapture(event.pointerId);
      strokes.current.push(context.getImageData(0, 0, c.width, c.height));
      if (strokes.current.length > 8) strokes.current.shift();
      setUndo(strokes.current.length);
    }
    context.fillStyle = context.strokeStyle = "#ff425d";
    context.lineWidth = size;
    context.lineCap = "round";
    context.beginPath();
    if (start || !last.current) {
      context.arc(x, y, size / 2, 0, Math.PI * 2);
      context.fill();
    } else {
      context.moveTo(last.current.x, last.current.y);
      context.lineTo(x, y);
      context.stroke();
    }
    last.current = { x, y, pointer: event.pointerId };
    setPainted(true);
  }

  function endStroke(event: PointerEvent<HTMLCanvasElement>) {
    if (last.current?.pointer === event.pointerId) last.current = null;
  }

  function resetMask(all: boolean) {
    const c = canvas.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    const pixels = all ? null : strokes.current.pop();
    if (pixels) ctx.putImageData(pixels, 0, 0);
    else ctx.clearRect(0, 0, c.width, c.height);
    if (all) strokes.current = [];
    setUndo(strokes.current.length);
    setPainted(ctx.getImageData(0, 0, c.width, c.height).data.some((value, i) => i % 4 === 3 && value >= 128));
  }

  function upload(next?: File) {
    if (!next) return;
    if (!FileTypes.includes(next.type) || next.size > 8 * 1024 * 1024) {
      setError("Choose a PNG, JPEG, or WebP photo up to 8 MB.");
      return;
    }
    setReady(false);
    setPainted(false);
    setOutput(null);
    setError("");
    setFile(next);
  }

  async function generate() {
    const c = canvas.current;
    if (!c || !file || busy || !painted || !prompt.trim() || !token.trim() || !configured) return;
    setBusy(true);
    setError("");
    try {
      const mask = await new Promise<Blob | null>(resolve => c.toBlob(resolve, "image/png"));
      if (!mask) throw new Error("Could not read the painted mask.");
      const form = new FormData();
      form.set("image", file);
      form.set("mask", mask, "mask.png");
      form.set("prompt", prompt.trim());
      const response = await fetch("/api/masked-edit", {
        method: "POST", body: form, headers: { "X-Image-Studio-Token": token.trim() },
      });
      if (!response.ok) {
        const details = await response.json().catch(() => ({}));
        throw new Error(details.error || "The edit did not finish. Check provider usage before retrying.");
      }
      if (!response.headers.get("content-type")?.startsWith("image/png")) throw new Error("The server did not return a PNG.");
      setOutput(await response.blob());
      setCompare(50);
    } catch (e) {
      setError(e instanceof Error && e.message !== "Failed to fetch" ? e.message : "Connection lost. Check provider usage before retrying.");
    } finally { setBusy(false); }
  }

  return <>
    {bedrockEnabled && <nav className="studio-nav" aria-label="Editing mode">
      <button type="button" className="pill" aria-pressed={mode === "mask"} disabled={busy}
        onClick={() => { if (mode !== "mask") { setFile(null); setOutput(null); setReady(false); setPainted(false); } setMode("mask"); }}>Masked Edit</button>
      <button type="button" className="pill" aria-pressed={mode === "bedrock"} disabled={busy}
        onClick={() => { setToken(""); setMode("bedrock"); }}>Bedrock (legacy editor)</button>
    </nav>}
    {mode === "bedrock" ? <Generator /> :
      <main className="page">
        <header className="hero">
          <p className="eyebrow">Image Studio · FLUX Fill</p>
          <h1>Edit the outfit. Keep the photo.</h1>
          <p className="lede">Paint only what should change. The PNG keeps the original pixels outside your selection.</p>
        </header>

        {!configured && <section className="banner" role="status">
          <strong>Paid edits are off.</strong>
          <p>Set <code>FAL_KEY</code> and <code>IMAGE_STUDIO_ACCESS_TOKEN</code> in the host&apos;s server secrets to enable them. Painting is available without either secret.</p>
        </section>}

        <section className="workspace">
          <div className="panel">
            <label className="field"><span>1. Choose a photo</span>
              <input type="file" accept={FileTypes.join(",")} disabled={busy}
                onChange={e => { upload(e.target.files?.[0]); e.target.value = ""; }} />
              <small>PNG, JPEG, or WebP. Up to 8 MB and 16 megapixels.</small>
            </label>
            {url && <>
              <p id="paint-tip">2. Paint the garment, leaving the face, exposed skin and background unpainted.</p>
              <div className="mask-stage">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img key={url} src={url} alt="Source photo for mask painting" draggable={false}
                  onLoad={e => initMask(e.currentTarget.naturalWidth, e.currentTarget.naturalHeight)}
                  onError={() => setError("This photo could not be opened.")} />
                <canvas ref={canvas} aria-label="Paint selection" aria-describedby="paint-tip"
                  onPointerDown={e => brushAt(e, true)} onPointerMove={e => brushAt(e)}
                  onPointerUp={endStroke} onPointerCancel={endStroke} onLostPointerCapture={endStroke} />
              </div>
              <div className="mask-toolbar">
                <label>Brush size <input type="range" min="1" max="22" value={brush} disabled={busy}
                  onChange={e => setBrush(Number(e.target.value))} /></label>
                <button type="button" className="pill" disabled={busy || undo === 0} onClick={() => resetMask(false)}>Undo</button>
                <button type="button" className="pill" disabled={busy || !painted} onClick={() => resetMask(true)}>Clear</button>
              </div>
            </>}
            <label className="field"><span>3. Describe the replacement</span>
              <textarea value={prompt} rows={3} maxLength={1200} disabled={busy}
                onChange={e => setPrompt(e.target.value)} placeholder={Tips[0]} />
            </label>
            <div className="pills">
              <button type="button" className="pill" disabled={busy} onClick={() => setPrompt(Tips[0])}>Navy blazer</button>
              <button type="button" className="pill" disabled={busy} onClick={() => setPrompt(Tips[1])}>Linen shirt</button>
            </div>
            <label className="field"><span>Studio access code</span>
              <input type="password" value={token} maxLength={256} autoComplete="off" disabled={busy || !configured}
                onChange={e => setToken(e.target.value)} />
            </label>
            <p className="mask-disclosure">Est. $0.05 per edit at fal&apos;s current list price. fal receives the selected area with nearby context. Only use photos you have permission to edit and share with fal.</p>
            <button className="generate" type="button" onClick={generate}
              disabled={!configured || !file || !ready || !painted || !prompt.trim() || !token.trim() || busy}>
              {busy ? "Editing…" : "Generate masked edit"}
            </button>
            {error && <p className="error" role="alert">{error}</p>}
          </div>
          <div className="panel result-panel" aria-busy={busy}>
            {result && url ? <>
              <div className="mask-compare">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={result} alt="Edited photo" />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="mask-before" src={url} alt="Original photo" style={{ clipPath: `inset(0 ${100 - compare}% 0 0)` }} />
              </div>
              <label className="field"><span>Compare original and edit</span>
                <input type="range" min="0" max="100" value={compare} onChange={e => setCompare(Number(e.target.value))} />
              </label>
              <a className="download" href={result} download="image-studio-edit.png">Download PNG</a>
            </> : <div className="empty-result"><p>{busy ? "Generating the selected area…" : "The edited photo will appear here."}</p>
              <small>The rest of the image is copied from your source, not redrawn.</small></div>}
          </div>
        </section>
      </main>}
  </>;
}
