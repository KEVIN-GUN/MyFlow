"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import type { ThemeMode } from "@/types/database";

export type ThemeTransitionOrigin =
  | React.MouseEvent<HTMLElement>
  | { clientX: number; clientY: number }
  | null
  | undefined;

interface ThemeContextValue {
  theme: ThemeMode;
  resolvedTheme: "light" | "dark";
  setTheme: (theme: ThemeMode) => void;
  toggleThemeWithTransition: (
    nextTheme: ThemeMode,
    event?: ThemeTransitionOrigin
  ) => void;
}

interface ViewTransitionLike {
  ready: Promise<void>;
  finished: Promise<void>;
}

type DocumentWithViewTransition = Document & {
  startViewTransition?: (callback: () => void) => ViewTransitionLike;
};

const STORAGE_KEY = "myflow-theme";

function isValidThemeMode(value: string | null): value is ThemeMode {
  return value === "light" || value === "dark" || value === "system";
}

function resolveDarkMode(mode: ThemeMode): boolean {
  if (typeof window === "undefined") return false;
  if (mode === "dark") return true;
  if (mode === "light") return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function getOriginCoords(event?: ThemeTransitionOrigin): { x: number; y: number } {
  if (typeof window === "undefined") return { x: 0, y: 0 };

  if (event) {
    if ("currentTarget" in event && event.currentTarget instanceof HTMLElement) {
      // Keyboard clicks (Enter / Space) emit clientX=0, clientY=0 — anchor to button center
      if (event.clientX === 0 && event.clientY === 0) {
        const rect = event.currentTarget.getBoundingClientRect();
        return {
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
        };
      }
      return { x: event.clientX, y: event.clientY };
    }
    if (
      typeof event.clientX === "number" &&
      typeof event.clientY === "number"
    ) {
      return { x: event.clientX, y: event.clientY };
    }
  }

  return { x: window.innerWidth - 32, y: 32 };
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "system",
  resolvedTheme: "light",
  setTheme: () => {},
  toggleThemeWithTransition: () => {},
});

export function useTheme() {
  return useContext(ThemeContext);
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>("system");
  const [resolvedTheme, setResolvedTheme] = useState<"light" | "dark">("light");
  const hydratedRef = useRef(false);

  const applyThemeImmediate = useCallback((mode: ThemeMode) => {
    const isDark = resolveDarkMode(mode);
    document.documentElement.classList.toggle("dark", isDark);
    setResolvedTheme(isDark ? "dark" : "light");
    try {
      localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      // Ignore storage failures in restricted contexts
    }
  }, []);

  // Hydrate saved preference on mount without clobbering localStorage
  useEffect(() => {
    let saved: ThemeMode = "system";
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (isValidThemeMode(raw)) {
        saved = raw;
      }
    } catch {
      saved = "system";
    }
    hydratedRef.current = true;
    setThemeState(saved);
    applyThemeImmediate(saved);
  }, [applyThemeImmediate]);

  // Keep OS theme changes in sync when theme === "system"
  useEffect(() => {
    if (!hydratedRef.current) return;
    applyThemeImmediate(theme);

    if (theme === "system") {
      const media = window.matchMedia("(prefers-color-scheme: dark)");
      const listener = () => applyThemeImmediate("system");
      media.addEventListener("change", listener);
      return () => media.removeEventListener("change", listener);
    }
  }, [theme, applyThemeImmediate]);

  const setTheme = useCallback(
    (nextTheme: ThemeMode) => {
      setThemeState(nextTheme);
      applyThemeImmediate(nextTheme);
    },
    [applyThemeImmediate]
  );

  const toggleThemeWithTransition = useCallback(
    (nextTheme: ThemeMode, event?: ThemeTransitionOrigin) => {
      if (typeof window === "undefined") {
        setThemeState(nextTheme);
        return;
      }

      const root = document.documentElement;
      const currentlyDark = root.classList.contains("dark");
      const nextIsDark = resolveDarkMode(nextTheme);
      const prefersReduced = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;
      const doc = document as DocumentWithViewTransition;

      // Fallback immediately if View Transitions unsupported, reduced motion enabled,
      // or visual dark/light state does not actually change
      if (
        !doc.startViewTransition ||
        prefersReduced ||
        nextIsDark === currentlyDark
      ) {
        setThemeState(nextTheme);
        applyThemeImmediate(nextTheme);
        return;
      }

      const { x, y } = getOriginCoords(event);
      // On mobile browsers (Chrome/Samsung/Safari), the View Transition snapshot uses
      // the largest viewport (lvh) which can be taller than window.innerHeight due to
      // dynamic address/navigation bars and safe-area insets.
      const viewportWidth = Math.max(
        window.innerWidth,
        document.documentElement.clientWidth,
        window.visualViewport?.width ?? 0
      );
      const viewportHeight =
        Math.max(
          window.innerHeight,
          document.documentElement.clientHeight,
          window.visualViewport?.height ?? 0
        ) + 120;
      const maxRadius = Math.ceil(
        Math.hypot(
          Math.max(x, viewportWidth - x),
          Math.max(y, viewportHeight - y)
        )
      );

      try {
        const transition = doc.startViewTransition(() => {
          flushSync(() => {
            setThemeState(nextTheme);
            setResolvedTheme(nextIsDark ? "dark" : "light");
          });
          root.classList.toggle("dark", nextIsDark);
          try {
            localStorage.setItem(STORAGE_KEY, nextTheme);
          } catch {
            // Ignore storage errors
          }
        });

        transition.ready
          .then(() => {
            root.animate(
              {
                clipPath: [
                  `circle(0px at ${x}px ${y}px)`,
                  `circle(${maxRadius}px at ${x}px ${y}px)`,
                ],
              },
              {
                duration: 480,
                easing: "cubic-bezier(0.22, 1, 0.36, 1)",
                fill: "forwards",
                pseudoElement: "::view-transition-new(root)",
              }
            );
          })
          .catch(() => {
            // Safely ignore AbortError on rapid repeated clicks (interruptible motion)
          });
      } catch {
        setThemeState(nextTheme);
        applyThemeImmediate(nextTheme);
      }
    },
    [applyThemeImmediate]
  );

  return (
    <ThemeContext.Provider
      value={{ theme, resolvedTheme, setTheme, toggleThemeWithTransition }}
    >
      {children}
    </ThemeContext.Provider>
  );
}
