import {
  FREE_PLATFORM_ACCESS,
  FREE_PLATFORM_LABEL,
  FREE_PLATFORM_LEAD,
  FREE_PLATFORM_PRICE
} from "@/lib/marketing/content-pages";
import styles from "./marketing-editorial.module.css";

export function MarketingFreePlatformStatement({ pageId }: { pageId: string }) {
  return (
    <aside className={styles.statement} aria-label={FREE_PLATFORM_LABEL} data-content-page={pageId}>
      <p className={styles.statementLabel}>{FREE_PLATFORM_LABEL}</p>
      <div className={styles.statementBody}>
        <p className={styles.statementLead}>{FREE_PLATFORM_LEAD}</p>
        <p className={styles.statementPrice}>{FREE_PLATFORM_PRICE}</p>
        <p className={styles.statementAccess}>{FREE_PLATFORM_ACCESS}</p>
      </div>
    </aside>
  );
}
