import type { ContentAudience } from "@/lib/marketing/content-pages";
import { contentCtaName, type MarketingContentLinks } from "@/lib/marketing/content-links";
import styles from "./marketing-editorial.module.css";

const LABELS: Record<"app" | "parent-search" | "sitter-signup", string> = {
  app: "כניסה לאפליקציה",
  "parent-search": "לחיפוש בייביסיטר",
  "sitter-signup": "להרשמה כבייביסיטרית"
};

const ORDER: Record<ContentAudience, Array<keyof typeof LABELS>> = {
  general: ["app", "parent-search", "sitter-signup"],
  parent: ["parent-search", "sitter-signup", "app"],
  sitter: ["sitter-signup", "parent-search", "app"]
};

export function MarketingConversionSection({
  audience,
  links,
  pageId
}: {
  audience: ContentAudience;
  links: MarketingContentLinks;
  pageId: string;
}) {
  const actions = ORDER[audience];
  return (
    <section className={styles.conversion} aria-label="הצטרפות ל-AnyNanny" data-content-page={pageId}>
      <div className={styles.ctaStack}>
        {actions.map((action, index) => (
          <a
            key={action}
            className={index === 0 ? styles.primary : styles.secondary}
            href={links[action]}
            data-cta={contentCtaName(action)}
            data-cta-placement="closing"
            data-cta-page={pageId}
            data-press=""
          >
            {LABELS[action]}
          </a>
        ))}
      </div>
    </section>
  );
}
