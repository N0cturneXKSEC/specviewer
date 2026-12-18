import { stripPrefix } from "../lib/discover";
import { IconCloseSmall } from "./Icons";

export interface OpenTab {
  rel: string;
  title: string;
}

/** 文档标签条：单击切换，× 关闭，中键关闭 */
export function TabBar({
  tabs,
  activeRel,
  onPick,
  onClose,
}: {
  tabs: OpenTab[];
  activeRel: string | null;
  onPick: (rel: string) => void;
  onClose: (rel: string) => void;
}) {
  if (tabs.length === 0) return null;

  return (
    <div className="tabbar" role="tablist" aria-label="已打开的文档">
      {tabs.map((tab) => {
        const name = stripPrefix(tab.rel.split("/").pop() ?? tab.rel);
        return (
          <div
            key={tab.rel}
            className="tab"
            role="tab"
            aria-selected={tab.rel === activeRel}
            data-active={tab.rel === activeRel ? "1" : "0"}
            onClick={() => onPick(tab.rel)}
            onAuxClick={(event) => {
              if (event.button === 1) onClose(tab.rel);
            }}
            title={tab.rel}
          >
            <span className="tab-name">{name || tab.title}</span>
            <button
              className="tab-close"
              onClick={(event) => {
                event.stopPropagation();
                onClose(tab.rel);
              }}
              aria-label={`关闭 ${name}`}
            >
              <IconCloseSmall width={9} height={9} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
