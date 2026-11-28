import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactCompiler: true,
  allowedDevOrigins: ["192.168.1.10"],
  turbopack: { root: import.meta.dirname },
};

export default nextConfig;
