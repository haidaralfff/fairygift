import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "res.cloudinary.com" },
    ],
  },
  transpilePackages: ["@mui/material", "@mui/icons-material", "@mui/system", "@mui/utils", "@mui/base", "@mui/styled-engine", "@emotion/react", "@emotion/styled"],
};

export default nextConfig;
