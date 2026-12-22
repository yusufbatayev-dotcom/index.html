// Same-origin JSON fetches may appear as cross-site behind an embedded preview or
// reverse proxy. Require a non-form media type instead of trusting Fetch Metadata or
// relying on the proxy to preserve an application-specific header. The handlers do
// not enable CORS: a browser must preflight application/json on any other origin.
export function isJsonRequest(request: Request) {
  return request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() === "application/json";
}
