import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  ArrowUpRight,
  ChevronRight,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  X,
  type LucideIcon,
} from 'lucide-react';
import { appConfig } from '@/configs/base';
import { cn } from '@/lib/utils';
import './admin-shell.css';

export type AdminNavItem = {
  id: string;
  label: string;
  to: string;
  icon: LucideIcon;
  count?: number;
};
type Props = {
  groups: { title: string; items: AdminNavItem[] }[];
  home: string;
  title: string;
  group: string;
  preview?: boolean;
  actions?: ReactNode;
  children: ReactNode;
};
export function AdminShell({ groups, home, title, group, preview, actions, children }: Props) {
  const [open, setOpen] = useState(false),
    [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, []);
  return (
    <div className={cn('ops-shell', collapsed && 'ops-shell-collapsed')}>
      <aside id="ops-navigation" className={cn('ops-sidebar', open && 'ops-sidebar-open')}>
        <div className="ops-brand">
          <Link
            to={home}
            className="ops-brand-link"
            aria-label="DTLX360 - Tổng quan"
            onClick={() => setOpen(false)}
          >
            <img src={appConfig.logoUrl} alt="" width={40} height={40} />
            <span>
              <strong>DTLX360</strong>
              <small>QUẢN LÝ ĐÀO TẠO</small>
            </span>
          </Link>
          <button
            type="button"
            className="ops-mobile-close"
            aria-label="Đóng menu"
            onClick={() => setOpen(false)}
          >
            <X size={20} />
          </button>
        </div>
        <div className="ops-nav-scroll">
          {groups.map((g) => (
            <nav key={g.title} aria-label={g.title} className="ops-nav-group">
              <p>{g.title}</p>
              {g.items.map((item) => (
                <NavLink
                  key={item.id}
                  to={item.to}
                  end
                  onClick={() => setOpen(false)}
                  title={item.label}
                  className={({ isActive }) => cn('ops-nav-link', isActive && 'ops-nav-active')}
                >
                  <item.icon size={18} strokeWidth={1.8} />
                  <span>{item.label}</span>
                  {!!item.count && <b className="ops-nav-count">{item.count}</b>}
                </NavLink>
              ))}
            </nav>
          ))}
        </div>
        <div className="ops-sidebar-bottom">
          <Link to="/" className="ops-public-link" title="Trang học viên">
            <ArrowUpRight size={18} />
            <span>Trang học viên</span>
          </Link>
          <div className="ops-side-caption">
            {preview ? 'Môi trường thử nghiệm' : 'Không gian quản trị'}
          </div>
        </div>
      </aside>
      {open && (
        <button
          type="button"
          className="ops-backdrop"
          aria-label="Đóng menu"
          onClick={() => setOpen(false)}
        />
      )}
      <div className="ops-workspace">
        <header className="ops-topbar">
          <div className="ops-top-left">
            <button
              type="button"
              className="ops-icon-button ops-mobile-toggle"
              aria-label="Mở menu"
              aria-expanded={open}
              aria-controls="ops-navigation"
              onClick={() => setOpen(true)}
            >
              <Menu size={21} />
            </button>
            <button
              type="button"
              className="ops-icon-button ops-collapse-toggle"
              aria-label={collapsed ? 'Mở rộng menu' : 'Thu gọn menu'}
              aria-expanded={!collapsed}
              aria-controls="ops-navigation"
              onClick={() => setCollapsed((v) => !v)}
            >
              {collapsed ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}
            </button>
            <nav aria-label="Đường dẫn" className="ops-breadcrumb">
              <span>{group}</span>
              <ChevronRight size={14} />
              <strong>{title}</strong>
            </nav>
          </div>
          <div className="ops-top-actions">
            {preview && (
              <span className="ops-preview-indicator">
                <i />
                Xem thử
              </span>
            )}
            {actions}
          </div>
        </header>
        <main className="ops-main">{children}</main>
      </div>
    </div>
  );
}
