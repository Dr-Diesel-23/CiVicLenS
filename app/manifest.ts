import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "CivicLens — Community Issue Reporting",
    short_name: "CivicLens",
    description:
      "Report potholes, garbage, streetlight, water, power, and traffic issues, get an AI-written complaint, and track resolution.",
    start_url: "/",
    display: "standalone",
    background_color: "#f8fafc",
    theme_color: "#4f46e5",
    icons: [
      {
        src: "/favicon.ico",
        sizes: "any",
        type: "image/x-icon",
      },
    ],
  };
}
