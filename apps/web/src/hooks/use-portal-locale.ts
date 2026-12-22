import { useEffect, useState } from "react";
import { i18n, preloadNamespaces } from "@/lib/i18n";

/**
 * The client portal is Spanish-only, so its translated screens are pinned to
 * es-ES whatever the browser says. The previous language returns on leave.
 * `ready` flips once the Spanish strings are loaded.
 */
export function usePortalLocale() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const previous = i18n.resolvedLanguage;
    let active = true;
    void preloadNamespaces("es-ES")
      .then(() => i18n.changeLanguage("es-ES"))
      .then(() => active && setReady(true));
    return () => {
      active = false;
      if (previous && previous !== "es-ES") void i18n.changeLanguage(previous);
    };
  }, []);
  return ready;
}
