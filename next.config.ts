import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    root: process.cwd(),
  },
  images: {
    unoptimized: true,
  },
  outputFileTracingIncludes: {
    "/**": ["./public/images/**/*"],
  },
  outputFileTracingExcludes: {
    "/**": [
      "./infra/bin/**",
      "./infra/data/**",
      "./assets-gen/**",
      "./.data/**",
    ],
  },
  serverExternalPackages: ["qrcode"],
};

export default nextConfig;
