/** @type {import('next').NextConfig} */
const nextConfig = {
  eslint: {
    ignoreDuringBuilds: true,
  },

  typescript: {
    ignoreBuildErrors: true,
  },

  // เปลี่ยนจาก standalone เป็น default
  // output: "standalone", // ลบบรรทัดนี้ออก

  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "profile.line-scdn.net",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "sprofile.line-scdn.net",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
        port: "",
        pathname: "/**",
      },
    ],
  },

  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "X-Frame-Options",
            value: "SAMEORIGIN",
          },
          {
            key: "Access-Control-Allow-Origin",
            value: "*",
          },
        ],
      },
      {
        source: "/liff/:path*",
        headers: [
          {
            key: "X-Frame-Options",
            value: "ALLOWALL",
          },
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "Access-Control-Allow-Origin",
            value: "*",
          },
        ],
      },
    ];
  },

  // webpack config (used in production build, Turbopack ignores this)
  webpack: (config, { isServer }) => {
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        net: false,
        tls: false,
      };
    }
    // @kwamkid/ui probes React.ViewTransition (React 19) and does without it on React 18 — webpack would
    // otherwise fail the build on the missing export. Remove after the React 19 upgrade.
    config.module.rules.push({
      test: /@kwamkid[\\/]ui[\\/]dist[\\/].*\.js$/,
      parser: { importExportsPresence: false, exportsPresence: false },
    });
    return config;
  },

  reactStrictMode: true,
  swcMinify: true,

  experimental: {
    scrollRestoration: true,
    turbo: {
      resolveAlias: {
        fs: { browser: '' },
        net: { browser: '' },
        tls: { browser: '' },
      },
    },
  },

  // Suppress auto-scroll warnings in development
  onDemandEntries: {
    maxInactiveAge: 25 * 1000,
    pagesBufferLength: 2,
  },
};

module.exports = nextConfig;
