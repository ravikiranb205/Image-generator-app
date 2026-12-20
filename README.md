# Image Studio

**Masked Edit** is the default. It uses [FLUX.1 [pro] Fill on fal](https://fal.ai/models/fal-ai/flux-pro/v1/fill/api). Paint the garment, leaving the face, exposed skin, hands, and background unpainted. Describe the fabric, fit, and color. Try to follow the existing silhouette for the best pose preservation. A face or body part inside the painted area can change.

Only a crop with nearby context and a mask go to fal. The server fits that crop into one 960 × 960 request, then blends the model result inside the mask and literally retains decoded, orientation-corrected sRGB(A) source pixels everywhere else. The output is a full-size PNG; EXIF metadata is not retained. fal lists **$0.05 per billed megapixel, rounded up**, so this targets **$0.05 per successful edit** at current list pricing (one output, no application retries or automatic Bedrock fallback). Crop and mask are sent as inline data, with fal's no-store preference and synchronous output mode; these are not a guarantee of zero provider retention. Use only images you are permitted to send.

## Hosted server secrets

- `FAL_KEY`: your fal API key. Never enter it in the app, commit it, or prefix it with `NEXT_PUBLIC_`.
- `IMAGE_STUDIO_ACCESS_TOKEN`: a separate random secret, at least 24 characters and at most 256 (e.g. generate 32 random bytes with `openssl rand -hex 32`). Enter this **studio access code**, not the API key, in the app. It's kept in memory in the browser and submitted only to your own app over HTTPS. Share it only with authorized users.
- `ENABLE_BEDROCK_EDITS=true`: optional; leave unset on public deployments. Enables the old Bedrock tab **and its original API**. Use it only on a private/host-authenticated deployment after Bedrock is available. The `BEDROCK_*` configuration below is then unchanged.

Without the fal key and a valid studio code the new API cannot generate. Keep the app private if possible. The single-request/cooldown guard is per warm instance, not a global dollar cap. Review fal usage, secure the key and access code, and configure spending controls in your provider account where available. A timed-out request can still be billed; check usage before retrying. Do not paste provider keys in GitHub, chat, or the app.

## Quick validation

Run `npm ci`, `npm test`, `npm run typecheck`, then `npm run build`. Unit tests use synthetic images and mocked provider calls. A quality pilot, when approved, should test one recolor, one sleeve/texture change, and one jacket on a consented subject (about $0.15 for one result each). Compare the same mask boundary, shadows, fabric, and fit; verify that unpainted pixels do not change. Leave Bedrock disabled until its access is restored.

<details>
<summary>Optional legacy editor: Amazon Bedrock</summary>

## Amazon Bedrock

A small web app that transforms an uploaded image from a text prompt using active Stability AI Image Services models on Amazon Bedrock. The app calls Bedrock from **us-west-2** with US cross-region inference profile IDs.

- **Stable Image Search and Replace** — `us.stability.stable-image-search-replace-v1:0` (default in the legacy editor)
- **Stable Image Control Structure** — `us.stability.stable-image-control-structure-v1:0`
- **Stable Image Style Guide** — `us.stability.stable-image-style-guide-v1:0`

The earlier Legacy models `stability.sd3-5-large-v1:0` and `stability.stable-image-ultra-v1:1` are no longer used. Bedrock can block accounts that have not invoked those Legacy models in the last 30 days.

Bedrock is called only from the server with `@aws-sdk/client-bedrock-runtime`. AWS keys are never sent to the browser.

## Features

- Drag-and-drop or file picker for PNG, JPEG, and WebP, with a live preview
- Prompt-driven generation from a source image
- Before/after comparison slider and one-click download
- Collapsible advanced options:
  - Model selector
  - **What to replace** (`search_prompt`) for Search and Replace
  - **Control Strength** (0.0–1.0, default 0.7) for Control Structure
  - **Style Fidelity** (0.0–1.0, default 0.5) and **Aspect Ratio** for Style Guide
  - Optional negative prompt, seed, and output format (PNG/JPEG/WebP)
- `/api/health` reports whether credentials are configured (boolean only) and the active region
- The UI still loads when credentials are missing, with a setup banner and a clear Generate error
- Generation errors include the active region and model ID

## Amazon Bedrock request schemas

All three models are invoked with `InvokeModel` on `bedrock-runtime` in `us-west-2`, using the US geographic inference profile ID as `modelId`. Do not send `mode`, `strength`, or other unsupported keys.

### Stable Image Search and Replace (`us.stability.stable-image-search-replace-v1:0`)

Finds the named element in the source image and replaces only that region, leaving the rest of the photo in place.

```json
{
  "image": "<base64 jpeg/png/webp>",
  "search_prompt": "clothing, outfit",
  "prompt": "a navy wool coat with silver buttons",
  "negative_prompt": "blurry, watermark",
  "seed": 42,
  "output_format": "png"
}
```

| Field | Notes |
| --- | --- |
| `image` | Required. Base64 JPEG, PNG, or WebP. Minimum 64 px per side. Maximum 9,437,184 total pixels. Aspect ratio must be between 1:2.5 and 2.5:1. |
| `search_prompt` | Required. Short description of what to replace, up to 10,000 characters. |
| `prompt` | Required. What to replace it with, up to 10,000 characters. |
| `negative_prompt` | Optional. Up to 10,000 characters. |
| `seed` | Optional. `0`–`4294967294`. `0` or omitted means random. |
| `output_format` | `png` (default), `jpeg`, or `webp`. |
| `style_preset` | Optional. Not exposed in the UI. |

Do not send `control_strength`, `fidelity`, `aspect_ratio`, `mode`, or `strength` for this model.

### Stable Image Control Structure (`us.stability.stable-image-control-structure-v1:0`)

Keeps the structure and layout of the uploaded image while generating a new image from the prompt.

```json
{
  "prompt": "Turn this photo into a watercolor illustration",
  "image": "<base64 jpeg/png/webp>",
  "control_strength": 0.7,
  "negative_prompt": "blurry, watermark",
  "seed": 42,
  "output_format": "png"
}
```

| Field | Notes |
| --- | --- |
| `prompt` | Required. Up to 10,000 characters. |
| `image` | Required. Base64 JPEG, PNG, or WebP. Minimum 64 px per side. Maximum 9,437,184 total pixels. Aspect ratio must be between 1:2.5 and 2.5:1. |
| `control_strength` | Optional. `0.0`–`1.0`. Default `0.7`. Higher values keep more of the source structure. |
| `negative_prompt` | Optional. Up to 10,000 characters. |
| `seed` | Optional. `0`–`4294967294`. `0` or omitted means random. |
| `output_format` | `png` (default), `jpeg`, or `webp`. |
| `style_preset` | Optional. Not exposed in the UI. |

### Stable Image Style Guide (`us.stability.stable-image-style-guide-v1:0`)

Extracts the visual style of the uploaded image and applies it to a new image from the prompt.

```json
{
  "prompt": "Wide shot of a modern metropolis",
  "image": "<base64 jpeg/png/webp>",
  "fidelity": 0.5,
  "aspect_ratio": "1:1",
  "negative_prompt": "blurry, watermark",
  "seed": 42,
  "output_format": "png"
}
```

| Field | Notes |
| --- | --- |
| `prompt` | Required. Up to 10,000 characters. |
| `image` | Required. Same format, size, and aspect-ratio limits as Control Structure. |
| `fidelity` | Optional. `0.0`–`1.0`. Default `0.5`. Higher values stay closer to the source style. |
| `aspect_ratio` | Optional. `1:1` (default), `16:9`, `9:16`, `3:2`, `2:3`, `4:5`, `5:4`, `21:9`, or `9:21`. |
| `negative_prompt` | Optional. Up to 10,000 characters. |
| `seed` | Optional. `0`–`4294967294`. `0` or omitted means random. |
| `output_format` | `png` (default), `jpeg`, or `webp`. |
| `style_preset` | Optional. Not exposed in the UI. |

### Response (all models)

```json
{
  "seeds": [2130420379],
  "finish_reasons": [null],
  "images": ["<base64>"]
}
```

A non-null `finish_reasons` value (`Filter reason: prompt`, `Filter reason: output image`, `Filter reason: input image`, or `Inference error`) means the request was filtered or failed.

Before calling Bedrock, the server crops source images whose aspect ratio is outside 1:2.5–2.5:1 and scales images that exceed 9,437,184 pixels or fall below 64 px on a side.

## AWS IAM permissions

Cross-region inference needs `bedrock:InvokeModel` on the US inference profiles **and** on the underlying foundation models in every destination region (`us-east-1`, `us-east-2`, and `us-west-2`). Replace `ACCOUNT_ID` with your AWS account ID.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "BedrockStabilityInferenceProfiles",
      "Effect": "Allow",
      "Action": "bedrock:InvokeModel",
      "Resource": [
        "arn:aws:bedrock:us-west-2:ACCOUNT_ID:inference-profile/us.stability.stable-image-search-replace-v1:0",
        "arn:aws:bedrock:us-west-2:ACCOUNT_ID:inference-profile/us.stability.stable-image-control-structure-v1:0",
        "arn:aws:bedrock:us-west-2:ACCOUNT_ID:inference-profile/us.stability.stable-image-style-guide-v1:0"
      ]
    },
    {
      "Sid": "BedrockStabilityFoundationModels",
      "Effect": "Allow",
      "Action": "bedrock:InvokeModel",
      "Resource": [
        "arn:aws:bedrock:us-east-1::foundation-model/stability.stable-image-search-replace-v1:0",
        "arn:aws:bedrock:us-east-2::foundation-model/stability.stable-image-search-replace-v1:0",
        "arn:aws:bedrock:us-west-2::foundation-model/stability.stable-image-search-replace-v1:0",
        "arn:aws:bedrock:us-east-1::foundation-model/stability.stable-image-control-structure-v1:0",
        "arn:aws:bedrock:us-east-2::foundation-model/stability.stable-image-control-structure-v1:0",
        "arn:aws:bedrock:us-west-2::foundation-model/stability.stable-image-control-structure-v1:0",
        "arn:aws:bedrock:us-east-1::foundation-model/stability.stable-image-style-guide-v1:0",
        "arn:aws:bedrock:us-east-2::foundation-model/stability.stable-image-style-guide-v1:0",
        "arn:aws:bedrock:us-west-2::foundation-model/stability.stable-image-style-guide-v1:0"
      ]
    }
  ]
}
```

## Enable the Stability models

1. Open the Amazon Bedrock console in **us-west-2 (Oregon)**.
2. Open **Model access** (or **Model catalog**) and request access to:
   - Stability AI Stable Image Search and Replace
   - Stability AI Stable Image Control Structure
   - Stability AI Stable Image Style Guide
3. Wait until access is granted. Invoking a model that is not enabled returns an access error.

These Image Services models are invoked through US cross-region inference. A request from `us-west-2` may be processed in `us-east-1`, `us-east-2`, or `us-west-2`.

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
npm run typecheck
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
- `tests/` — unit tests for payload, image fitting, response, and credential reporting

</details>
