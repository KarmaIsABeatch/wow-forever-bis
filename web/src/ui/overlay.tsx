/** Tooltips: on hover and keyboard focus, and on tap for touch screens. */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

export function Tip({ content, children, className = "" }: { content: ReactNode; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const touch = useRef(false);
  return (
    <>
      <span
        ref={ref}
        tabIndex={0}
        className={`cursor-default rounded-sm ${className}`}
        onMouseEnter={() => !touch.current && setOpen(true)}
        onMouseLeave={() => !touch.current && setOpen(false)}
        onFocus={() => !touch.current && setOpen(true)}
        onBlur={() => setOpen(false)}
        onTouchStart={() => {
          touch.current = true;
        }}
        onClick={() => touch.current && setOpen((o) => !o)}
      >
        {children}
      </span>
      {open ? <Floating anchor={ref.current} onClose={() => setOpen(false)}>{content}</Floating> : null}
    </>
  );
}

export function Floating({ anchor, children, onClose, at }: { anchor: Element | null; children: ReactNode; onClose: () => void; at?: { x: number; y: number } }) {
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    if (!box.current) return;
    const a = at ? { left: at.x, right: at.x, top: at.y, bottom: at.y } : anchor?.getBoundingClientRect();
    if (!a) return;
    const b = box.current.getBoundingClientRect();
    let left = a.right + 10;
    if (left + b.width > window.innerWidth - 8) left = Math.max(8, a.left - b.width - 10);
    let top = a.top - 4;
    if (top + b.height > window.innerHeight - 8) top = Math.max(8, window.innerHeight - b.height - 8);
    setPos({ left, top });
  }, [anchor, at?.x, at?.y]);
  useEffect(() => {
    const close = () => onClose();
    window.addEventListener("scroll", close, { once: true, passive: true });
    return () => window.removeEventListener("scroll", close);
  }, [onClose]);
  return createPortal(
    <div
      ref={box}
      role="tooltip"
      className="tooltip pointer-events-none fixed z-50 max-w-[300px] px-3 py-2 text-[14px] leading-snug"
      style={{ left: pos?.left ?? -9999, top: pos?.top ?? -9999 }}
    >
      {children}
    </div>,
    document.body,
  );
}
