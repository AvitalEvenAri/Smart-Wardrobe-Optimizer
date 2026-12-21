import { Download, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import "./install.css";

interface InstallEvent extends Event {
  prompt(): Promise<void>;
}

const revision = "forma-auth-change";
export function sessionChanged() {
  localStorage.removeItem("forma-photo-fill");
  localStorage.setItem(revision, String(Date.now()));
}

function standalone() {
  return (
    matchMedia("(display-mode: standalone)").matches ||
    !!(navigator as Navigator & { standalone?: boolean }).standalone
  );
}

export function Install({ lang }: { lang: number }) {
  const t = (he: string, en: string) => (lang ? en : he);
  const [installed, done] = useState(standalone);
  const [prompt, offer] = useState<InstallEvent | null>(null);
  const [offline, disconnect] = useState(!navigator.onLine);
  const [failed, fail] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);
  const [platform, choose] = useState(
    /Android/.test(navigator.userAgent)
      ? 1
      : /iPhone|iPad|iPod/.test(navigator.userAgent) ||
          (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
        ? 0
        : 2,
  );
  useEffect(() => {
    if ("serviceWorker" in navigator && isSecureContext)
      void navigator.serviceWorker.register("/sw.js").catch(() => fail(true));
    else fail(true);
    function available(event: Event) {
      event.preventDefault();
      offer(event as InstallEvent);
    }
    function installed() {
      dialog.current?.close();
      done(true);
    }
    function network() {
      disconnect(!navigator.onLine);
    }
    function changed(event: StorageEvent) {
      if (event.key === revision) location.reload();
    }
    function restored(event: PageTransitionEvent) {
      if (event.persisted) location.reload();
    }
    window.addEventListener("beforeinstallprompt", available);
    window.addEventListener("appinstalled", installed);
    window.addEventListener("storage", changed);
    window.addEventListener("pageshow", restored);
    window.addEventListener("offline", network);
    window.addEventListener("online", network);
    return () => {
      window.removeEventListener("beforeinstallprompt", available);
      window.removeEventListener("appinstalled", installed);
      window.removeEventListener("storage", changed);
      window.removeEventListener("pageshow", restored);
      window.removeEventListener("offline", network);
      window.removeEventListener("online", network);
    };
  }, []);
  const title = t("התקנת האפליקציה", "Install app");
  const steps = [
    [
      t(
        "פתחו את האתר ב־Safari ולחצו על שיתוף.",
        "Open in Safari and tap Share.",
      ),
      t("בחרו ״הוספה למסך הבית״.", "Choose Add to Home Screen."),
      t(
        "אם מופיעה אפשרות לפתוח כיישום אינטרנט, הפעילו אותה. לחצו על ״הוספה״.",
        "Enable Open as Web App if shown, then tap Add.",
      ),
    ],
    [
      t("פתחו את האתר ב־Chrome.", "Open in Chrome."),
      t(
        "בתפריט ⋮ בחרו ״הוספה למסך הבית״ או ״התקנת אפליקציה״.",
        "In the ⋮ menu, select Add to Home screen or Install app.",
      ),
      t("אשרו את ההוספה.", "Confirm the prompt."),
    ],
    [
      t("פתחו את האתר ב־Chrome או ב־Edge.", "Open in Chrome or Edge."),
      t(
        "חפשו את סמל ההתקנה בשורת הכתובת או את אפשרות ההתקנה בתפריט.",
        "Look for the install icon in the address bar or the installation option in the menu.",
      ),
      t("אם האפשרות זמינה, לחצו על התקנה.", "If available, select Install."),
    ],
  ];
  return (
    <>
      {offline &&
        createPortal(
          <div role="status" className="disconnect">
            {t(
              "אין חיבור לרשת. המתינו לחיבור לפני שמירה.",
              "You’re offline. Reconnect before saving.",
            )}
          </div>,
          document.body,
        )}
      {!installed && (
        <>
          <button
            className="installButton"
            aria-label={title}
            title={title}
            onClick={() => setOpen(true)}
          >
            <Download />
          </button>
          {open &&
            createPortal(
              <dialog
                onClose={() => setOpen(false)}
                className="installGuide"
                aria-labelledby="installTitle"
                ref={dialog}
              >
                <button
                  className="dismissGuide"
                  aria-label={t("סגירה", "Close")}
                  onClick={() => dialog.current?.close()}
                >
                  <X />
                </button>
                <img src="/icon-180.png" width="64" height="64" alt="" />
                <h2 id="installTitle">{title}</h2>
                <div className="platforms">
                  {["iPhone / iPad", "Android", t("מחשב", "Desktop")].map(
                    (label, i) => (
                      <button
                        key={i}
                        aria-pressed={platform === i}
                        onClick={() => choose(i)}
                      >
                        {label}
                      </button>
                    ),
                  )}
                </div>
                <ol>
                  {steps[platform].map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
                {prompt && (
                  <button
                    className="primary"
                    onClick={async () => {
                      offer(null);
                      try {
                        await prompt.prompt();
                      } catch {
                        fail(true);
                      }
                    }}
                  >
                    {t("התקנה במכשיר הזה", "Install on this device")}
                  </button>
                )}
                {failed && (
                  <p role="status">
                    {t(
                      "חלק מתכונות ההתקנה אינן זמינות בדפדפן הזה.",
                      "Some installation features are unavailable in this browser.",
                    )}
                  </p>
                )}
                <small>
                  {t(
                    "הגישה לארון דורשת חיבור לאינטרנט. ייתכן שתצטרכו להתחבר שוב אחרי ההתקנה.",
                    "Your closet requires internet access. You may need to sign in again after installing.",
                  )}
                </small>
              </dialog>,
              document.body,
            )}
        </>
      )}
    </>
  );
}
