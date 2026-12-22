/** A box beside what it explains. It opens on hover and keyboard focus; what it says is always on a page too. */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

export function Floating({ anchor, children, onClose }: { anchor: Element | null; children: ReactNode; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    if (!box.current || !anchor) return;
    const a = anchor.getBoundingClientRect();
    const b = box.current.getBoundingClientRect();
    const roomRight = window.innerWidth - a.right - 18;
    const left = roomRight >= b.width ? a.right + 10 : a.left - 10 >= b.width + 8 ? a.left - b.width - 10 : Math.max(8, window.innerWidth - b.width - 8);
    const beside = left >= a.right || left + b.width <= a.left;
    const below = a.bottom + 8 + b.height <= window.innerHeight - 8;
    const top = beside ? Math.max(8, Math.min(a.top - 4, window.innerHeight - b.height - 8)) : below ? a.bottom + 8 : Math.max(8, a.top - b.height - 8);
    setPos({ left, top });
  }, [anchor]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("scroll", onClose, { once: true, passive: true });
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("scroll", onClose);
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);
  return createPortal(
    <div
      ref={box}
      role="tooltip"
      className="tooltip pointer-events-none fixed z-50 max-w-80 px-4 py-3 text-[0.9375rem] leading-snug"
      style={pos ?? { left: -9999, top: 0 }}
    >
      {children}
    </div>,
    document.body,
  );
}

/** Mouse and keyboard handlers that open a Floating on the element they are spread on. */
export function useHover<T extends Element>() {
  const [anchor, setAnchor] = useState<T | null>(null);
  const close = useRef(() => setAnchor(null)).current;
  return {
    anchor,
    close,
    handlers: {
      onPointerEnter: (e: React.PointerEvent<T>) => e.pointerType === "mouse" && setAnchor(e.currentTarget),
      onPointerLeave: close,
      onFocus: (e: React.FocusEvent<T>) => e.currentTarget.matches(":focus-visible") && setAnchor(e.currentTarget),
      onBlur: close,
    },
  };
}
