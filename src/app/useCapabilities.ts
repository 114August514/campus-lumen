import { apiFetch } from "../session";
import { useEffect, useState } from "react";

/** Optional services start disabled. A stale health check must not enable another workspace. */
export function useCapabilities() {
  const [campusAvailable, setCampusAvailable] = useState(false);
  const [modelAvailable, setModelAvailable] = useState(false);
  const [access, setAccess] = useState({
    sources: false,
    personal: false,
    browser: false,
    render: false,
    links: false,
  });
  const [canImport, setCanImport] = useState(false);
  useEffect(() => {
    const ctl = new AbortController();
    void apiFetch("/api/health", { signal: ctl.signal })
      .then((r) => r.json())
      .then((data) => {
        if (ctl.signal.aborted) return;
        setAccess({
          browser: data.browserAccess === true,
          links: data.linkAvailable === true,
          sources: data.sourceAccess === true,
          personal: data.personalAccess === true,
          render: data.renderAvailable === true,
        });
        setCampusAvailable(data.campusAvailable === true);
        setCanImport(data.fileImport === true);
        setModelAvailable(data.modelConfigured === true);
      })
      .catch(() => {});
    return () => ctl.abort();
  }, []);

  return { campusAvailable, modelAvailable, access, canImport };
}
