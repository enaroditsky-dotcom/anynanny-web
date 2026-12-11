import {
  HANUKKAH_APP_STORE_LABEL,
  HANUKKAH_APP_STORE_URL,
  HANUKKAH_FLAMES,
  HANUKKAH_HOTSPOTS,
  HANUKKAH_PLAY_LABEL,
  HANUKKAH_PLAY_URL,
  HANUKKAH_POSTER_ALT,
  HANUKKAH_POSTER_HEIGHT,
  HANUKKAH_POSTER_SRC,
  HANUKKAH_POSTER_WIDTH,
  HANUKKAH_WEB_APP_LABEL,
  hanukkahHotspotPercents
} from "@/lib/marketing/hanukkah";
import styles from "./hanukkah-landing.module.css";

function hotspotStyle(rect: { x: number; y: number; width: number; height: number }) {
  const box = hanukkahHotspotPercents(rect);
  return {
    left: `${box.left}%`,
    top: `${box.top}%`,
    width: `${box.width}%`,
    height: `${box.height}%`
  };
}

function flameGraphic(id: string) {
  const halo = `${id}-halo`;
  const tongue = `${id}-tongue`;
  const core = `${id}-core`;
  const soft = `${id}-soft`;
  return (
    <svg className={styles.flameSvg} viewBox="0 0 64 96" aria-hidden="true">
      <defs>
        <radialGradient id={halo} cx="50%" cy="68%" r="52%">
          <stop offset="0%" stopColor="#ffe7a3" stopOpacity="0.75" />
          <stop offset="42%" stopColor="#ffb023" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#ff8a00" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={tongue} x1="32" y1="90" x2="32" y2="6" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ff6a00" stopOpacity="0" />
          <stop offset="16%" stopColor="#ff7c12" stopOpacity="0.72" />
          <stop offset="48%" stopColor="#ffc14a" stopOpacity="0.62" />
          <stop offset="78%" stopColor="#fff1b8" stopOpacity="0.5" />
          <stop offset="100%" stopColor="#fffef8" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={core} x1="32" y1="78" x2="32" y2="18" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fff4c4" stopOpacity="0" />
          <stop offset="38%" stopColor="#fff6cf" stopOpacity="0.92" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
        <filter id={soft} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="1.15" />
        </filter>
      </defs>
      <ellipse className={styles.halo} cx="32" cy="64" rx="24" ry="28" fill={`url(#${halo})`} />
      <path
        className={styles.tongue}
        filter={`url(#${soft})`}
        fill={`url(#${tongue})`}
        d="M32 7C33 20 49 34 46 54C44 72 38 84 32 90C26 84 18 72 20 54C18 34 31 20 32 7Z"
      />
      <path
        className={styles.core}
        fill={`url(#${core})`}
        d="M32 24C33 34 42 44 40 58C39 70 35 78 32 82C29 78 24 70 25 58C24 44 31 34 32 24Z"
      />
      <ellipse className={styles.reflection} cx="32" cy="92" rx="14" ry="3.2" fill="#ffbf4a" />
    </svg>
  );
}

export function HanukkahLanding({ webAppHref }: { webAppHref: string }) {
  return (
    <div className={styles.page} dir="rtl" lang="he">
      <main className={styles.stage}>
        <div className={styles.poster}>
          <img
            className={styles.posterImage}
            src={`${encodeURI(HANUKKAH_POSTER_SRC)}?v=2`}
            alt={HANUKKAH_POSTER_ALT}
            width={HANUKKAH_POSTER_WIDTH}
            height={HANUKKAH_POSTER_HEIGHT}
            fetchPriority="high"
            decoding="async"
          />
          <div className={styles.flames} aria-hidden="true">
            {HANUKKAH_FLAMES.map((flame) => (
              <span
                key={flame.id}
                className={styles.flame}
                style={{
                  ...hotspotStyle(flame),
                  ["--dur" as string]: `${flame.duration}s`,
                  ["--delay" as string]: `${flame.delay}s`,
                  ["--sway" as string]: flame.sway
                }}
              >
                {flameGraphic(flame.id)}
              </span>
            ))}
          </div>
          <a
            className={`${styles.hotspot} ${styles.webappHotspot}`}
            href={webAppHref}
            aria-label={HANUKKAH_WEB_APP_LABEL}
            data-cta="hanukkah_webapp_click"
            data-cta-placement="poster"
            style={hotspotStyle(HANUKKAH_HOTSPOTS.webapp)}
          />
          <a
            className={`${styles.hotspot} ${styles.storeHotspot}`}
            href={HANUKKAH_APP_STORE_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={HANUKKAH_APP_STORE_LABEL}
            data-cta="hanukkah_appstore_click"
            data-cta-placement="poster"
            style={hotspotStyle(HANUKKAH_HOTSPOTS.appStore)}
          />
          <a
            className={`${styles.hotspot} ${styles.storeHotspot}`}
            href={HANUKKAH_PLAY_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={HANUKKAH_PLAY_LABEL}
            data-cta="hanukkah_googleplay_click"
            data-cta-placement="poster"
            style={hotspotStyle(HANUKKAH_HOTSPOTS.play)}
          />
        </div>
      </main>
    </div>
  );
}
