/** @type {import('next').NextConfig} */
const nextConfig = {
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
        ],
      },
      {
        // the ticket route answers VEX Builder only and sets this header itself: twice = browsers refuse it
        source: "/((?!api/student/ticket$).*)",
        headers: [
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

  // old accounting pages → billing papers (1 Jan 2027) · 3D builder → VEX Builder, a system of its own (2 Jan 2027, address also in lib/vex/builder-link.ts)
  async redirects() {
    return [
      ["receipts", "receipt"],
      ["invoices", "tax-invoice"],
      ["credit-notes", "credit-note"],
      ["refund-notes", "refund-note"],
    ].map(([page, kind]) => ({ source: `/accounting/${page}`, destination: `/billing/documents/${kind}`, permanent: false }))
      .concat({ source: "/billing/documents", destination: "/billing/documents/tax-invoice", permanent: false })
      .concat(
        { source: "/3d", destination: "https://vexbuilder.codelabthailand.com", permanent: false },
        { source: "/vexteam/builder", destination: "https://vexbuilder.codelabthailand.com/?staff=1", permanent: false },
      );
  },

  reactStrictMode: true,

  experimental: {
    scrollRestoration: true,
  },

  turbopack: {
    resolveAlias: {
      fs: { browser: './lib/empty-module.js' },
      net: { browser: './lib/empty-module.js' },
      tls: { browser: './lib/empty-module.js' },
    },
  },

  // Suppress auto-scroll warnings in development
  onDemandEntries: {
    maxInactiveAge: 25 * 1000,
    pagesBufferLength: 2,
  },
};

module.exports = nextConfig;
