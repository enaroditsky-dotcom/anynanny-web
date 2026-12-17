import {
  MARKETING_COMMUNITY,
  MARKETING_FOUNDER,
  MARKETING_LIFE,
  MARKETING_RESPECT,
  MARKETING_SITTERS
} from "@/lib/marketing/copy";
import { SITE_URL } from "@/lib/marketing/general-acquisition";
import type { ContentCtaAction } from "@/lib/marketing/content-links";

const CONTENT_TOPIC_SLUGS = new Set(["meet", "life", "trust", "respect", "preview", "sitters"]);
const CONTENT_GUIDE_SLUGS = new Set(["profile", "schedule", "choose", "reputation"]);

/** Page id for the 11 marketing content routes. Other portal pages return null. */
export function marketingContentBadgePageId(pathname: string): string | null {
  const path = pathname.split("?")[0].replace(/\/+$/, "") || "/";
  if (path === "/parents") return "parents";
  const parts = path.split("/").filter(Boolean);
  if (parts[0] !== "marketing") return null;
  if (parts.length === 2 && CONTENT_TOPIC_SLUGS.has(parts[1])) return parts[1];
  if (parts.length === 3 && parts[1] === "sitters" && CONTENT_GUIDE_SLUGS.has(parts[2])) return parts[2];
  return null;
}

export const FREE_PLATFORM_LABEL = "הצהרה:";
export const FREE_PLATFORM_LEAD = "AnyNanny היא חינמית. לכולם. נקודה.";
export const FREE_PLATFORM_PRICE = "אין דמי מנוי. אין דמי הרשמה.";
export const FREE_PLATFORM_ACCESS = "השימוש חופשי לבייביסיטריות ולהורים!";

export const CONVERSION_LEAD = "אין דמי מנוי. אין דמי הרשמה.";
export const CONVERSION_SUPPORT = "השימוש חופשי לבייביסיטריות ולהורים!";

export type ContentAudience = "general" | "parent" | "sitter";

export type ContentBlock =
  | { kind: "p"; text: string }
  | { kind: "bold"; text: string; closing?: boolean }
  | { kind: "cta"; label: string; action: ContentCtaAction }
  | { kind: "cards" }
  | { kind: "demo" };

export type ContentSection = {
  heading?: string;
  prominent?: boolean;
  blocks: readonly ContentBlock[];
};

export type ContentArt = {
  src: string;
  alt: string;
};

export type ContentCrumb = {
  name: string;
  path: string;
};

export type MarketingContentPage = {
  slug: string;
  path: `/${string}`;
  h1: string;
  seoTitle: string;
  description: string;
  audience: ContentAudience;
  art?: ContentArt;
  breadcrumbs: readonly ContentCrumb[];
  sections: readonly ContentSection[];
};

export type SitterChapter = {
  slug: "profile" | "schedule" | "choose" | "reputation";
  path: `/marketing/sitters/${string}`;
  title: string;
  summary: string;
  icon: "profile" | "calendar" | "handshake" | "trending";
};

export const SITTER_CHAPTERS: readonly SitterChapter[] = [
  {
    slug: "profile",
    path: "/marketing/sitters/profile",
    title: "איך להבליט את הפרופיל שלי ב־AnyNanny?",
    summary: "תמונה, סיפור אישי, אימות זהות והשלמת הפרופיל שלך.",
    icon: "profile"
  },
  {
    slug: "schedule",
    path: "/marketing/sitters/schedule",
    title: "איך לנהל את עבודת הבייביסיטר בצורה מסודרת?",
    summary: "סידור עבודה, יומן משמרות, היסטוריית משמרות וארנק.",
    icon: "calendar"
  },
  {
    slug: "choose",
    path: "/marketing/sitters/choose",
    title: "גם פה את מחליטה עם מי לעבוד",
    summary: "היכרות עם המשפחות, חופש בחירה ודירוגים הדדיים.",
    icon: "handshake"
  },
  {
    slug: "reputation",
    path: "/marketing/sitters/reputation",
    title: "איך לבנות לעצמך שם טוב, כדי שגם המשפחה הבאה תבחר דווקא בך?",
    summary: "המלצות, דירוגים, חוות דעת והמשפחות שכבר מכירות אותך.",
    icon: "trending"
  }
];

const homeCrumb: ContentCrumb = { name: "AnyNanny", path: "/" };
const sittersCrumb: ContentCrumb = {
  name: "לבייביסיטריות",
  path: "/marketing/sitters"
};

function pageCrumb(name: string, path: ContentCrumb["path"]): ContentCrumb {
  return { name, path };
}

function guideCrumbs(title: string, path: SitterChapter["path"]): ContentCrumb[] {
  return [homeCrumb, sittersCrumb, pageCrumb(title, path)];
}

