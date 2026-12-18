import type { CSSProperties } from "react";

/**
 * 03 · Odometer Stepper：每列 11 格（0–9 再补 0），单格 420ms，
 * cubic-bezier(.25,1.35,.45,1)。数字变化只动 transform，不重排布局。
 */
export function Odometer({
  value,
  style,
  className = "",
}: {
  value: number | string;
  style?: CSSProperties;
  className?: string;
}) {
  const chars = String(value).split("");
  return (
    <span className={`odo ${className}`} style={style} aria-label={String(value)}>
      {chars.map((char, index) =>
        /\d/.test(char) ? (
          <OdoDigit key={index} digit={Number(char)} />
        ) : (
          <span className="odo-sep" key={index}>
            {char}
          </span>
        ),
      )}
    </span>
  );
}

function OdoDigit({ digit }: { digit: number }) {
  return (
    <span className="odo-col" style={{ ["--d" as string]: digit }} aria-hidden>
      <span className="odo-track">
        {Array.from({ length: 11 }, (_, i) => (
          <span key={i}>{i % 10}</span>
        ))}
      </span>
    </span>
  );
}
