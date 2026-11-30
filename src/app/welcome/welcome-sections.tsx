import { Icon } from "@/components/dashboard/icons";
import styles from "../welcome.module.css";

const CAPABILITIES = [
  {
    icon: "database" as const,
    title: "Create and inspect databases",
    description:
      "Create databases, review table schemas, and check row counts, constraints, and storage sizes without writing catalog queries.",
    tags: ["Database list", "Schema inspector"],
  },
  {
    icon: "sql" as const,
    title: "Run SQL with query limits",
    description:
      "Use the browser editor to run queries with execution timing, row limits, and read-only transaction protection.",
    tags: ["Execution timing", "CSV and JSON export"],
  },
  {
    icon: "terminal" as const,
    title: "Configure application connections",
    description:
      "Copy connection examples for Node.js, Python, Go, psql, or .env files for the database role you selected.",
    tags: ["Node.js, Python, Go", "Copyable examples"],
  },
  {
    icon: "backup" as const,
    title: "Schedule and restore backups",
    description:
      "Review scheduled snapshots and restore one into a new database for testing or recovery.",
    tags: ["Daily snapshots", "Restore to a new database"],
  },
] as const;

const WHY_NANOGRES_ITEMS = [
  {
    icon: "sparkle" as const,
    title: "Keep PostgreSQL on your VPS",
    description:
      "Use Nanogres Studio to manage databases on the VPS you operate.",
  },
  {
    icon: "shield" as const,
    title: "Use query guardrails",
    description:
      "Set result limits and use read-only transaction protection when running queries.",
  },
  {
    icon: "activity" as const,
    title: "Review active connections",
    description:
      "See active sessions and cancel a stalled query from the control panel.",
  },
  {
    icon: "access" as const,
    title: "Assign database roles",
    description:
      "Assign read-only, manager, or admin roles with permissions scoped to the database work a member needs.",
  },
  {
    icon: "server" as const,
    title: "Review storage and backup status",
    description:
      "Check VPS disk usage, table growth, and backup retention from the dashboard.",
  },
  {
    icon: "clock" as const,
    title: "Check database activity at a glance",
    description:
      "Review database, storage, connection, and backup status in one overview.",
  },
] as const;

export function CapabilitiesSection() {
  return (
    <section
      aria-labelledby="capabilities-title"
      className={styles.capabilitiesSection}
      id="capabilities"
    >
      <div className={styles.sectionHeader}>
        <div className={styles.sectionEyebrow}>Product Capabilities</div>
        <h2 className={styles.sectionTitle} id="capabilities-title">
          Database operations from one VPS control panel
        </h2>
        <p className={styles.sectionSubtitle}>
          Inspect schemas, run queries, prepare connections, and restore snapshots in Nanogres Studio.
        </p>
      </div>

      <div className={styles.cardGrid}>
        {CAPABILITIES.map((cap) => (
          <article className={styles.capabilityCard} key={cap.title}>
            <div className={styles.cardIconWrap}>
              <Icon name={cap.icon} size={22} />
            </div>
            <h3 className={styles.cardTitle}>{cap.title}</h3>
            <p className={styles.cardDesc}>{cap.description}</p>
            <div className={styles.cardFooter}>
              {cap.tags.map((tag) => (
                <span className={styles.cardTag} key={tag}>
                  {tag}
                </span>
              ))}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

export function WhyNanogresSection() {
  return (
    <section aria-labelledby="why-title" className={styles.whySection} id="why-nanogres">
      <div className={styles.sectionHeader}>
        <div className={styles.sectionEyebrow}>Control and visibility</div>
        <h2 className={styles.sectionTitle} id="why-title">
          Keep database access and status in view
        </h2>
        <p className={styles.sectionSubtitle}>
          Keep PostgreSQL on your VPS while your team reviews roles, query protections, connections, and backups in one place.
        </p>
      </div>

      <div className={styles.whyGrid}>
        {WHY_NANOGRES_ITEMS.map((item) => (
          <div className={styles.whyCard} key={item.title}>
            <div className={styles.whyIcon}>
              <Icon name={item.icon} size={18} />
            </div>
            <h4>{item.title}</h4>
            <p>{item.description}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
