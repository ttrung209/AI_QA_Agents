import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ["playwright", "playwright-core", "pdfkit"],
  outputFileTracingIncludes: {
    "/api/commercial/[[...path]]": ["./commercial/migrations/*.sql"],
    "/api/commercial/health": ["./commercial/migrations/*.sql"],
  },
};

export default nextConfig;
