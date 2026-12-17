import { MarketingStoreBadges } from "@/components/marketing/marketing-store-badges";
import { APP_LANDING_APP_STORE_URL, APP_LANDING_GOOGLE_PLAY_URL } from "@/lib/marketing/app-landing";
import { marketingContentBadgePageId } from "@/lib/marketing/content-pages";
import { withStoreCampaign } from "@/lib/marketing/site-nav";
import styles from "./marketing-editorial.module.css";

export { marketingContentBadgePageId };

export function MarketingContentTopBadges({
  pageId,
  campaignSearch
}: {
  pageId: string;
  campaignSearch: string;
}) {
  return (
    <MarketingStoreBadges
      className={styles.topBadges}
      linkClassName={styles.topBadgeLink}
      appStoreHref={withStoreCampaign(APP_LANDING_APP_STORE_URL, campaignSearch)}
      playHref={withStoreCampaign(APP_LANDING_GOOGLE_PLAY_URL, campaignSearch)}
      pageId={pageId}
      placement="top"
    />
  );
}
