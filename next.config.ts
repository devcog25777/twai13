import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async redirects() {
    // The app moved under /app. Public /markets is now a marketing page, so only
    // symbol pages (and old tabbed /markets?tab= links) are redirected.
    const moved = ["paper", "portfolio", "strategies", "backtest", "research", "risk", "system", "settings"];
    return [
      { source: "/markets/:symbol", destination: "/app/markets/:symbol", permanent: true },
      { source: "/markets", has: [{ type: "query", key: "tab" }], destination: "/app/markets", permanent: true },
      ...moved.flatMap((p) => [
        { source: `/${p}`, destination: `/app/${p}`, permanent: true },
        { source: `/${p}/:path*`, destination: `/app/${p}/:path*`, permanent: true },
      ]),
    ];
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
