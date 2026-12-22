import { Marketplace } from "@/components/marketplace";
import { sessionMember } from "@/lib/session";
import { snapshot } from "@/lib/snapshot";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const viewer = await sessionMember();
  return <Marketplace initial={await snapshot(viewer)} />;
}
