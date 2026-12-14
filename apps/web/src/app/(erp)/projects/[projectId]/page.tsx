import { ProjectDetailWorkspace } from "@/components/workspace-ui";
export default async function ProjectPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  return <ProjectDetailWorkspace projectId={projectId} />;
}
