import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Guita — Finanzas personales",
    short_name: "Guita",
    description:
      "Control de caja, fondos virtuales y proyecciones para ingresos irregulares.",
    start_url: "/",
    display: "standalone",
    background_color: "#f7f7f5",
    theme_color: "#141413",
    lang: "es-AR",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
