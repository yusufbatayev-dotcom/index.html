import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      {
        source: "/:path*.webp",
        destination: "/brand.svg",
      },
    ];
  },
};

export default nextConfig;
