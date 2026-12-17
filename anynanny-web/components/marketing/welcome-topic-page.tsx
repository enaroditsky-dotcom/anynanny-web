import { MarketingContentArticle, MarketingContentHeading } from "@/components/marketing/marketing-content-article";
import type { MarketingContentLinks } from "@/lib/marketing/content-links";
import type { MarketingContentPage } from "@/lib/marketing/content-pages";
import styles from "./welcome-topic-page.module.css";

export function WelcomeTopicPage({
  page,
  links
}: {
  page: MarketingContentPage;
  links: MarketingContentLinks;
}) {
  const sitters = page.slug === "sitters" && page.art;

  return (
    <MarketingContentArticle
      page={page}
      links={links}
      className={`${styles.page} ${page.art ? styles.pageWithArt : ""} ${page.slug === "preview" ? styles.pagePreview : ""}`}
      header={
        <>
          <MarketingContentHeading page={page} />
          {page.art ? (
            <img
              className={sitters ? `${styles.art} ${styles.sittersArt}` : styles.art}
              src={page.art.src}
              alt={page.art.alt}
            />
          ) : null}
        </>
      }
    />
  );
}
