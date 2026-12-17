import Link from "next/link";
import { CalendarDays, Handshake, TrendingUp, UserRound, type LucideIcon } from "lucide-react";
import { PreviewRoleDemos } from "@/components/marketing/preview-role-demos";
import { contentCtaName, type MarketingContentLinks } from "@/lib/marketing/content-links";
import {
  SITTER_CHAPTERS,
  type ContentCrumb,
  type MarketingContentPage,
  type SitterChapter
} from "@/lib/marketing/content-pages";
import styles from "./marketing-editorial.module.css";

const CHAPTER_ICONS: Record<SitterChapter["icon"], LucideIcon> = {
  profile: UserRound,
  calendar: CalendarDays,
  handshake: Handshake,
  trending: TrendingUp
};

export function MarketingBreadcrumbs({ items }: { items: readonly ContentCrumb[] }) {
  return (
    <nav className={styles.crumbs} aria-label="מיקום בעמוד">
      <ol>
        {items.map((item, index) => {
          const current = index === items.length - 1;
          return (
            <li key={item.path}>
              {index > 0 ? <span aria-hidden="true">/</span> : null}
              {current ? (
                <span aria-current="page">{item.name}</span>
              ) : (
                <Link href={item.path}>{item.name}</Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function MarketingSitterChapters({ currentSlug }: { currentSlug?: string }) {
  const chapters = SITTER_CHAPTERS.filter((chapter) => chapter.slug !== currentSlug);
  return (
    <ul className={styles.cards}>
      {chapters.map((chapter) => {
        const Icon = CHAPTER_ICONS[chapter.icon];
        return (
          <li key={chapter.slug}>
            <Link className={styles.card} href={chapter.path}>
              <span className={styles.cardIcon} aria-hidden="true">
                <Icon size={22} />
              </span>
              <span>
                <strong>{chapter.title}</strong>
                <span>{chapter.summary}</span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function MarketingSitterGuideNav({ currentSlug }: { currentSlug: string }) {
  return (
    <nav className={styles.guideNav} aria-label="פרקים נוספים לבייביסיטריות">
      <p>
        <Link className={styles.guideBack} href="/marketing/sitters">
          חזרה לעמוד הבייביסיטריות
        </Link>
      </p>
      <MarketingSitterChapters currentSlug={currentSlug} />
    </nav>
  );
}

function staysVisible(block: MarketingContentPage["sections"][number]["blocks"][number]) {
  return block.kind === "cards" || block.kind === "demo" || (block.kind === "cta" && block.action === "demo");
}

export function MarketingEditorialBody({
  page,
  links
}: {
  page: MarketingContentPage;
  links: MarketingContentLinks;
}) {
  let ctaCount = 0;
  const renderBlock = (block: MarketingContentPage["sections"][number]["blocks"][number], index: number) => {
    if (block.kind === "p") return <p key={index}>{block.text}</p>;
    if (block.kind === "bold") {
      return (
        <p key={index} className={block.closing ? styles.closing : undefined}>
          <strong>{block.text}</strong>
        </p>
      );
    }
    if (block.kind === "cta") {
      const placement = ctaCount === 0 ? "opening" : "inline";
      ctaCount += 1;
      return (
        <p key={index} className={styles.ctaRow}>
          <a
            className={styles.primary}
            href={links[block.action]}
            data-cta={contentCtaName(block.action)}
            data-cta-placement={placement}
            data-cta-page={page.slug}
            data-press=""
          >
            {block.label}
          </a>
        </p>
      );
    }
    if (block.kind === "cards") return <MarketingSitterChapters key={index} />;
    return (
      <div key={index} id="anynanny-demo">
        <PreviewRoleDemos />
      </div>
    );
  };

  return (
    <div className={styles.body}>
      {page.sections.map((section, sectionIndex) => {
        const cards = section.blocks.some((block) => block.kind === "cards");
        const nodes = section.blocks.map((block, index) => ({
          visible: cards || staysVisible(block),
          node: renderBlock(block, index)
        }));
        const hidden = nodes.filter((item) => !item.visible);
        const shown = nodes.filter((item) => item.visible);
        const key = section.heading ?? `section-${sectionIndex}`;
        if (!section.heading || hidden.length === 0) {
          return (
            <section key={key} className={section.prominent ? `${styles.section} ${styles.prominent}` : styles.section}>
              {section.heading ? <h2>{section.heading}</h2> : null}
              {nodes.map((item) => item.node)}
            </section>
          );
        }
        return (
          <div key={key} className={styles.accordionGroup}>
            <details className={section.prominent ? `${styles.accordion} ${styles.prominent}` : styles.accordion}>
              <summary className={styles.accordionSummary}>
                <h2>{section.heading}</h2>
                <span className={styles.chevron} aria-hidden="true">
                  <svg viewBox="0 0 20 20">
                    <path d="M5 7.5 10 12.5 15 7.5" />
                  </svg>
                </span>
              </summary>
              <div className={styles.accordionPanel}>{hidden.map((item) => item.node)}</div>
            </details>
            {shown.map((item) => item.node)}
          </div>
        );
      })}
    </div>
  );
}
