import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
  async rewrites() {
    return {
      fallback: [
        {
          source: "/:path*.webp",
          destination: "/brand.svg",
        },
      ],
    };
  },
};

export default nextConfig;
