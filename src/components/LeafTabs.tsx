import { useEffect, useRef } from "react";

/**
 * 03 · Leaf Tabs。选中块像叶片翻面移动到新位置。
 * 460ms，cubic-bezier(.45,.05,.25,1)，中点 translateZ(14px) scaleY(1.08)、亮度 .82。
 */
export function LeafTabs({
  items,
  index,
  onChange,
  width = 72,
  className = "",
}: {
  items: string[];
  index: number;
  onChange: (next: number) => void;
  width?: number;
  className?: string;
}) {
  const leaf = useRef<HTMLSpanElement>(null);
  const previous = useRef(index);

  useEffect(() => {
    const node = leaf.current;
    if (!node) return;
    const from = previous.current * width;
    const to = index * width;
    previous.current = index;
    if (from === to || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const turn = to > from ? -180 : 180;
    node.animate(
      [
        { transform: `translateX(${from}px) rotateY(0deg)`, filter: "brightness(1)" },
        {
          transform: `translateX(${(from + to) / 2}px) translateZ(14px) rotateY(${turn / 2}deg) scaleY(1.08)`,
          filter: "brightness(.82)",
          offset: 0.5,
        },
        { transform: `translateX(${to}px) rotateY(${turn}deg)`, filter: "brightness(1)" },
      ],
      { duration: 460, easing: "cubic-bezier(.45,.05,.25,1)" },
    );
  }, [index, width]);

  return (
    <div className={`leaf-tabs ${className}`}>
      <span
        className="leaf"
        ref={leaf}
        style={{ transform: `translateX(${index * width}px)`, width }}
        aria-hidden
      />
      {items.map((item, i) => (
        <button
          key={item}
          role="tab"
          aria-selected={i === index}
          style={{ width }}
          onClick={() => i !== index && onChange(i)}
        >
          {item}
        </button>
      ))}
    </div>
  );
}