export const MARKETING_CONTENT_PAGES: readonly MarketingContentPage[] = [
  {
    slug: "meet",
    path: "/marketing/meet",
    h1: "מה זה AnyNanny?",
    seoTitle: "מה זה AnyNanny? | AnyNanny",
    description:
      "AnyNanny היא פלטפורמה חינמית להורים ולבייביסיטריות: למצוא לפי אזור ומועד, להכיר פרופילים, לתאם משמרות ולדרג, בלי גורם מתווך.",
    audience: "general",
    art: { src: MARKETING_FOUNDER.artSrc, alt: MARKETING_FOUNDER.artAlt },
    breadcrumbs: [homeCrumb, pageCrumb("מה זה AnyNanny?", "/marketing/meet")],
    sections: [
      {
        heading: "כמה זה עולה?",
        blocks: [
          {
            kind: "p",
            text: "זו אחת השאלות הראשונות שהרבה אנשים שואלים בפגישה הראשונה עם האפליקציה."
          },
          {
            kind: "p",
            text: "אז נעשה את זה קצר ופשוט: AnyNanny היא פלטפורמה חינמית, שנועדה ליצור חוויה חדשה בעולם הטיפול בתינוקות ובילדים."
          }
        ]
      },
      {
        heading: "למה יצרנו את AnyNanny?",
        blocks: [
          {
            kind: "p",
            text: "תחום הטיפול בתינוקות ובילדים הוא אחד התחומים שבהם לקשרים אישיים, לאמון ולהמלצות יש משמעות גדולה במיוחד. ולמרות זאת, הדרך שבה אנחנו מחפשים בייביסיטר לא השתנתה הרבה במשך השנים."
          },
          { kind: "p", text: "אנחנו מאמינים שהגיע הזמן לחוויה חדשה." },
          {
            kind: "p",
            text: "חוויה שבה להורים יש יותר אפשרויות בחירה, לבייביסיטריות יש יותר הזדמנויות, ולעבודה טובה יש המשכיות והכרה."
          }
        ]
      },
      {
        heading: "אז מה בעצם מציעה AnyNanny?",
        blocks: [
          {
            kind: "p",
            text: "מקום אחד שבו אפשר למצוא בייביסיטריות לפי האזור והמועד הנדרש, להכיר את הפרופילים שלהן, ליצור קשר, לתאם משמרות ולדרג את החוויה."
          },
          { kind: "p", text: "בלי גורם מתווך שקובע עבורכם עם מי לעבוד ובאילו תנאים." },
          { kind: "cta", label: "בואו להכיר את AnyNanny", action: "app" }
        ]
      },
      {
        heading: "הרעיון שלנו פשוט",
        blocks: [
          {
            kind: "p",
            text: "לתת להורים ולבייביסיטריות כלים טובים יותר ולאפשר להם לקבל את ההחלטות בעצמם."
          },
          { kind: "p", text: "למשפחות — יותר אפשרויות, יותר מידע ויותר גמישות." },
          {
            kind: "p",
            text: "לבייביסיטריות — יותר הזדמנויות, הכרה בעבודה הטובה שלהן ואפשרות לבנות לעצמן שם מקצועי."
          },
          { kind: "bold", text: "פלטפורמה אחת. שני צדדים. הזדמנויות לכולם.", closing: true }
        ]
      }
    ]
  },
  {
    slug: "life",
    path: "/marketing/life",
    h1: "מפה לאוזן? הודעות בקבוצות? תראו מה AnyNanny מציעה!",
    seoTitle: "מפה לאוזן? הודעות בקבוצות? | AnyNanny",
    description:
      "במקום לחפש מחדש בקבוצות, אפשר לחפש בייביסיטר לפי אזור ומועד, לקרוא דירוגים שמתפרסמים אחרי משמרת שהושלמה, ולהמשיך עם בייביסיטרית שמתאימה.",
    audience: "parent",
    art: {
      src: "/marketing/story/student-babysitter.png",
      alt: "סטודנטית יושבת ליד שולחן לימודים שטוף שמש ומחייכת אל הטלפון, עם ספרי לימוד, מחברת, ציור של ילדים וצמח על השולחן"
    },
    breadcrumbs: [homeCrumb, pageCrumb("מפה לאוזן? הודעות בקבוצות?", "/marketing/life")],
    sections: [
      {
        heading: "איך חיפשנו בייביסיטר עד היום?",
        blocks: [
          {
            kind: "p",
            text: "שאלנו חברים, פנינו לשכנים, פרסמנו הודעות בקבוצות Facebook ו־WhatsApp וקיווינו שמישהי מתאימה תהיה פנויה בדיוק כשנצטרך אותה."
          },
          {
            kind: "p",
            text: "אלה דרכים טובות להכיר אנשים, אבל הן לא תמיד מספקות את המידע שאנחנו צריכים, בזמן שאנחנו צריכים אותו."
          },
          { kind: "p", text: "ומה קורה בפעם הבאה?" },
          { kind: "p", text: "לא פעם מתחילים את החיפוש מחדש." }
        ]
      },
      {
        heading: "ומה אם כל זה היה מסודר במקום אחד?",
        blocks: [
          { kind: "p", text: "דמיינו שאתם צריכים בייביסיטר ביום מסוים." },
          {
            kind: "p",
            text: "במקום להתחיל לפרסם הודעות ולהמתין לתגובות, אתם נכנסים ל־AnyNanny ומחפשים לפי האזור והמועד שמתאים לכם."
          },
          {
            kind: "p",
            text: "אתם יכולים להכיר את הבייביסיטריות, להתרשם מהניסיון שלהן, לעיין בדירוגים ובחוות הדעת ולפנות ישירות למי שמעניינת אתכם."
          },
          {
            kind: "p",
            text: "וכשמצאתם בייביסיטרית שאתם מרוצים ממנה, תוכלו להמשיך לעבוד איתה גם בעתיד."
          },
          { kind: "cta", label: "נסו דרך חדשה למצוא בייביסיטר", action: "parent-search" }
        ]
      },
      {
        heading: "לא כל דירוג נולד באותה הדרך",
        blocks: [
          {
            kind: "p",
            text: "בניגוד למערכות דירוג פתוחות, כמו Google, שבהן אפשר לפרסם חוות דעת ללא תיעוד של עסקה שהושלמה, ב־AnyNanny מנגנון הדירוג הוא חלק בלתי נפרד ממחזור המשמרת."
          },
          {
            kind: "p",
            text: "כדי שהדירוג יתפרסם במערכת, יש להשלים את תהליך המשמרת, מתיאום ואישור המשמרת, דרך ביצועה ועד לסיומה, כולל אישור התשלום לבייביסיטרית בהתאם לתהליך באפליקציה."
          },
          { kind: "p", text: "אי אפשר פשוט להיכנס לפרופיל ולחלק כוכבים." },
          {
            kind: "bold",
            text: "מאחורי כל דירוג שמתפרסם ב־AnyNanny עומדת משמרת שהושלמה במערכת, כולל אישור התשלום לבייביסיטרית."
          },
          {
            kind: "p",
            text: "המנגנון הזה נועד להעניק לדירוגים ולחוות הדעת משמעות רבה יותר, לצמצם את האפשרות לדירוגים מלאכותיים ולעזור להורים ולבייביסיטריות לקבל החלטות על בסיס חוויות עבודה מתועדות."
          }
        ]
      },
      {
        heading: "לא צריך לוותר על הקשרים שכבר יצרתם",
        blocks: [
          { kind: "p", text: "יש לכם כבר בייביסיטרית קבועה? מצוין!" },
          {
            kind: "p",
            text: "שתפו איתה את AnyNanny והציעו לה לנהל את המשמרות שלכם באמצעות האפליקציה."
          },
          {
            kind: "p",
            text: "אתם ממשיכים לעבוד יחד כרגיל, אבל עכשיו גם אתם וגם הבייביסיטרית שלכם יכולים לצבור דירוגים, לתעד את המשמרות ולבנות לעצמכם שם טוב."
          },
          {
            kind: "p",
            text: "מבחינתנו, הטכנולוגיה לא צריכה להחליף את הקשרים האישיים. היא צריכה להפוך אותם לנוחים, מסודרים ושימושיים יותר."
          },
          { kind: "bold", text: "פחות זמן בחיפושים. יותר זמן לחיים.", closing: true }
        ]
      }
    ]
  },
  {
    slug: "trust",
    path: "/marketing/trust",
    h1: "למה פרופיל מלא ואימות זהות כל כך חשובים כאן?",
    seoTitle: "פרופיל מלא ואימות זהות | AnyNanny",
    description:
      "פרופיל מלא עוזר להכיר לפני השיחה הראשונה. אימות זהות ב־AnyNanny הוא לבחירת המשתמש, ואינו מבטיח את איכות העבודה או את הבטיחות.",
    audience: "general",
    art: { src: MARKETING_COMMUNITY.artSrc, alt: MARKETING_COMMUNITY.artAlt },
    breadcrumbs: [homeCrumb, pageCrumb("פרופיל מלא ואימות זהות", "/marketing/trust")],
    sections: [
      {
        heading: "נעים להכיר. אבל עם מי בעצם?",
        blocks: [
          {
            kind: "p",
            text: "כשמשפחה מחפשת בייביסיטרית, היא רוצה לדעת קצת יותר משם ומספר טלפון."
          },
          {
            kind: "p",
            text: "וכשבייביסיטרית שוקלת להגיע לבית של משפחה שאינה מכירה, גם היא רוצה לדעת עם מי היא עומדת להיפגש."
          },
          { kind: "p", text: "זה טבעי, לגיטימי וחשוב לשני הצדדים." }
        ]
      },
      {
        heading: "פרופיל מלא הוא התחלה טובה להיכרות",
        blocks: [
          {
            kind: "p",
            text: "כשאתם פונים למישהו ב־AnyNanny, הפרופיל שלכם הוא אחד הדברים הראשונים שהוא יכול להתרשם מהם."
          },
          {
            kind: "p",
            text: "תמונה, מידע אישי רלוונטי, ניסיון, דירוגים וחוות דעת — כל אלה עוזרים לצד השני להכיר אתכם טוב יותר עוד לפני השיחה הראשונה."
          },
          {
            kind: "p",
            text: "ככל שהפרופיל שלכם ברור, מלא ועדכני יותר, כך קל יותר לצד השני לקבל החלטה שמתאימה לו."
          },
          { kind: "p", text: "וזה נכון גם להורים וגם לבייביסיטריות." }
        ]
      },
      {
        heading: "למה אימות זהות חשוב?",
        blocks: [
          {
            kind: "p",
            text: "כשאנחנו מכירים אנשים חדשים באמצעות פלטפורמה דיגיטלית, טבעי שנרצה לדעת שהאדם שמאחורי הפרופיל הוא אכן מי שהוא מציג את עצמו להיות."
          },
          { kind: "p", text: "לכן AnyNanny מאפשרת למשתמשים לבצע תהליך אימות זהות לבחירתם." },
          {
            kind: "p",
            text: "זהו כלי נוסף שנועד לצמצם את חוסר הוודאות ולחזק את האמון הראשוני בין המשתמשים."
          },
          {
            kind: "p",
            text: "אימות זהות אינו מחליף שיחה אישית, המלצות, היכרות או שיקול דעת, ואינו מבטיח את איכות העבודה או את הבטיחות."
          },
          { kind: "p", text: "אבל הוא בהחלט מוסיף עוד נדבך חשוב לתהליך ההיכרות." },
          { kind: "cta", label: "השלימו את הפרופיל שלכם ב־AnyNanny", action: "app" }
        ]
      },
      {
        heading: "אמון מתחיל גם בכם",
        blocks: [
          {
            kind: "p",
            text: "אנחנו מעודדים הן את ההורים והן את הבייביסיטריות להציג את עצמם בצורה אמיתית, להשלים את הפרטים הרלוונטיים ולהתנהל בשקיפות ובכבוד."
          },
          {
            kind: "p",
            text: "כי כשאנחנו מבקשים להכיר את הצד השני, ראוי שגם אנחנו נאפשר לו להכיר אותנו."
          },
          {
            kind: "bold",
            text: "פרופיל מלא הוא לא רק מידע. הוא הדרך שלכם לומר: נעים להכיר!",
            closing: true
          }
        ]
      }
    ]
  },
  {
    slug: "respect",
    path: "/marketing/respect",
    h1: "למה מדרגים בסוף כל משמרת? ואיך זה טוב גם לבייביסיטרית וגם למשפחה?",
    seoTitle: "למה מדרגים בסוף כל משמרת? | AnyNanny",
    description:
      "דירוג שמתפרסם ב־AnyNanny מגיע ממשמרת שהושלמה, כולל אישור התשלום לבייביסיטרית. ההערכה הדדית נשארת בפרופיל של שני הצדדים.",
    audience: "general",
    art: { src: MARKETING_RESPECT.artSrc, alt: MARKETING_RESPECT.artAlt },
    breadcrumbs: [homeCrumb, pageCrumb("למה מדרגים בסוף כל משמרת?", "/marketing/respect")],
    sections: [
      {
        heading: "עבודה טובה ראויה להכרה",
        blocks: [
          { kind: "p", text: "אנחנו רגילים לדרג מסעדות, מלונות, מוצרים ובעלי מקצוע." },
          {
            kind: "p",
            text: "אז למה שבייביסיטרית, שמקדישה את זמנה, משקיעה, מטפלת בילדים ולוקחת על עצמה אחריות גדולה, לא תוכל לקבל הכרה על העבודה שלה?"
          },
          {
            kind: "p",
            text: "ולמה שמשפחה שמתנהלת בכבוד, מעריכה את העבודה ומקיימת את מה שסוכם, לא תוכל ליהנות מאותה ההכרה?"
          }
        ]
      },
      {
        heading: "ב־AnyNanny ההערכה היא הדדית",
        blocks: [
          { kind: "p", text: "לא רק ההורים בוחרים בייביסיטרית. גם הבייביסיטרית בוחרת משפחה." },
          {
            kind: "p",
            text: "בסיום המשמרת המשפחה מעניקה לבייביסיטרית דירוג ויכולה להוסיף חוות דעת, וגם הבייביסיטרית מדרגת את המשפחה במסגרת השלמת התהליך."
          },
          {
            kind: "p",
            text: "כך, ממשמרת למשמרת, שני הצדדים יכולים לבנות לעצמם שם טוב ב־AnyNanny."
          }
        ]
      },
      {
        heading: "מה עומד מאחורי הדירוגים?",
        blocks: [
          { kind: "p", text: "ב־AnyNanny אי אפשר פשוט להיכנס לפרופיל של מישהו ולחלק כוכבים." },
          {
            kind: "bold",
            text: "מאחורי כל דירוג שמתפרסם ב־AnyNanny עומדת משמרת שהושלמה במערכת, כולל אישור התשלום לבייביסיטרית."
          },
          {
            kind: "p",
            text: "לכן הדירוגים וחוות הדעת יכולים לשמש מקור מידע משמעותי עבור משפחות ובייביסיטריות שעדיין לא מכירות זו את זו."
          }
        ]
      },
      {
        heading: "למה זה טוב לבייביסיטרית?",
        blocks: [
          { kind: "p", text: "כי העבודה הטובה שלה היום יכולה לעזור לה למצוא את המשפחה הבאה מחר." },
          {
            kind: "p",
            text: "כל דירוג וחוות דעת שהיא צוברת מאפשרים למשפחות נוספות להכיר את הניסיון שלה ואת ההערכה שקיבלה."
          }
        ]
      },
      {
        heading: "ולמה זה טוב למשפחה?",
        blocks: [
          { kind: "p", text: "כי גם בייביסיטריות רוצות לעבוד עם משפחות טובות ומומלצות." },
          {
            kind: "p",
            text: "כשאתם צוברים דירוגים טובים, אתם עוזרים לבייביסיטריות שעדיין לא מכירות אתכם להתרשם מכם ולבחור אם לעבוד איתכם."
          },
          {
            kind: "p",
            text: "בפעם הבאה שתזדקקו לבייביסיטרית, אולי אפילו בדחיפות, השם הטוב שבניתם עשוי לעזור לבייביסיטרית מבוקשת לבחור לענות דווקא לפנייה שלכם."
          },
          { kind: "cta", label: "התחילו לבנות לעצמכם שם טוב ב־AnyNanny", action: "app" }
        ]
      },
      {
        heading: "הדירוג שלכם עוזר גם לאחרים",
        blocks: [
          { kind: "p", text: "הדירוג שאת נותנת היום למשפחה יכול לעזור לבייביסיטרית אחרת מחר." },
          {
            kind: "p",
            text: "הדירוג שאתם נותנים היום לבייביסיטרית יכול לעזור למשפחה אחרת להכיר אותה."
          },
          { kind: "p", text: "דרגו בכנות, באחריות ובהתאם לחוויה האישית שלכם." },
          {
            kind: "bold",
            text: "כבוד, הערכה ואמון הם עניין הדדי. וב־AnyNanny כולם יכולים להרוויח מכך.",
            closing: true
          }
        ]
      }
    ]
  },
  {
    slug: "parents",
    path: "/parents",
    h1: "להורים — מה היתרון בלמצוא בייביסיטר ב־AnyNanny?",
    seoTitle: "להורים — למצוא בייביסיטר ב־AnyNanny | AnyNanny",
    description:
      "חיפוש בייביסיטר לפי אזור ומועד, עם פרופילים, דירוגים וחוות דעת ממשמרות שהושלמו. אתם בוחרים עם מי ליצור קשר.",
    audience: "parent",
    breadcrumbs: [homeCrumb, pageCrumb("להורים", "/parents")],
    sections: [
      {
        heading: "גם להורים מגיע קצת זמן לעצמם",
        blocks: [
          { kind: "p", text: "ערב זוגי, פגישה חשובה, יום עבודה עמוס, סידורים או פשוט כמה שעות של שקט." },
          {
            kind: "p",
            text: "יש הרבה סיבות שבגללן משפחות זקוקות לבייביסיטרית, ולא תמיד אפשר לתכנן הכול מראש."
          },
          { kind: "p", text: "לכן בנינו את AnyNanny סביב שאלה פשוטה:" },
          {
            kind: "p",
            text: "איך מוצאים בייביסיטרית שמתאימה לנו, באזור שלנו ובמועד שאנחנו צריכים?"
          },
          { kind: "cta", label: "לחיפוש בייביסיטר עכשיו", action: "parent-search" }
        ]
      },
      {
        heading: "הבייביסיטר הקבועה שלכם לא פנויה?",
        blocks: [
          { kind: "p", text: "מכירים את המצב?" },
          {
            kind: "p",
            text: "כבר תכננתם לצאת, אבל בדיוק באותו ערב הבייביסיטר הקבועה שלכם לא זמינה."
          },
          {
            kind: "p",
            text: "עכשיו צריך להתחיל להתקשר לחברים, לשאול שכנים או לפרסם הודעות בקבוצות?"
          },
          {
            kind: "p",
            text: "ב־AnyNanny תוכלו בקלות לחפש בייביסיטריות נוספות באזור שלכם, בהתאם ליום ולשעות שבהם אתם זקוקים להן."
          },
          {
            kind: "p",
            text: "תוכלו להתרשם מהפרופילים שלהן, מהניסיון, מהדירוגים, מחוות הדעת ולראות מי מהן השלימה אימות זהות."
          },
          { kind: "bold", text: "מצאתם מישהי? דיברתם? לא התחברתם?" },
          { kind: "p", text: "אין בעיה! המשיכו לעיין ברשימת הבייביסיטריות ופנו למישהי אחרת." },
          { kind: "p", text: "יש לכם הרבה יותר אפשרויות למצוא את מי שמתאימה לכם ולילדים שלכם." }
        ]
      },
      {
        heading: "התוכניות השתנו ברגע האחרון? לא נורא!",
        blocks: [
          {
            kind: "p",
            text: "את וחברה שלך, שגם היא אמא לילד קטן, תכננתן ללכת לשיעור יוגה, אבל הגנים בשביתה?"
          },
          { kind: "p", text: "לא חייבות לוותר על התוכניות שלכן!" },
          {
            kind: "p",
            text: "היכנסו ל־AnyNanny, חפשו בייביסיטרית זמינה באזור שלכן, התרשמו מהפרופילים, מהדירוגים ומחוות הדעת וצרו קשר ישירות."
          },
          {
            kind: "p",
            text: "אולי בתוך 15 דקות כבר תמצאו בייביסיטרית שתוכל לטפל בילדים שלכן, ואתן תוכלו להתפנות למה שתכננתן."
          },
          { kind: "p", text: "גם כשהחיים מפתיעים אתכם, לא תמיד צריך לוותר על התוכניות." },
          { kind: "cta", label: "חפשו בייביסיטרית באזור שלכם", action: "parent-search" }
        ]
      },
      {
        heading: "יותר אפשרויות, יותר מידע, יותר בחירה",
        blocks: [
          {
            kind: "p",
            text: "אתם לא מוגבלים רק למעגל המכרים שלכם או למי שבמקרה ראתה את ההודעה שפרסמתם בקבוצה."
          },
          {
            kind: "p",
            text: "ב־AnyNanny המידע מרוכז במקום אחד, והדירוגים וחוות הדעת שמתפרסמים מבוססים על משמרות שהושלמו במערכת."
          },
          { kind: "p", text: "כך תוכלו להכיר טוב יותר את הבייביסיטריות עוד לפני השיחה הראשונה." }
        ]
      },
      {
        heading: "אתם מחליטים",
        blocks: [
          {
            kind: "p",
            text: "אתם בוחרים עם מי ליצור קשר, עם מי להיפגש ואת מי להזמין לטפל בילדים שלכם."
          },
          { kind: "p", text: "AnyNanny נועדה לסייע לכם בתהליך הזה, לא לקבל את ההחלטה במקומכם." }
        ]
      },
      {
        heading: "מצאתם מישהי שאתם מרוצים ממנה?",
        blocks: [
          { kind: "p", text: "נהדר!" },
          {
            kind: "p",
            text: "המשיכו לעבוד איתה, נהלו את המשמרות שלכם באמצעות האפליקציה ותנו לה את הקרדיט שמגיע לה על עבודה טובה."
          },
          {
            kind: "p",
            text: "יש לכם כבר בייביסיטרית קבועה שאתם אוהבים? שתפו איתה את AnyNanny והציעו לה להצטרף."
          },
          {
            kind: "p",
            text: "אתם ממשיכים ליהנות מהקשר שכבר נוצר, ובמקביל עוזרים לה לבנות לעצמה שם טוב באמצעות הדירוגים וחוות הדעת שלכם."
          }
        ]
      },
      {
        heading: "למה חשוב שתנהלו את המשמרות שלכם דרך AnyNanny?",
        blocks: [
          { kind: "p", text: "כי כל משמרת היא הזדמנות לתרום לאחרים, וגם לעצמכם." },
          {
            kind: "p",
            text: "בסיום המשמרת אתם מעניקים לבייביסיטרית דירוג ויכולים לכתוב חוות דעת. כך אתם נותנים לה את הקרדיט שמגיע לה על עבודה טובה ועוזרים למשפחות אחרות למצוא בייביסיטרית איכותית."
          },
          { kind: "p", text: "אבל זה עובד גם בכיוון ההפוך!" },
          {
            kind: "p",
            text: "גם הבייביסיטרית שלכם מעניקה לכם דירוג, וכך, ממשמרת למשמרת, גם אתם בונים לעצמכם שם טוב ב־AnyNanny."
          },
          {
            kind: "p",
            text: "בפעם הבאה שתצטרכו למצוא בייביסיטרית בדחיפות, הדירוגים הטובים שצברתם עשויים לעזור לכם לקבל מענה מבייביסיטרית מבוקשת, שתבחר לענות דווקא לפנייה שלכם."
          },
          {
            kind: "bold",
            text: "בדיוק כפי שאתם רוצים למצוא בייביסיטרית טובה ומומלצת, גם היא רוצה לעבוד עם משפחה טובה ומומלצת."
          },
          { kind: "p", text: "וזה היופי בהדדיות של AnyNanny — כולם מרוויחים." },
          {
            kind: "bold",
            text: "פחות זמן בחיפושים. יותר זמן למשפחה, לעצמכם ולחיים.",
            closing: true
          }
        ]
      }
    ]
  },
  {
    slug: "sitters",
    path: "/marketing/sitters",
    h1: "לבייביסיטריות — למה כן לעשות משמרת דווקא עם האפליקציה?",
    seoTitle: "לבייביסיטריות — משמרת עם AnyNanny | AnyNanny",
    description:
      "ניהול משמרות ב־AnyNanny מאפשר לצבור דירוגים וחוות דעת ולבנות שם טוב, גם עם משפחות שכבר עובדות איתך.",
    audience: "sitter",
    art: { src: MARKETING_SITTERS.artSrc, alt: MARKETING_SITTERS.artAlt },
    breadcrumbs: [homeCrumb, sittersCrumb],
    sections: [
      {
        heading: "היי בנות, וברוכות הבאות ל־AnyNanny!",
        blocks: [
          {
            kind: "p",
            text: "אנחנו רוצים להציע לכן משהו שהוא הרבה מעבר לעוד מקום למצוא בו משפחות."
          },
          {
            kind: "p",
            text: "אנחנו רוצים לתת לכן מקום שבו העבודה הטובה שלכן מקבלת הכרה, ושבו אתן יכולות לבנות לעצמכן שם טוב ולפתוח דלתות להזדמנויות חדשות."
          }
        ]
      },
      {
        heading: "את עושה עבודה טובה. למה שלא כולם ידעו על זה?",
        blocks: [
          {
            kind: "p",
            text: "משפחה אחת כבר מכירה אותך, הילדים אוהבים אותך וההורים מעריכים את העבודה שלך."
          },
          { kind: "p", text: "אבל המשפחה הבאה עדיין לא יודעת את כל זה." },
          { kind: "p", text: "בדיוק כאן AnyNanny יכולה לעזור לך." },
          {
            kind: "p",
            text: "כשאת מנהלת משמרות דרך האפליקציה, את יכולה לצבור דירוגים וחוות דעת בעקבות העבודה שלך ולבנות לעצמך שם טוב שמשפחות נוספות יוכלו להכיר."
          }
        ]
      },
      {
        heading: "כבר יש לך משפחות קבועות? עוד יותר טוב!",
        blocks: [
          { kind: "p", text: "אל תחכי עד שתמצאי את המשפחה הראשונה שלך ב־AnyNanny." },
          {
            kind: "p",
            text: "שתפי את AnyNanny עם המשפחות שאת כבר עובדת איתן והציעי להן לנהל את המשמרות שלכן באמצעות האפליקציה."
          },
          {
            kind: "p",
            text: "את ממשיכה לעבוד כרגיל, עם אותם אנשים שאת מכירה, ובמקביל צוברת את הקרדיט שמגיע לך."
          },
          { kind: "p", text: "ואל תתביישי לבקש חוות דעת אמיתית על העבודה שלך." },
          {
            kind: "p",
            text: "למסעדה יש דירוגים. למלון יש חוות דעת. גם לבעלי מקצוע יש המלצות."
          },
          { kind: "p", text: "אז למה שלך לא יהיו?" },
          {
            kind: "cta",
            label: "הצטרפי ל־AnyNanny והתחילי לבנות לעצמך שם טוב",
            action: "sitter-signup"
          }
        ]
      },
      {
        heading: "תני לעבודה הטובה שלך להמשיך לעבוד בשבילך",
        blocks: [
          {
            kind: "p",
            text: "משמרת אחת מסתיימת, אבל הניסיון, ההערכה והדירוגים שאת צוברת נשארים בפרופיל שלך."
          },
          {
            kind: "p",
            text: "כך את יכולה לבנות לעצמך שם מקצועי, להיחשף למשפחות נוספות ולפתוח לעצמך הזדמנויות חדשות."
          },
          { kind: "p", text: "AnyNanny נותנת לך מקום לעשות בדיוק את זה." },
          { kind: "bold", text: "את לא חייבת להתחיל מאפס. תתחילי עם מה שכבר בנית." }
        ]
      },
      {
        heading: "רוצה לדעת איך להפיק יותר מ־AnyNanny?",
        blocks: [
          { kind: "p", text: "הכנו עבורך ארבעה פרקים שיעזרו לך להכיר את האפשרויות שעומדות לרשותך." },
          { kind: "cards" }
        ]
      }
    ]
  },
  {
    slug: "profile",
    path: "/marketing/sitters/profile",
    h1: "איך להבליט את הפרופיל שלי ב־AnyNanny?",
    seoTitle: "איך להבליט את הפרופיל ב־AnyNanny | AnyNanny",
    description:
      "תמונה, סיפור אישי, אימות זהות לבחירה, ניסיון, אזורי עבודה, זמינות, תעריף ומספר טלפון עדכני. אזור קידום הפרופיל חינמי ומראה מה כבר הושלם.",
    audience: "sitter",
    breadcrumbs: guideCrumbs(
      "איך להבליט את הפרופיל שלי ב־AnyNanny?",
      "/marketing/sitters/profile"
    ),
    sections: [
      {
        blocks: [
          {
            kind: "p",
            text: "הפרופיל שלך הוא כרטיס הביקור שלך ב־AnyNanny. זו ההזדמנות שלך ליצור רושם ראשוני טוב אצל משפחות שעדיין לא מכירות אותך."
          }
        ]
      },
      {
        heading: "תמונת הפרופיל",
        prominent: true,
        blocks: [
          {
            kind: "p",
            text: "בחרי תמונה ברורה, נעימה ועדכנית. הרבה יותר נעים לפנות למישהי שאפשר לראות ולהתרשם ממנה."
          }
        ]
      },
      {
        heading: "אימות זהות",
        prominent: true,
        blocks: [
          {
            kind: "p",
            text: "השלמת תהליך אימות הזהות היא דרך נוספת לחזק את האמון הראשוני של המשפחות שפונות אלייך."
          },
          {
            kind: "p",
            text: "אימות הזהות הוא לבחירתך. הוא מאפשר לך להציג בפרופיל את תג הזהות המאומתת לאחר השלמת התהליך."
          }
        ]
      },
      {
        heading: "הסיפור האישי שלך",
        prominent: true,
        blocks: [
          {
            kind: "p",
            text: "ספרי קצת על עצמך, על הניסיון שלך, על הגישה שלך לילדים ועל מה שאת אוהבת בעבודה הזאת."
          },
          { kind: "p", text: "תני למשפחות להכיר את האדם שמאחורי הפרופיל." }
        ]
      },
      {
        heading: "הניסיון והכישורים שלך",
        blocks: [
          { kind: "p", text: "הציגי את הניסיון שצברת ואת הכישורים הרלוונטיים שלך." },
          {
            kind: "p",
            text: "אל תשכחי לציין שפות שאת דוברת, ניסיון עם ילדים בגילים שונים, עזרה בשיעורי בית ופרטים נוספים שיכולים לעניין את המשפחות."
          }
        ]
      },
      {
        heading: "אזורי עבודה והעדפות",
        blocks: [
          {
            kind: "p",
            text: "עדכני את האזורים שבהם מתאים לך לעבוד, כדי שמשפחות רלוונטיות יוכלו למצוא אותך."
          },
          {
            kind: "p",
            text: "השלימי גם את העדפות העבודה שלך, גילי הילדים שאיתם מתאים לך לעבוד והמידע על זמינות רכב, בהתאם לאפשרויות בפרופיל."
          }
        ]
      },
      {
        heading: "סידור העבודה שלך",
        blocks: [{ kind: "p", text: "עדכני את הימים והשעות שבהם את זמינה לעבודה." }]
      },
      {
        heading: "התעריף שלך",
        blocks: [{ kind: "p", text: "הציגי את המחיר שאת מבקשת עבור שעת עבודה." }]
      },
      {
        heading: "מספר הטלפון שלך",
        prominent: true,
        blocks: [
          {
            kind: "p",
            text: "חשוב להזין מספר טלפון עדכני, כדי שמשפחות יוכלו ליצור איתך קשר בהתאם לתהליך הפנייה באפליקציה, גם כשאת לא בודקת את ההודעות שלך."
          }
        ]
      },
      {
        heading: "תני בוסט לפרופיל שלך",
        blocks: [
          {
            kind: "p",
            text: "באפליקציה מחכה לך אזור קידום הפרופיל, שיעזור לך לראות אילו פרטים כבר השלמת ואילו פרטים נוספים כדאי להשלים."
          },
          { kind: "p", text: "גם האפשרות הזאת חינמית." },
          { kind: "p", text: "אל תשאירי למשפחות לנחש מי את ומה את מציעה." },
          {
            kind: "bold",
            text: "ככל שהפרופיל שלך מלא יותר, כך יש למשפחות יותר מידע ויותר סיבות להתעניין דווקא בך.",
            closing: true
          },
          { kind: "cta", label: "תני בוסט לפרופיל שלך", action: "profile-boost" }
        ]
      }
    ]
  },
  {
    slug: "schedule",
    path: "/marketing/sitters/schedule",
    h1: "איך לנהל את עבודת הבייביסיטר בצורה מסודרת?",
    seoTitle: "סידור עבודה, משמרות וארנק | AnyNanny",
    description:
      "הגדרת זמינות, יומן משמרות, היסטוריית עבודה, ותיעוד כספי של משמרות ותשלומים שאושרו באפליקציה.",
    audience: "sitter",
    breadcrumbs: guideCrumbs(
      "איך לנהל את עבודת הבייביסיטר בצורה מסודרת?",
      "/marketing/sitters/schedule"
    ),
    sections: [
      {
        blocks: [
          {
            kind: "p",
            text: "עובדת עם כמה משפחות במקביל? משלבת עבודה עם לימודים, תחביבים וחיים אישיים?"
          },
          {
            kind: "p",
            text: "AnyNanny מעמידה לרשותך מספר כלים שיעזרו לך לנהל את העבודה שלך בצורה נוחה ומסודרת."
          }
        ]
      },
      {
        heading: "סידור עבודה",
        blocks: [
          { kind: "p", text: "הגדירי את הימים והשעות שבהם את זמינה." },
          {
            kind: "p",
            text: "כך המערכת תוכל להציג אותך להורים שמחפשים בייביסיטרית במועדים שמתאימים לך."
          },
          { kind: "cta", label: "לסידור העבודה שלי", action: "availability" }
        ]
      },
      {
        heading: "יומן משמרות",
        blocks: [
          { kind: "p", text: "כל המשמרות המתוכננות שלך במקום אחד." },
          {
            kind: "p",
            text: "כך תוכלי לדעת מתי ועם איזו משפחה את עובדת ולהימנע מהתנגשויות בין משמרות."
          }
        ]
      },
      {
        heading: "היסטוריית משמרות",
        blocks: [
          {
            kind: "p",
            text: "רוצה להיזכר מתי עבדת, עם איזו משפחה ואילו משמרות כבר ביצעת?"
          },
          { kind: "p", text: "כל היסטוריית המשמרות שלך מרוכזת במקום אחד." },
          { kind: "cta", label: "למשמרות שלי", action: "shifts" }
        ]
      },
      {
        heading: "הארנק שלך",
        blocks: [
          { kind: "p", text: "רוצה לדעת כמה עבדת ומה הרווחת?" },
          {
            kind: "p",
            text: "הארנק שלך ב־AnyNanny מציג תיעוד וסיכום כספי של העבודה שביצעת בפועל, בהתאם למשמרות ולתשלומים שתועדו ואושרו באפליקציה."
          },
          { kind: "cta", label: "לארנק שלי", action: "wallet" },
          {
            kind: "p",
            text: "במקום לחפש הודעות ישנות, לזכור תאריכים ולנהל רישומים במקומות שונים, תוכלי לרכז את העבודה שלך ב־AnyNanny."
          },
          {
            kind: "bold",
            text: "פחות התעסקות מסביב לעבודה. יותר זמן לעבודה עצמה ולחיים שלך.",
            closing: true
          }
        ]
      }
    ]
  },
  {
    slug: "choose",
    path: "/marketing/sitters/choose",
    h1: "גם פה את מחליטה עם מי לעבוד",
    seoTitle: "גם פה את מחליטה עם מי לעבוד | AnyNanny",
    description:
      "אפשר לפתוח את פרופיל המשפחה, להתרשם מדירוגים ומחוות דעת, ולבחור לאילו בקשות לענות.",
    audience: "sitter",
    breadcrumbs: guideCrumbs("גם פה את מחליטה עם מי לעבוד", "/marketing/sitters/choose"),
    sections: [
      {
        blocks: [
          {
            kind: "p",
            text: "ב־AnyNanny לא רק המשפחות בוחרות בייביסיטרית. גם את בוחרת את המשפחות שאיתן תרצי לעבוד."
          }
        ]
      },
      {
        heading: "קיבלת בקשה ממשפחה?",
        blocks: [
          {
            kind: "p",
            text: "את יכולה לפתוח את הפרופיל שלה, להכיר את הפרטים המוצגים בו ולהתרשם מהדירוגים ומחוות הדעת שקיבלה."
          },
          { kind: "bold", text: "כן, גם למשפחות ב־AnyNanny יש דירוגים!" },
          {
            kind: "p",
            text: "בדיוק כפי שהורים רוצים לדעת מי מגיעה לטפל בילדים שלהם, גם לך חשוב לדעת לאיזה בית את מגיעה ועם מי את עומדת לעבוד."
          }
        ]
      },
      {
        heading: "את מחליטה",
        blocks: [
          {
            kind: "p",
            text: "את מחליטה למי לענות, אילו בקשות מתאימות לך ועם אילו משפחות תרצי לעבוד."
          },
          { kind: "p", text: "קיבלת בקשה שלא מתאימה לך? זה בסדר גמור." },
          { kind: "bold", text: "הבחירה שלך חשובה לא פחות מהבחירה של ההורים." },
          { kind: "p", text: "AnyNanny מחברת בין אנשים. את ההחלטות אתם מקבלים בעצמכם." },
          { kind: "cta", label: "הצטרפי ל־AnyNanny", action: "sitter-signup" }
        ]
      }
    ]
  },
  {
    slug: "reputation",
    path: "/marketing/sitters/reputation",
    h1: "איך לבנות לעצמך שם טוב, כדי שגם המשפחה הבאה תבחר דווקא בך?",
    seoTitle: "לבנות שם טוב ב־AnyNanny | AnyNanny",
    description:
      "דירוג שמתפרסם אחרי משמרת שהושלמה, כולל אישור התשלום, נשאר בפרופיל ומסייע למשפחה הבאה להכיר את הניסיון שלך.",
    audience: "sitter",
    breadcrumbs: guideCrumbs(
      "איך לבנות לעצמך שם טוב, כדי שגם המשפחה הבאה תבחר דווקא בך?",
      "/marketing/sitters/reputation"
    ),
    sections: [
      {
        blocks: [
          { kind: "p", text: "עבדת היום עם משפחה שהייתה מרוצה ממך? מצוין!" },
          { kind: "p", text: "למה שההערכה הזאת תישאר רק בינך לבין אותה משפחה?" }
        ]
      },
      {
        heading: "כל משמרת — דרך AnyNanny",
        blocks: [
          {
            kind: "p",
            text: "ההמלצה שלנו פשוטה: נהלי את כל המשמרות שלך דרך AnyNanny, גם עם המשפחות שאת כבר עובדת איתן."
          },
          {
            kind: "p",
            text: "כל משמרת שהשלמת מצטרפת להיסטוריית העבודה שלך, והיא גם הזדמנות נוספת לקבל דירוג וחוות דעת."
          },
          {
            kind: "p",
            text: "הדירוגים וחוות הדעת שאת צוברת לאורך זמן יכולים לעזור למשפחות נוספות להכיר את הניסיון שלך ואת ההערכה שקיבלת על עבודתך."
          }
        ]
      },
      {
        heading: "דירוג טוב הוא כמו המלצה בזמן אמת",
        blocks: [
          {
            kind: "p",
            text: "בסיום המשמרת המשפחה מעניקה לך דירוג ויכולה לכתוב חוות דעת על החוויה שלה איתך."
          },
          { kind: "p", text: "דירוג חיובי הוא למעשה המלצה בזמן אמת, בעקבות עבודה שביצעת." },
          {
            kind: "p",
            text: "ב־AnyNanny לא ניתן פשוט להיכנס לפרופיל ולחלק כוכבים. כדי שהדירוג יתפרסם, יש להשלים את תהליך המשמרת, כולל אישור התשלום."
          },
          { kind: "p", text: "כך את בונה לעצמך שם טוב, משמרת אחרי משמרת." }
        ]
      },
      {
        heading: "המשפחה הבאה כבר יכולה להכיר אותך",
        blocks: [
          {
            kind: "p",
            text: "כשמשפחה חדשה תיכנס לפרופיל שלך, היא תוכל להתרשם לא רק ממה שאת מספרת על עצמך, אלא גם מהניסיון שאת מציגה ומההערכה שקיבלת ממשפחות אחרות."
          },
          { kind: "p", text: "את לא צריכה להתחיל להוכיח את עצמך מחדש בכל פעם." }
        ]
      },
      {
        heading: "כבר יש לך משפחות קבועות?",
        blocks: [
          {
            kind: "p",
            text: "אל תתביישי לשתף אותן ב־AnyNanny ולהציע להן לנהל את המשמרות שלכן באמצעות האפליקציה."
          },
          { kind: "p", text: "אין צורך לחכות למשפחה חדשה שתמצא אותך באמצעות האפליקציה." },
          {
            kind: "p",
            text: "את ממשיכה לעבוד כרגיל, עם המשפחות שאת מכירה, אבל מעכשיו את גם צוברת את הקרדיט שמגיע לך."
          },
          {
            kind: "bold",
            text: "תני לעבודה הטובה שעשית אתמול לעזור לך למצוא את המשפחה הבאה מחר.",
            closing: true
          },
          { kind: "cta", label: "התחילי לבנות לעצמך שם טוב ב־AnyNanny", action: "sitter-signup" }
        ]
      }
    ]
  },
  {
    slug: "preview",
    path: "/marketing/preview",
    h1: "רוצים לראות איך זה עובד?",
    seoTitle: "רוצים לראות איך AnyNanny עובדת? | AnyNanny",
    description:
      "התנסות בהדגמה של חיפוש, פרופיל והאפשרויות להורים ולבייביסיטריות, לפני ההרשמה.",
    audience: "general",
    breadcrumbs: [homeCrumb, pageCrumb("רוצים לראות איך זה עובד?", "/marketing/preview")],
    sections: [
      {
        heading: "אפשר לקרוא על AnyNanny, אבל עדיף פשוט להתנסות בה",
        blocks: [
          {
            kind: "p",
            text: "יצרנו עבורכם אפשרות להכיר את האפליקציה ולהתרשם ממנה גם לפני ההרשמה."
          },
          {
            kind: "p",
            text: "בואו לראות איך נראה החיפוש, איך נראה פרופיל, אילו אפשרויות עומדות לרשות ההורים והבייביסיטריות ואיך נראית חוויית השימוש."
          },
          { kind: "cta", label: "🎬 התנסות באפליקציה — DEMO", action: "demo" },
          { kind: "demo" }
        ]
      },
      {
        heading: "אתם הורים?",
        blocks: [{ kind: "p", text: "בואו להכיר את הדרך החדשה לחפש בייביסיטרית באזור שלכם." }]
      },
      {
        heading: "אתן בייביסיטריות?",
        blocks: [
          {
            kind: "p",
            text: "בואו לראות איך תוכלו להציג את עצמכן, לנהל משמרות ולבנות לעצמכן שם טוב."
          }
        ]
      },
      {
        heading: "נשמח גם לשמוע מה אתם חושבים",
        blocks: [
          {
            kind: "p",
            text: "האם האפליקציה ברורה? האם נוח להשתמש בה? האם יש משהו שהייתם רוצים שנשפר?"
          },
          { kind: "p", text: "AnyNanny נבנית ומתפתחת עבורכם, והמשוב שלכם חשוב לנו." },
          { kind: "bold", text: "פחות הסברים. יותר התנסות.", closing: true },
          { kind: "cta", label: "🎬 התנסות באפליקציה — DEMO", action: "demo" }
        ]
      }
    ]
  }
];

