import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

const base = (props: IconProps): IconProps => ({
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.4,
  strokeLinecap: "square",
  strokeLinejoin: "miter",
  ...props,
});

export const IconOverview = (props: IconProps) => (
  <svg {...base(props)}>
    <rect x="3.5" y="3.5" width="7" height="7" />
    <rect x="13.5" y="3.5" width="7" height="7" />
    <rect x="3.5" y="13.5" width="7" height="7" />
    <path d="M17 13.5v7M13.5 17h7" />
  </svg>
);

export const IconLibrary = (props: IconProps) => (
  <svg {...base(props)}>
    <path d="M5 3.5h11l3 3v14H5z" />
    <path d="M16 3.5v3h3M8.5 10h7M8.5 13.5h7M8.5 17h4" />
  </svg>
);

export const IconReview = (props: IconProps) => (
  <svg {...base(props)}>
    <path d="M3.5 5.5h7v14h-7zM13.5 5.5h7v9h-7z" />
    <path d="M5.5 9h3M5.5 12h3M15.5 9h3" />
  </svg>
);

export const IconSystem = (props: IconProps) => (
  <svg {...base(props)}>
    <path d="M4 7h16M4 12h16M4 17h16" />
    <rect x="8" y="5" width="3" height="4" fill="currentColor" stroke="none" />
    <rect x="15" y="10" width="3" height="4" fill="currentColor" stroke="none" />
    <rect x="6" y="15" width="3" height="4" fill="currentColor" stroke="none" />
  </svg>
);

export const IconSearch = (props: IconProps) => (
  <svg {...base(props)}>
    <circle cx="10.5" cy="10.5" r="6" />
    <path d="M15 15l5.5 5.5" />
  </svg>
);

export const IconClose = (props: IconProps) => (
  <svg {...base(props)}>
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);

export const IconPlus = (props: IconProps) => (
  <svg {...base(props)}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export const IconMin = (props: IconProps) => (
  <svg {...base(props)} strokeWidth={1.2}>
    <path d="M5 12h14" />
  </svg>
);

export const IconMax = (props: IconProps) => (
  <svg {...base(props)} strokeWidth={1.2}>
    <rect x="5.5" y="5.5" width="13" height="13" />
  </svg>
);

export const IconArrow = (props: IconProps) => (
  <svg {...base(props)}>
    <path d="M5 12h13M13 7l5 5-5 5" />
  </svg>
);

export const IconEdit = (props: IconProps) => (
  <svg {...base(props)}>
    <path d="M15.5 4.5l4 4L8 20H4v-4z" />
    <path d="M13 7l4 4" />
  </svg>
);

export const IconTrash = (props: IconProps) => (
  <svg {...base(props)}>
    <path d="M4.5 6.5h15M9 6.5V4h6v2.5M6.5 6.5L7.5 20h9l1-13.5" />
  </svg>
);

export const IconDownload = (props: IconProps) => (
  <svg {...base(props)}>
    <path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14" />
  </svg>
);

export const IconDiff = (props: IconProps) => (
  <svg {...base(props)}>
    <path d="M7 4v16M17 4v16M3.5 8h7M13.5 16h7" />
  </svg>
);

export const IconFolder = (props: IconProps) => (
  <svg {...base(props)}>
    <path d="M3 6.5h6l2 2.5h10v10.5H3z" />
  </svg>
);

export const IconFile = (props: IconProps) => (
  <svg {...base(props)}>
    <path d="M6 3h8l4 4v14H6z" />
    <path d="M14 3v4h4" />
    <path d="M9 12h6M9 15.5h6M9 8.5h2" />
  </svg>
);

export const IconChevron = (props: IconProps) => (
  <svg {...base(props)}>
    <path d="M9 5l7 7-7 7" />
  </svg>
);

export const IconRefresh = (props: IconProps) => (
  <svg {...base(props)}>
    <path d="M20 12a8 8 0 1 1-2.6-5.9M20 4v5h-5" />
  </svg>
);

export const IconCopy = (props: IconProps) => (
  <svg {...base(props)}>
    <rect x="8.5" y="8.5" width="11.5" height="11.5" />
    <path d="M15.5 8.5V4H4v11.5h4.5" />
  </svg>
);

export const IconFolderOpen = (props: IconProps) => (
  <svg {...base(props)}>
    <path d="M3 7.5h6l2 2.5h10v9.5H3z" />
    <path d="M3 10h18l-1.5 9.5H1.5z" />
  </svg>
);

export const IconStar = (props: IconProps) => (
  <svg {...base(props)}>
    <path d="M12 3.5l2.6 5.6 6 .8-4.4 4.2 1.1 6-5.3-3-5.3 3 1.1-6L3.4 9.9l6-.8z" />
  </svg>
);

export const IconCommand = (props: IconProps) => (
  <svg {...base(props)}>
    <path d="M8.5 8.5V6a2.5 2.5 0 1 0-2.5 2.5zM15.5 8.5H18A2.5 2.5 0 1 0 15.5 6zM8.5 15.5H6A2.5 2.5 0 1 0 8.5 18zM15.5 15.5V18a2.5 2.5 0 1 0 2.5-2.5z" />
    <rect x="8.5" y="8.5" width="7" height="7" />
  </svg>
);

export const IconFocus = (props: IconProps) => (
  <svg {...base(props)}>
    <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
  </svg>
);

export const IconCloseSmall = (props: IconProps) => (
  <svg {...base(props)}>
    <path d="M7 7l10 10M17 7L7 17" />
  </svg>
);

/** 并排对比：两个竖向窗格，中间一条缝 */
export const IconSplit = (props: IconProps) => (
  <svg {...base(props)}>
    <path d="M3.5 4.5h17v15h-17zM12 4.5v15" />
  </svg>
);

/** 镜像：两个错开的方框 */
export const IconMirror = (props: IconProps) => (
  <svg {...base(props)}>
    <path d="M3.5 7.5h11v13h-11zM9.5 3.5h11v13" />
  </svg>
);
