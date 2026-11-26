import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PITC Payroll became Payroll (with a tab per employer); old bookmarks still land.
  async redirects() {
    return [{ source: "/dashboard/pitc-payroll", destination: "/dashboard/payroll", permanent: true }];
  },
};

export default nextConfig;
