import { motion, useReducedMotion } from 'framer-motion';
import { useEffect, useRef, type ReactNode } from 'react';

export interface ManageAction {
  label: string;
  icon?: ReactNode;
  /** 解释这一项为什么不能点，或者点了会怎样 */
  hint?: string;
  tone?: 'danger';
  disabled?: boolean;
  onSelect: () => void;
}

/**
 * 贴着某个座位或名牌弹出的小菜单，房主用它管理别人。
 * 要放在 position: relative 的 .manage-anchor 里，和触发它的按钮做兄弟；
 * 点菜单以外的地方、按 Esc、选中一项都会关掉。
 */
export function ManageMenu({
  label,
  heading,
  tag,
  side = 'below',
  align = 'center',
  actions,
  onClose,
}: {
  /** 读屏用的菜单名 */
  label: string;
  heading: ReactNode;
  /** 标题右边的小字（机器人、掉线……） */
  tag?: string;
  /** 菜单出现在触发按钮的上方还是下方 */
  side?: 'above' | 'below';
  /** 和触发按钮的哪一侧对齐，靠屏幕边缘的座位要往里收 */
  align?: 'start' | 'center' | 'end';
  actions: ManageAction[];
  onClose: () => void;
}) {
  const menu = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const reduced = useReducedMotion();

  useEffect(() => {
    const element = menu.current;
    const opener = document.activeElement;
    const items = () => [...(element?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? [])];
    (items()[0] ?? element)?.focus({ preventScroll: true });

    const onPointer = (event: PointerEvent) => {
      // 触发按钮自己负责开关，这里只管「点到外面」
      if (!element?.parentElement?.contains(event.target as Node)) close.current();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        close.current();
        if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
        return;
      }
      if (event.key === 'Tab') return close.current();
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      const list = items();
      if (!list.length) return;
      event.preventDefault();
      const at = list.indexOf(document.activeElement as HTMLButtonElement);
      list[(at + (event.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length]!.focus();
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  const lift = side === 'above' ? 6 : -6;
  return (
    <motion.div
      ref={menu}
      className="manage-menu"
      data-side={side}
      data-align={align}
      role="menu"
      aria-label={label}
      tabIndex={-1}
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: lift, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={reduced ? { opacity: 0 } : { opacity: 0, y: lift, scale: 0.96 }}
      transition={{ duration: 0.14, ease: [0.2, 0.7, 0.2, 1] }}
    >
      <div className="manage-menu-head">
        <strong>{heading}</strong>
        {tag && <span>{tag}</span>}
      </div>
      {actions.map((action) => (
        <button
          key={action.label}
          type="button"
          role="menuitem"
          className={`manage-menu-item${action.tone === 'danger' ? ' is-danger' : ''}`}
          disabled={action.disabled}
          onClick={() => {
            onClose();
            action.onSelect();
          }}
        >
          {action.icon && <span className="manage-menu-icon" aria-hidden="true">{action.icon}</span>}
          <span className="manage-menu-text">
            {action.label}
            {action.hint && <small>{action.hint}</small>}
          </span>
        </button>
      ))}
    </motion.div>
  );
}

const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

/** 一只眼睛：观战 */
export function EyeIcon() {
  return (
    <svg viewBox="0 0 20 20" width="1em" height="1em" aria-hidden="true" {...stroke}>
      <path d="M1.8 10S4.8 4.6 10 4.6 18.2 10 18.2 10 15.2 15.4 10 15.4 1.8 10 1.8 10Z" />
      <circle cx="10" cy="10" r="2.4" />
    </svg>
  );
}

/** 走出门：请出房间、移除机器人 */
export function ExitIcon() {
  return (
    <svg viewBox="0 0 20 20" width="1em" height="1em" aria-hidden="true" {...stroke}>
      <path d="M8 3.5H4.5v13H8" />
      <path d="M8.5 10h8" />
      <path d="m13.5 6.8 3.2 3.2-3.2 3.2" />
    </svg>
  );
}