const PAGES_BY_SLUG = new Map(MARKETING_CONTENT_PAGES.map((page) => [page.slug, page]));
const PAGES_BY_PATH = new Map(MARKETING_CONTENT_PAGES.map((page) => [page.path, page]));

export function contentPageBySlug(slug: string): MarketingContentPage | null {
  return PAGES_BY_SLUG.get(slug) ?? null;
}

export function contentPageByPath(path: string): MarketingContentPage | null {
  return PAGES_BY_PATH.get(path as MarketingContentPage["path"]) ?? null;
}

export function contentCanonical(path: string): string {
  return `${SITE_URL}${path}`;
}

export function contentPlainText(page: MarketingContentPage): string {
  const parts = [page.h1];
  for (const section of page.sections) {
    if (section.heading) parts.push(section.heading);
    for (const block of section.blocks) {
      if (block.kind === "p" || block.kind === "bold") parts.push(block.text);
      if (block.kind === "cta") parts.push(block.label);
    }
  }
  return parts.join("\n");
}

export function buildContentStructuredData(page: MarketingContentPage) {
  const url = contentCanonical(page.path);
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${url}#webpage`,
        url,
        name: page.seoTitle,
        description: page.description,
        inLanguage: "he",
        isPartOf: { "@id": `${SITE_URL}/#website` },
        about: { "@id": `${SITE_URL}/#organization` }
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: page.breadcrumbs.map((crumb, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: crumb.name,
          item: contentCanonical(crumb.path)
        }))
      }
    ]
  };
}
