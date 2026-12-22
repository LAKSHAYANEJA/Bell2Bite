import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export function GET() {
  const coreApiUrl = (
    process.env.CORE_API_URL ||
    process.env.NEXT_PUBLIC_CORE_API_URL ||
    "https://bell2bite-core-api-zd2i5ijpdq-uc.a.run.app"
  ).replace(/\/+$/, "");

  const posthogKey = (
    process.env.POSTHOG_KEY ||
    process.env.NEXT_PUBLIC_POSTHOG_KEY ||
    ""
  ).trim();

  const posthogHost = (
    process.env.POSTHOG_HOST ||
    process.env.NEXT_PUBLIC_POSTHOG_HOST ||
    "https://us.i.posthog.com"
  )
    .trim()
    .replace(/\/+$/, "");

  return NextResponse.json({
    coreApiUrl,
    allowDemoAuth: process.env.NEXT_PUBLIC_ALLOW_DEMO_AUTH !== "false",
    posthogKey,
    posthogHost,
  });
}
