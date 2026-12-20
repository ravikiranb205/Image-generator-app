# Image-to-image generator (Amazon Bedrock)

A small web app that transforms an uploaded image from a text prompt using Stability AI models on Amazon Bedrock in **us-west-2**.

- **Stable Diffusion 3.5 Large** — `stability.sd3-5-large-v1:0` (default)
- **Stable Image Ultra** — `stability.stable-image-ultra-v1:1`

Bedrock is called only from the server with `@aws-sdk/client-bedrock-runtime`. AWS keys are never sent to the browser.

## Features

- Drag-and-drop or file picker for PNG, JPEG, and WebP, with a live preview
- Prompt-driven image-to-image generation
- Before/after comparison slider and one-click download
- Collapsible advanced options: model, strength (0.0–1.0, default 0.65), negative prompt, seed, output format
- `/api/health` reports whether credentials are configured (boolean only) and the active region
- The UI still loads when credentials are missing, with a setup banner and a clear Generate error

## Amazon Bedrock request schemas

Both models are invoked with `InvokeModel` on `bedrock-runtime` in `us-west-2`. These models are available in-region in Oregon only.

### Stable Diffusion 3.5 Large (`stability.sd3-5-large-v1:0`)

Image-to-image requires `prompt`, `image`, and `strength`. This app also sets `mode` to `image-to-image`.

```json
{
  "prompt": "Turn this photo into a watercolor illustration",
  "image": "<base64 jpeg/png/webp>",
  "mode": "image-to-image",
  "strength": 0.65,
  "negative_prompt": "blurry, watermark",
  "seed": 42,
  "output_format": "png"
}
```

| Field | Notes |
| --- | --- |
| `prompt` | Required. Up to 10,000 characters. |
| `image` | Required for image-to-image. Base64 JPEG, PNG, or WebP. Minimum 64 px per side. |
| `mode` | `image-to-image` (default without this field is text-to-image). |
| `strength` | `0.0`–`1.0`. `0` preserves the source; `1` ignores it. |
| `negative_prompt` | Optional. Up to 10,000 characters. |
| `seed` | Optional. `0`–`4294967294`. `0` or omitted means random. |
| `output_format` | `png` (default), `jpeg`, or `webp`. |

### Stable Image Ultra (`stability.stable-image-ultra-v1:1`)

Bedrock documents image-to-image with `image` and `strength`. Ultra does **not** use the SD 3.5 `mode` field (`mode` is documented only as `text-to-image`).

```json
{
  "prompt": "Turn this photo into a watercolor illustration",
  "image": "<base64 jpeg/png/webp>",
  "strength": 0.65,
  "negative_prompt": "blurry, watermark",
  "seed": 42,
  "output_format": "png"
}
```

| Field | Notes |
| --- | --- |
| `prompt` | Required. Up to 10,000 characters. |
| `image` | Base64 JPEG, PNG, or WebP. |
| `strength` | `0.0`–`1.0`. Lower values stay closer to the source. Bedrock default is `0.35`; this app defaults to `0.65`. |
| `negative_prompt` | Optional. Up to 10,000 characters. |
| `seed` | Optional. Bedrock documents `0`–`4294967295`. `0` or omitted means random. |
| `output_format` | Bedrock documents **JPEG or PNG** (not WebP). Documented output size is 640–1,536 px per side. |

The Ultra model card currently lists image input as unsupported, while the Ultra request/response page documents image-to-image. This app follows the request/response page. If Bedrock rejects an Ultra image-to-image call, use Stable Diffusion 3.5 Large.

### Response (both models)

```json
{
  "seeds": [2130420379],
  "finish_reasons": [null],
  "images": ["<base64>"]
}
```

A non-null `finish_reasons` value (`Filter reason: prompt`, `Filter reason: output image`, `Filter reason: input image`, or `Inference error`) means the request was filtered or failed.

The server resizes source images to each model's documented side limits before calling Bedrock: SD 3.5 Large 64–1,536 px, Ultra 640–1,536 px.

## AWS IAM permissions

Attach a policy that allows `InvokeModel` on the Stability foundation models in `us-west-2`:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "BedrockStabilityInvoke",
      "Effect": "Allow",
      "Action": "bedrock:InvokeModel",
      "Resource": "arn:aws:bedrock:us-west-2::foundation-model/stability.*"
    }
  ]
}
```

## Enable the Stability models

1. Open the Amazon Bedrock console in **us-west-2 (Oregon)**.
2. Open **Model access** (or **Model catalog**) and request access to:
   - Stability AI Stable Diffusion 3.5 Large
   - Stability AI Stable Image Ultra
3. Wait until access is granted. Invoking a model that is not enabled returns an access error.

These models are in Legacy status on Bedrock, with a published end-of-life date of May 9, 2027. They remain invocable in `us-west-2` until that date.

## Environment variables

Set these in the process environment. Do not commit real values.

| Variable | Required | Purpose |
| --- | --- | --- |
| `AWS_ACCESS_KEY_ID` | Yes | IAM access key |
| `AWS_SECRET_ACCESS_KEY` | Yes | IAM secret key |
| `AWS_SESSION_TOKEN` | No | Temporary session token |
| `AWS_REGION` | Recommended | Defaults to `us-west-2` |

```bash
export AWS_ACCESS_KEY_ID="your-access-key-id"
export AWS_SECRET_ACCESS_KEY="your-secret-access-key"
export AWS_REGION="us-west-2"
# export AWS_SESSION_TOKEN="optional-session-token"
```

If a host cannot store names that start with `AWS_`, the server also accepts `BEDROCK_ACCESS_KEY_ID`, `BEDROCK_SECRET_ACCESS_KEY`, `BEDROCK_SESSION_TOKEN`, and `BEDROCK_REGION`. When both `BEDROCK_ACCESS_KEY_ID` and `BEDROCK_SECRET_ACCESS_KEY` are set, those values win and the app ignores host `AWS_*` variables, including `AWS_REGION` and `AWS_SESSION_TOKEN`. `BEDROCK_REGION` defaults to `us-west-2`. Session tokens are never mixed across the two credential sets.

`GET /api/health` returns only:

```json
{ "ok": true, "credentialsConfigured": false, "region": "us-west-2" }
```

## Local development

Requirements: Node.js 20 or newer.

```bash
npm install
npm test
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

```bash
npm run build
npm start
```

Without credentials the home page and health check still work. Generate returns HTTP 503 with a setup message until the access key and secret are set.

## Docker

```bash
docker build -t image-generator-app .
docker run --rm -p 3000:3000 \
  -e AWS_ACCESS_KEY_ID \
  -e AWS_SECRET_ACCESS_KEY \
  -e AWS_SESSION_TOKEN \
  -e AWS_REGION=us-west-2 \
  image-generator-app
```

## Hugging Face Spaces

1. Create a Space with the **Docker** SDK.
2. Push this repository, including the `Dockerfile`.
3. In the Space settings, add secrets `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, and optionally `AWS_SESSION_TOKEN`. Set `AWS_REGION=us-west-2`.
4. Hugging Face sets `PORT` (usually `7860`). `next start` reads `PORT` automatically. If you need to bind it yourself:

```bash
npx next start --hostname 0.0.0.0 --port 7860
```

Do not put AWS keys in the Space README or in client-side code.

## Project layout

- `app/` — Next.js UI and API routes (`/api/health`, `/api/generate`)
- `lib/payload.ts` — Bedrock `InvokeModel` body builder
- `lib/response.ts` — Bedrock response parser
- `lib/bedrock.ts` — server-side Bedrock client
- `tests/` — unit tests for payload, response, and credential reporting
