import { HomeWorkspace } from "@/components/workspace-ui";
import { getWebSession } from "@/lib/auth";

export default async function HomePage() {
  const session = await getWebSession();
  return <HomeWorkspace name={session?.user.name.trim()} />;
}
