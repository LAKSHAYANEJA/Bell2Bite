/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  images: {
    unoptimized: true,
  },
  experimental: {
    externalDir: true,
  },
  async rewrites() {
    return [
      { source: "/partner", destination: "/partner/index.html" },
      { source: "/partner/", destination: "/partner/index.html" },
    ];
  },
};

export default nextConfig;
