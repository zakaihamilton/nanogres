import Image from "next/image";
import Link from "next/link";
import { ProductSwitcher } from "panel-frame-ui";
import { ThemeControl } from "@/components/theme/theme-control";
import { SUITE_PRODUCTS, SUITE_PRODUCT_LINKS_DISABLED } from "@/lib/suite-products";
import { ProductShowcase } from "./welcome/product-showcase";
import { CapabilitiesSection, WhyNanogresSection } from "./welcome/welcome-sections";
import styles from "./welcome.module.css";

export default function WelcomePage() {
  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Link aria-label="Nanogres home" className={styles.brand} href="/">
          <Image alt="" height={34} src="/brand-icon.png" width={34} />
          <span>nanogres</span>
        </Link>
        <nav aria-label="Main navigation" className={styles.navPills}>
          <ProductSwitcher
            className="pf-product-switcher-public"
            currentProductId="nanogres"
            disabled={SUITE_PRODUCT_LINKS_DISABLED}
            products={SUITE_PRODUCTS}
          />
          <a className={styles.navButton} href="#overview">
            Overview
          </a>
          <a className={styles.navButton} href="#capabilities">
            Capabilities
          </a>
          <a className={styles.navButton} href="#why-nanogres">
            Why Nanogres
          </a>
        </nav>
        <div className={styles.actions}>
          <ThemeControl />
          <Link className={styles.primaryButton} href="/login">
            Sign in <span aria-hidden="true">→</span>
          </Link>
        </div>
      </header>

      <section aria-labelledby="hero-title" className={styles.hero} id="overview">
        <div className={styles.heroEyebrow}>Self-hosted PostgreSQL management</div>
        <h1
          aria-label="Manage PostgreSQL on your own VPS."
          className={styles.heroTitle}
          id="hero-title"
        >
          Manage PostgreSQL on your{" "}
          <span className={styles.heroTitleAccent}>own VPS.</span>
        </h1>
        <p className={styles.heroIntro}>
          See databases, roles, queries, and backups in one control panel. PostgreSQL stays on your
          VPS while routine operations use organization-scoped access.
        </p>

        <div className={styles.heroActions}>
          <Link className={styles.ctaPrimary} href="/login">
            Sign in <span aria-hidden="true">→</span>
          </Link>
          <a className={styles.ctaSecondary} href="#capabilities">
            Explore capabilities <span aria-hidden="true">↓</span>
          </a>
        </div>

        <ProductShowcase />
        <p className={styles.previewNote}>
          Illustrative interface with sample data; it is not connected to your PostgreSQL server.
        </p>
      </section>

      <CapabilitiesSection />

      <WhyNanogresSection />

      <footer className={styles.footer}>
        <div className={styles.footerBrand}>
          <Image alt="" height={20} src="/brand-icon.png" width={20} />
        </div>
        <div className={styles.footerLinks}>
          <a className={styles.footerLink} href="#overview">
            Overview
          </a>
          <a className={styles.footerLink} href="#capabilities">
            Capabilities
          </a>
          <a className={styles.footerLink} href="#why-nanogres">
            Why Nanogres
          </a>
          <Link className={styles.footerLink} href="/sql">
            SQL Studio
          </Link>
          <Link className={styles.footerLink} href="/privacy">
            Privacy policy
          </Link>
        </div>
      </footer>
    </main>
  );
}
