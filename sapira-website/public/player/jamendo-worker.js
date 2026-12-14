export default {
  async fetch(request) {
    const allowedOrigins = new Set([
      "https://sapiraplayer.com",
      "https://www.sapiraplayer.com",
      
      "http://localhost:3000",
      "http://127.0.0.1:5500",
    ]);

    const origin = request.headers.get("Origin") || "";
    const corsOrigin = allowedOrigins.has(origin)
      ? origin
      : "https://sapiraplayer.com";

    const corsHeaders = {
      "Access-Control-Allow-Origin": corsOrigin,
      "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
      "Access-Control-Allow-Headers": "Range, Content-Type",
      "Access-Control-Expose-Headers":
        "Content-Length, Content-Range, Accept-Ranges",
      Vary: "Origin",
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method Not Allowed", {
        status: 405,
        headers: corsHeaders,
      });
    }

    const reqUrl = new URL(request.url);
    const targetRaw = reqUrl.searchParams.get("url");
    if (!targetRaw) {
      return new Response("Missing url parameter", {
        status: 400,
        headers: corsHeaders,
      });
    }

    let targetUrl;
    try {
      targetUrl = new URL(targetRaw);
    } catch {
      return new Response("Invalid url parameter", {
        status: 400,
        headers: corsHeaders,
      });
    }

    // Permitem doar domenii Jamendo
    const isJamendoHost =
      targetUrl.protocol === "https:" &&
      (targetUrl.hostname === "jamendo.com" ||
        targetUrl.hostname.endsWith(".jamendo.com"));

    if (!isJamendoHost) {
      return new Response("Forbidden host", {
        status: 403,
        headers: corsHeaders,
      });
    }

    const upstreamHeaders = new Headers();
    const range = request.headers.get("Range");
    if (range) upstreamHeaders.set("Range", range);
    upstreamHeaders.set("User-Agent", "SapiraPlayer-JamendoProxy/1.0");

    const upstreamRes = await fetch(targetUrl.toString(), {
      method: request.method,
      headers: upstreamHeaders,
      redirect: "follow",
    });

    const resHeaders = new Headers(upstreamRes.headers);
    for (const [k, v] of Object.entries(corsHeaders)) {
      resHeaders.set(k, v);
    }

    return new Response(upstreamRes.body, {
      status: upstreamRes.status,
      statusText: upstreamRes.statusText,
      headers: resHeaders,
    });
  },
};
