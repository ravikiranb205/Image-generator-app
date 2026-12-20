import { MaskedEditor } from "@/components/MaskedEditor";

export const dynamic = "force-dynamic";

export default function HomePage() {
  return <MaskedEditor
    configured={Boolean(process.env.FAL_KEY?.trim() && (process.env.IMAGE_STUDIO_ACCESS_TOKEN?.trim().length ?? 0) >= 24)}
    bedrockEnabled={process.env.ENABLE_BEDROCK_EDITS === "true"}
  />;
}
