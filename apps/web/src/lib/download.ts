export async function downloadQueuedPdf(path: string, body: unknown, filename: string) {
  const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";
  const started = await fetch(`${api}${path}`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const startedJson = (await started.json()) as { data?: { jobId?: string }; error?: { message?: string } };
  if (!started.ok || !startedJson.data?.jobId)
    throw new Error(startedJson.error?.message ?? "Could not start the PDF export");
  for (let attempt = 0; attempt < 80; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 750));
    const statusResponse = await fetch(`${api}/jobs/${startedJson.data.jobId}`, { credentials: "include" });
    const status = (await statusResponse.json()) as {
      data?: { state: string; assetId?: string | null; failedReason?: string | null };
    };
    if (status.data?.state === "failed") throw new Error(status.data.failedReason ?? "PDF generation failed");
    if (status.data?.state === "completed" && status.data.assetId) {
      const fileResponse = await fetch(`${api}/files/${status.data.assetId}`, { credentials: "include" });
      if (!fileResponse.ok) throw new Error("The generated PDF could not be downloaded");
      const url = URL.createObjectURL(await fileResponse.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      link.click();
      URL.revokeObjectURL(url);
      return;
    }
  }
  throw new Error("PDF generation is taking longer than expected. Try again shortly.");
}
