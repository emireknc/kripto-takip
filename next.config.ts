import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Only the extension panel may be shown inside another site, and only on CoinGlass.
  headers: async () => [
    {
      source: "/(.*)",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      ],
    },
    { source: "/((?!eklenti/panel).*)", headers: [{ key: "Content-Security-Policy", value: "frame-ancestors 'self'" }] },
    {
      source: "/eklenti/panel",
      headers: [{ key: "Content-Security-Policy", value: "frame-ancestors https://www.coinglass.com" }],
    },
  ],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
