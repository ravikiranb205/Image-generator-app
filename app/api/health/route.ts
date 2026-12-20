import { NextResponse } from "next/server";
import { publicHealthStatus } from "@/lib/credentials";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(publicHealthStatus());
}
