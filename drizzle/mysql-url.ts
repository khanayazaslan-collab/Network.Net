export function withTiDBCloudTls(url: string): string {
  const parsedUrl = new URL(url);
  const hostname = parsedUrl.hostname.toLowerCase();

  if (hostname.endsWith(".tidbcloud.com") || hostname === "tidbcloud.com") {
    parsedUrl.searchParams.set("ssl", JSON.stringify({ rejectUnauthorized: true }));
  }

  return parsedUrl.toString();
}
