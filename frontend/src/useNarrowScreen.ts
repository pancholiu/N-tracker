import { useSyncExternalStore } from "react";

/** Keep in step with the phone styles at the end of styles.css. */
const NARROW = "(max-width: 480px)";

function subscribe(onChange: () => void) {
  const query = window.matchMedia(NARROW);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** Whether the screen is phone-sized, kept up to date when it's resized or rotated. */
export function useNarrowScreen(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia(NARROW).matches);
}
