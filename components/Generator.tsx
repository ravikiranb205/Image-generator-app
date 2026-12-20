"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ASPECT_RATIOS,
  DEFAULT_ASPECT_RATIO,
  DEFAULT_CONTROL_STRENGTH,
  DEFAULT_FIDELITY,
  DEFAULT_MODEL_ID,
  MODEL_LIST,
  MODELS,
  type AspectRatio,
  type ModelId,
  type OutputFormat,
} from "@/lib/models";

type Health = {
  ok: boolean;
  credentialsConfigured: boolean;
  region: string;
};

type ResultState = {
  url: string;
  mimeType: string;
  seed: number | null;
  modelId: string;
  outputFormat: string;
};

const ACCEPT = "image/png,image/jpeg,image/webp";
const SEARCH_PILLS = [
  { label: "Clothing / Outfit", value: "clothing, outfit" },
  { label: "Background", value: "background" },
  { label: "Shirt / Top", value: "shirt, top" },
];

export function Generator() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [prompt, setPrompt] = useState("");
  const [searchPrompt, setSearchPrompt] = useState("");
  const [modelId, setModelId] = useState<ModelId>(DEFAULT_MODEL_ID);
  const [controlStrength, setControlStrength] = useState(DEFAULT_CONTROL_STRENGTH);
  const [fidelity, setFidelity] = useState(DEFAULT_FIDELITY);
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>(DEFAULT_ASPECT_RATIO);
  const [negativePrompt, setNegativePrompt] = useState("");
  const [seed, setSeed] = useState("");
  const [outputFormat, setOutputFormat] = useState<OutputFormat>("png");
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ResultState | null>(null);
  const [compare, setCompare] = useState(50);

  const model = MODELS[modelId];
  const formats = model.outputFormats;

  useEffect(() => {
    fetch("/api/health")
      .then((response) => response.json())
      .then((data: Health) => setHealth(data))
      .catch(() =>
        setHealth({ ok: false, credentialsConfigured: false, region: "us-west-2" }),
      );
  }, []);

  useEffect(() => {
    if (!formats.includes(outputFormat)) {
      setOutputFormat("png");
    }
  }, [formats, outputFormat]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    return () => {
      if (result?.url) URL.revokeObjectURL(result.url);
    };
  }, [result]);

  const isSearchReplace = model.kind === "search-replace";
  const canGenerate = Boolean(
    file &&
      prompt.trim() &&
      (!isSearchReplace || searchPrompt.trim()) &&
      !busy,
  );

  const setupNeeded = health !== null && !health.credentialsConfigured;

  function applyFile(next: File | undefined) {
    if (!next) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(next.type)) {
      setError("Upload a PNG, JPEG, or WebP image.");
      return;
    }
    setError(null);
    setFile(next);
    setPreviewUrl((current) => {
      if (current) URL.revokeObjectURL(current);
      return URL.createObjectURL(next);
    });
    setResult((current) => {
      if (current?.url) URL.revokeObjectURL(current.url);
      return null;
    });
  }

  async function generate() {
    if (!file) {
      setError("Attach a source image first.");
      return;
    }
    if (isSearchReplace && !searchPrompt.trim()) {
      setError("Enter what to replace in the source image.");
      return;
    }
    if (!prompt.trim()) {
      setError(
        isSearchReplace
          ? "Enter what to replace the selected element with."
          : "Enter a prompt describing the transformation.",
      );
      return;
    }

    setBusy(true);
    setError(null);

    const form = new FormData();
    form.set("image", file);
    form.set("prompt", prompt.trim());
    form.set("modelId", modelId);
    if (isSearchReplace) form.set("searchPrompt", searchPrompt.trim());
    form.set("controlStrength", String(controlStrength));
    form.set("fidelity", String(fidelity));
    form.set("aspectRatio", aspectRatio);
    form.set("outputFormat", outputFormat);
    if (negativePrompt.trim()) form.set("negativePrompt", negativePrompt.trim());
    if (seed.trim()) form.set("seed", seed.trim());

    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        body: form,
      });
      const data = await response.json();
      if (!response.ok) {
        const details = [
          data.region ? `Region: ${data.region}` : null,
          data.modelId ? `Model: ${data.modelId}` : null,
        ]
          .filter(Boolean)
          .join(" · ");
        const message = data.error || "Generation failed.";
        const alreadyShown =
          (!data.region || message.includes(String(data.region))) &&
          (!data.modelId || message.includes(String(data.modelId)));
        setError(details && !alreadyShown ? `${message} ${details}` : message);
        return;
      }
      const binary = atob(data.imageBase64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
      const blob = new Blob([bytes], { type: data.mimeType || "image/png" });
      const url = URL.createObjectURL(blob);
      setResult((current) => {
        if (current?.url) URL.revokeObjectURL(current.url);
        return {
          url,
          mimeType: data.mimeType || "image/png",
          seed: data.seed ?? null,
          modelId: data.modelId,
          outputFormat: data.outputFormat,
        };
      });
      setCompare(50);
    } catch {
      setError("Could not reach the generation service.");
    } finally {
      setBusy(false);
    }
  }

  function downloadResult() {
    if (!result) return;
    const link = document.createElement("a");
    link.href = result.url;
    link.download = `bedrock-${result.modelId.replace(/[:.]/g, "-")}.${result.outputFormat === "jpeg" ? "jpg" : result.outputFormat}`;
    link.click();
  }

  const regionLabel = health?.region || "us-west-2";
  const controlStrengthLabel = useMemo(
    () => controlStrength.toFixed(2),
    [controlStrength],
  );
  const fidelityLabel = useMemo(() => fidelity.toFixed(2), [fidelity]);

  return (
    <main className="page">
      <header className="hero">
        <p className="eyebrow">Amazon Bedrock · {regionLabel}</p>
        <h1>Transform an image with a prompt</h1>
        <p className="lede">
          Upload a photo, describe the change, and generate a new image with
          Stability AI models. Credentials stay on the server.
        </p>
      </header>

      {setupNeeded ? (
        <section className="banner" role="status">
          <strong>AWS credentials are not configured.</strong>
          <p>
            Set <code>AWS_ACCESS_KEY_ID</code>, <code>AWS_SECRET_ACCESS_KEY</code>,
            and <code>AWS_REGION=us-west-2</code>
            {health ? ` (active region: ${health.region})` : ""}. On the hosted
            app, set <code>BEDROCK_ACCESS_KEY_ID</code>,{" "}
            <code>BEDROCK_SECRET_ACCESS_KEY</code>, and{" "}
            <code>BEDROCK_REGION=us-west-2</code>. Optional:{" "}
            <code>AWS_SESSION_TOKEN</code> or <code>BEDROCK_SESSION_TOKEN</code>.
            The app will keep running; Generate will explain this until the
            variables are present.
          </p>
        </section>
      ) : null}

      <section className="workspace">
        <div className="panel">
          <div
            className={`dropzone ${dragOver ? "is-over" : ""} ${previewUrl ? "has-image" : ""}`}
            onDragOver={(event) => {
              event.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragOver(false);
              applyFile(event.dataTransfer.files[0]);
            }}
            onClick={() => inputRef.current?.click()}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                inputRef.current?.click();
              }
            }}
            role="button"
            tabIndex={0}
            aria-label="Upload a source image"
          >
            <input
              ref={inputRef}
              type="file"
              accept={ACCEPT}
              hidden
              onChange={(event) => applyFile(event.target.files?.[0])}
            />
            {previewUrl ? (
              // Blob URLs from the local file picker cannot use next/image.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={previewUrl} alt="Source preview" />
            ) : (
              <div className="drop-copy">
                <span>Drop a PNG, JPEG, or WebP here</span>
                <small>or click to choose a file</small>
              </div>
            )}
          </div>

          <label className="field">
            <span>Model</span>
            <select
              value={modelId}
              onChange={(event) => setModelId(event.target.value as ModelId)}
            >
              {MODEL_LIST.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
            <small>{model.description}</small>
          </label>

          {isSearchReplace ? (
            <label className="field">
              <span>What to replace</span>
              <input
                type="text"
                required
                value={searchPrompt}
                onChange={(event) => setSearchPrompt(event.target.value)}
                placeholder="e.g. clothing, outfit, dress, shirt and pants"
              />
              <small>Required. Name the element to find and replace.</small>
              <div className="pills">
                {SEARCH_PILLS.map((pill) => (
                  <button
                    key={pill.value}
                    type="button"
                    className="pill"
                    onClick={() => setSearchPrompt(pill.value)}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>
            </label>
          ) : null}

          <label className="field">
            <span>{isSearchReplace ? "Replace with" : "Prompt"}</span>
            <textarea
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              placeholder={
                isSearchReplace
                  ? "a navy wool coat with silver buttons"
                  : "Turn this photo into a watercolor illustration with soft evening light"
              }
              rows={4}
            />
          </label>

          <details
            className="advanced"
            open={advancedOpen}
            onToggle={(event) =>
              setAdvancedOpen((event.target as HTMLDetailsElement).open)
            }
          >
            <summary>Advanced options</summary>
            <div className="advanced-body">
              {model.kind === "control-structure" ? (
                <label className="field">
                  <span>
                    Control Strength <em>{controlStrengthLabel}</em>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={controlStrength}
                    onChange={(event) =>
                      setControlStrength(Number(event.target.value))
                    }
                  />
                  <small>
                    0.00 gives the prompt more freedom. 1.00 keeps the source
                    structure most strongly.
                  </small>
                </label>
              ) : model.kind === "style-guide" ? (
                <>
                  <label className="field">
                    <span>
                      Style Fidelity <em>{fidelityLabel}</em>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.01}
                      value={fidelity}
                      onChange={(event) => setFidelity(Number(event.target.value))}
                    />
                    <small>
                      0.00 loosens the source style. 1.00 matches it more closely.
                    </small>
                  </label>
                  <label className="field">
                    <span>Aspect Ratio</span>
                    <select
                      value={aspectRatio}
                      onChange={(event) =>
                        setAspectRatio(event.target.value as AspectRatio)
                      }
                    >
                      {ASPECT_RATIOS.map((ratio) => (
                        <option key={ratio} value={ratio}>
                          {ratio}
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              ) : null}

              <label className="field">
                <span>Negative prompt</span>
                <input
                  type="text"
                  value={negativePrompt}
                  onChange={(event) => setNegativePrompt(event.target.value)}
                  placeholder="blurry, extra fingers, watermark"
                />
              </label>

              <div className="split">
                <label className="field">
                  <span>Seed</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={seed}
                    onChange={(event) => setSeed(event.target.value)}
                    placeholder="Random"
                  />
                </label>
                <label className="field">
                  <span>Output format</span>
                  <select
                    value={outputFormat}
                    onChange={(event) =>
                      setOutputFormat(event.target.value as OutputFormat)
                    }
                  >
                    {formats.map((format) => (
                      <option key={format} value={format}>
                        {format.toUpperCase()}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
          </details>

          <button
            className="generate"
            type="button"
            onClick={generate}
            disabled={!canGenerate}
          >
            {busy ? "Generating…" : "Generate"}
          </button>
          {error ? <p className="error">{error}</p> : null}
        </div>

        <div className="panel result-panel">
          {result && previewUrl ? (
            <>
              <div className="compare">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={result.url} alt="Generated result" />
                <div
                  className="compare-before"
                  style={{ width: `${compare}%` }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewUrl}
                    alt="Original source"
                    style={{ width: `${compare === 0 ? 100 : 10000 / compare}%` }}
                  />
                </div>
                <input
                  className="compare-slider"
                  type="range"
                  min={0}
                  max={100}
                  value={compare}
                  onChange={(event) => setCompare(Number(event.target.value))}
                  aria-label="Compare before and after"
                />
              </div>
              <div className="result-meta">
                <p>
                  {MODELS[result.modelId as ModelId]?.label || result.modelId}
                  {result.seed != null ? ` · seed ${result.seed}` : ""}
                </p>
                <button type="button" className="download" onClick={downloadResult}>
                  Download
                </button>
              </div>
              <div className="pair">
                <figure>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={previewUrl} alt="Before" />
                  <figcaption>Before</figcaption>
                </figure>
                <figure>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={result.url} alt="After" />
                  <figcaption>After</figcaption>
                </figure>
              </div>
            </>
          ) : (
            <div className="empty-result">
              <p>The generated image will appear here.</p>
              <small>After generation you can compare before and after, then download the result.</small>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
