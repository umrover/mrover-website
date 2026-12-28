import { useEffect, useState } from "react";
import type { RefObject } from "react";

export function useRenderLoop(container: RefObject<HTMLElement | null>): "always" | "never" {
  const [isVisible, setVisible] = useState(true);

  useEffect(() => {
    if (!container.current) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(container.current);
    return () => observer.disconnect();
  }, [container]);

  return isVisible ? "always" : "never";
}
