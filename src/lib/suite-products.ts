import type { SuiteProduct } from "panel-frame-ui";

export const SUITE_PRODUCTS: readonly SuiteProduct[] = [
  { id: "perminister", name: "Perminister", href: "https://www.perminister.com/" },
  { id: "nanogres", name: "Nanogres", href: "https://nanogres.vercel.app/" },
  { id: "proengram", name: "ProEngram", href: "https://proengram.vercel.app/" },
  { id: "postparticle", name: "PostParticle", href: "https://postparticle.vercel.app/" },
  { id: "jobatarium", name: "Jobatarium", href: "https://jobatarium.vercel.app/" },
  { id: "visitoring", name: "Visitoring", href: "https://visitoring.vercel.app/" },
];

export const SUITE_PRODUCT_LINKS_DISABLED = process.env.NODE_ENV !== "production";
