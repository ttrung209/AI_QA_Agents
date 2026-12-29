import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async redirects() {
    return [{ source: "/assistant", destination: "/", permanent: false }];
  },
  serverExternalPackages: ["playwright", "playwright-core", "pdfkit"],
  outputFileTracingIncludes: {
    "/api/commercial/[[...path]]": ["./commercial/migrations/*.sql"],
    "/api/quality-ci": ["./commercial/migrations/*.sql"],
    "/api/commercial/health": ["./commercial/migrations/*.sql"],
  },
};

export default nextConfig;
