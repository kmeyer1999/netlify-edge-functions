import type { Config, Context } from "@netlify/edge-functions";

const apiMapping: Record<string, string> = {
  "/gmi": "https://api.gmi-serving.com",
  "/nvidia": "https://integrate.api.nvidia.com",
};

const uaList = [
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36",
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:124.0) Gecko/20100101 Firefox/124.0",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15; rv:125.0) Gecko/20100101 Firefox/125.0",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15",
  "Mozilla/5.0 (iPad; CPU OS 17_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36 Edg/123.0.2420.81",
  "Mozilla/5.0 (Linux; Android 10; SM-G975F Build/QP1A.190711.020) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Linux; Android 13; Pixel 7 Build/TD1A.220624.011) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Mobile Safari/537.36",
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
  "Mozilla/5.0 (iPad; CPU OS 16_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.4 Mobile/15E148 Safari/604.1",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 OPR/106.0.0.0",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36 Edg/123.0.2420.81 Brave/1.58.61",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36 Vivaldi/6.5.3213.10",
];

function getRandomUserAgent(): string {
  return uaList[Math.floor(Math.random() * uaList.length)];
}

function extractPrefixAndRest(
  path: string,
  prefixes: string[]
): [string, string] {
  for (const prefix of prefixes) {
    if (path.startsWith(prefix)) {
      const rest = path.slice(prefix.length);
      if (!rest || rest.startsWith("/")) {
        return [prefix, rest || ""];
      }
    }
  }
  return ["", ""];
}

export default async (request: Request, context: Context) => {
  const url = new URL(request.url);
  const pathname = url.pathname;
  const search = url.search;

  // ✅ 根路径显示状态页
  if (pathname === "/" || pathname === "/index.html") {
    return new Response("Netlify Edge Proxy 🚀", {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  }

  // ✅ robots.txt
  if (pathname === "/robots.txt") {
    return new Response("User-agent: *\nDisallow: /", {
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  // ✅ 匹配 API 路由
  const [prefix, rest] = extractPrefixAndRest(
    pathname,
    Object.keys(apiMapping)
  );
  if (!prefix) {
    // 未匹配到任何代理前缀，交由 Netlify 继续处理（静态资源等）
    return context.next();
  }

  // ✅ 构造目标 URL
  const targetUrl = `${apiMapping[prefix]}${rest}${search}`;

  try {
    const headers = new Headers(request.headers);
    headers.set("User-Agent", getRandomUserAgent());
    headers.delete("Host");

    console.log(`👉 Proxying: ${targetUrl}`);

    const response = await fetch(targetUrl, {
      method: request.method,
      headers: headers,
      body:
        request.method !== "GET" && request.method !== "HEAD"
          ? request.body
          : undefined,
    });

    const responseHeaders = new Headers(response.headers);
    responseHeaders.set("X-Proxy-Server", "Netlify Edge Proxy");
    responseHeaders.set("Access-Control-Allow-Origin", "*");
    responseHeaders.set(
      "Access-Control-Allow-Methods",
      "GET, POST, PUT, DELETE, OPTIONS, HEAD, PATCH"
    );
    responseHeaders.set(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization"
    );

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: responseHeaders });
    }

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: responseHeaders,
    });
  } catch (error) {
    console.error(
      `🆘 Proxy Error: ${targetUrl} - Reason: ${(error as Error).message}`
    );
    return new Response("502 Bad Gateway", {
      status: 502,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
};

export const config: Config = {
  path: "/*",
};