"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Manages temporary "copied" UI feedback with automatic timer cleanup on unmount
 * or consecutive copies.
 */
export function useCopyFeedback(durationMs = 2200) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const markCopied = useCallback(
    (key: string) => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      setCopiedKey(key);
      timerRef.current = window.setTimeout(() => {
        setCopiedKey((cur) => (cur === key ? null : cur));
        timerRef.current = null;
      }, durationMs);
    },
    [durationMs]
  );

  const clearCopied = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setCopiedKey(null);
  }, []);

  return { copiedKey, markCopied, clearCopied };
}
