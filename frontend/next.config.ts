import type { NextConfig } from "next";

const BACKEND_URL = process.env.BACKEND_URL ?? "http://backend:8000";

const nextConfig: NextConfig = {
  output: "standalone",
  devIndicators: false,
  distDir: process.env.NEXT_DIST_DIR || ".next",
  experimental: { proxyTimeout: 150_000 },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${BACKEND_URL}/api/:path*` }];
  },
};

export default nextConfig;
