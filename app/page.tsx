import { HomeLanding } from "@/components/home-landing";
import { homeSettingsSchema, type HomeSettings } from "@/lib/home-settings";
import { deploymentDemoEnabled } from "@/lib/runtime-mode";

async function getHomeSettings(): Promise<HomeSettings | undefined> {
  if (deploymentDemoEnabled(process.env)) return;

  const apiOrigin = process.env.API_INTERNAL_URL || "http://127.0.0.1:4000";
  try {
    const response = await fetch(`${apiOrigin}/api/home/settings`, {
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    if (response.ok) return homeSettingsSchema.parse((await response.json()).settings);
  } catch {
    // Keep the storefront usable if the settings service is unavailable.
  }
}

export default async function Home() {
  return <HomeLanding initialSettings={await getHomeSettings()} />;
}
