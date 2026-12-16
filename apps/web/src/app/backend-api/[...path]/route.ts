export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type ProxyContext = { params: Promise<{ path: string[] }> };

const blockedHeaders = [
  "connection",
  "content-encoding",
  "content-length",
  "host",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
];

function proxyError(code: string, message: string) {
  return Response.json(
    { error: { code, message } },
    { status: 503, headers: { "Cache-Control": "no-store" } },
  );
}

async function forward(request: Request, context: ProxyContext): Promise<Response> {
  const configuredUrl =
    process.env.API_SERVER_URL ??
    (process.env.NODE_ENV === "development" ? "http://127.0.0.1:4000" : "");
  if (!configuredUrl) {
    return proxyError("API_NOT_CONFIGURED", "The API service is not configured. Set API_SERVER_URL.");
  }

  let apiBase: URL;
  try {
    apiBase = new URL(configuredUrl);
    if (
      !["http:", "https:"].includes(apiBase.protocol) ||
      apiBase.username ||
      apiBase.password ||
      apiBase.search ||
      apiBase.hash
    ) {
      return proxyError("API_CONFIGURATION_ERROR", "API_SERVER_URL must be an HTTP(S) URL without credentials.");
    }
  } catch {
    return proxyError("API_CONFIGURATION_ERROR", "API_SERVER_URL must be an absolute HTTP(S) URL.");
  }

  try {
    const { path } = await context.params;
    const basePath = apiBase.pathname.replace(/\/+$/, "");
    const apiPath = basePath + "/api/" + path.map((part) => encodeURIComponent(part)).join("/");
    const target = new URL(apiPath, apiBase.origin);
    target.search = new URL(request.url).search;

    const headers = new Headers(request.headers);
    for (const name of blockedHeaders) headers.delete(name);

    const body = ["GET", "HEAD"].includes(request.method) ? undefined : request.body;
    const upstream = await fetch(target, {
      method: request.method,
      headers,
      body,
      ...(body ? { duplex: "half" as const } : {}),
      cache: "no-store",
      redirect: "manual",
    } as RequestInit);

    const responseHeaders = new Headers(upstream.headers);
    for (const name of blockedHeaders) responseHeaders.delete(name);
    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: responseHeaders,
    });
  } catch (error) {
    console.error(
      "[backend-api] Could not complete the API request.",
      error instanceof Error ? error.name : "Unknown error",
    );
    return proxyError("API_UNAVAILABLE", "The API service could not be reached. Check API_SERVER_URL.");
  }
}

export const GET = forward;
export const HEAD = forward;
export const POST = forward;
export const PUT = forward;
export const PATCH = forward;
export const DELETE = forward;
export const OPTIONS = forward;
