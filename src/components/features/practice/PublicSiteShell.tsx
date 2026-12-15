import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  BookOpen,
  ChartNoAxesColumnIncreasing,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  GraduationCap,
  IdCard,
  LayoutGrid,
  LibraryBig,
  Lightbulb,
  LogIn,
  LogOut,
  Menu,
  Route,
  Settings2,
  UserRound,
  X,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { appRoutes } from '@/configs/app-routes';
import { appConfig } from '@/configs/base';
import { cn } from '@/lib/utils';
import { defaultHomePathForRole } from '@/auth/permissions';
import { useAuthStore } from '@/stores/auth';
import { useLogout } from '@/hooks/use-auth';
import type { Profile } from './learner-storage';
import type { License } from './v16j-domain';
import './practice.css';

export type PracticeNavMode =
  | 'home'
  | 'study'
  | 'exam'
  | 'practical'
  | 'licenses'
  | 'subjects'
  | 'tips'
  | 'history';

export const PUBLIC_NAV_ITEMS = [
  { id: 'home', label: 'Trang chủ', icon: LayoutGrid },
  { id: 'study', label: 'Lý thuyết', icon: BookOpen },
  { id: 'exam', label: 'Thi thử', icon: ClipboardList },
  { id: 'practical', label: 'Thực hành', icon: Route },
  { id: 'licenses', label: 'Hạng GPLX', icon: IdCard },
  { id: 'subjects', label: 'Hướng dẫn môn học', icon: LibraryBig },
  { id: 'tips', label: 'Mẹo học', icon: Lightbulb },
  { id: 'history', label: 'Tiến độ', icon: ChartNoAxesColumnIncreasing },
] as const;

interface PublicSiteShellProps {
  activeMode: PracticeNavMode | 'admissions';
  running?: boolean;
  profile: Profile;
  defaultKind?: License;
  onEnterProfile: (p: Profile) => void;
  onLogoutProfile: () => void;
  onNavigateMode: (mode: PracticeNavMode) => void;
  onResetAdmissions?: () => void;
  dataSupportSlot?: ReactNode;
  shellClassName?: string;
  mainClassName?: string;
  children: ReactNode;
}

export function PublicSiteShell({
  activeMode,
  running = false,
  profile,
  onLogoutProfile,
  onNavigateMode,
  onResetAdmissions,
  dataSupportSlot,
  shellClassName,
  mainClassName,
  children,
}: PublicSiteShellProps) {
  const navigate = useNavigate();
  const learningEnabled = appConfig.publicLearning;
  const guest = !learningEnabled || !profile.phone;
  const authStatus = useAuthStore((state) => state.status);
  const user = useAuthStore((state) => state.user);
  const authenticated = authStatus === 'authenticated' && user !== null;
  const workspacePath = user?.must_change_pwd
    ? appRoutes.changePassword
    : defaultHomePathForRole(user?.role);
  const logout = useLogout();
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [sessionLogoutOpen, setSessionLogoutOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [moreMenu, setMoreMenu] = useState(false);

  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileMenu(false);
        setMoreMenu(false);
        setAccountOpen(false);
      }
    };
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !accountRef.current?.contains(event.target)) {
        setAccountOpen(false);
      }
    };
    window.addEventListener('keydown', close);
    document.addEventListener('pointerdown', closeOutside);
    return () => {
      window.removeEventListener('keydown', close);
      document.removeEventListener('pointerdown', closeOutside);
    };
  }, []);

  function handleNavigateMode(next: PracticeNavMode) {
    if (running && next !== 'exam') return;
    setMobileMenu(false);
    setMoreMenu(false);
    setAccountOpen(false);
    onNavigateMode(next);
  }

  function handleNavigateAdmissions() {
    if (running) return;
    setMobileMenu(false);
    setMoreMenu(false);
    setAccountOpen(false);
    if (activeMode === 'admissions') {
      onResetAdmissions?.();
    }
    navigate(appRoutes.admissions);
  }

  return (
    <div className={cn('practice-shell public-learning', shellClassName)}>
      <header className="site-header">
        <div className="site-header-inner">
          <button
            type="button"
            className="site-brand"
            disabled={running}
            onClick={() => handleNavigateMode('home')}
            aria-label="DTLX360 - Trang chủ"
          >
            <span className="site-brand-mark site-brand-logo">
              <img src={appConfig.logoUrl} alt="" width={48} height={48} />
            </span>
            <span>
              <strong>
                DTLX<span>360</span>
              </strong>
              <small>{learningEnabled ? 'HỌC LÁI XE TRỰC TUYẾN' : 'ĐÀO TẠO LÁI XE'}</small>
            </span>
          </button>

          <nav className="site-nav" aria-label="Điều hướng chính">
            {PUBLIC_NAV_ITEMS.filter((n) =>
              n.id === 'home' || (learningEnabled && ['study', 'exam', 'practical', 'licenses'].includes(n.id)),
            ).map((n) => (
              <button
                key={n.id}
                type="button"
                disabled={running && n.id !== 'exam'}
                aria-current={activeMode === n.id ? 'page' : undefined}
                onClick={() => handleNavigateMode(n.id)}
              >
                {n.label}
              </button>
            ))}
            {learningEnabled && <div className="site-more">
              <button
                type="button"
                disabled={running}
                aria-expanded={moreMenu}
                onClick={() => setMoreMenu((v) => !v)}
                className={cn(
                  ['subjects', 'tips', 'history'].includes(activeMode) && 'is-selected',
                )}
              >
                Tài liệu <ChevronDown size={15} />
              </button>
              {moreMenu && (
                <div className="site-more-menu">
                  {PUBLIC_NAV_ITEMS.filter((n) =>
                    ['subjects', 'tips', 'history'].includes(n.id),
                  ).map((n) => (
                    <button key={n.id} type="button" onClick={() => handleNavigateMode(n.id)}>
                      <n.icon size={18} />
                      {n.label}
                    </button>
                  ))}
                </div>
              )}
            </div>}
            <button
              type="button"
              disabled={running}
              aria-current={activeMode === 'admissions' ? 'page' : undefined}
              onClick={handleNavigateAdmissions}
            >
              Tuyển sinh
            </button>
          </nav>

          <div className="site-account">
            {authenticated ? (
              <div className="site-account-control" ref={accountRef}>
                <button
                  type="button"
                  className="site-login"
                  disabled={running || loggingOut}
                  aria-expanded={accountOpen}
                  aria-label="Tài khoản"
                  onClick={() => {
                    setMobileMenu(false);
                    setMoreMenu(false);
                    setAccountOpen((open) => !open);
                  }}
                >
                  <UserRound size={17} />
                  <span>Tài khoản</span>
                  <ChevronDown size={14} />
                </button>
                {accountOpen && !running && (
                  <div className="site-more-menu site-account-menu">
                    <div className="site-account-details">
                      <strong>{user?.full_name || user?.username || 'Tài khoản hệ thống'}</strong>
                      {user?.username && user.full_name && <small>{user.username}</small>}
                    </div>
                    <button type="button" onClick={() => {
                      setAccountOpen(false);
                      navigate(workspacePath);
                    }}>
                      <LayoutGrid size={18} />
                      {user?.must_change_pwd ? 'Đổi mật khẩu' : 'Vào hệ thống'}
                    </button>
                    <button type="button" onClick={() => {
                      setAccountOpen(false);
                      setSessionLogoutOpen(true);
                    }}>
                      <LogOut size={18} />
                      Đăng xuất
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <>
                <span className="site-account-name">{!guest && profile.name}</span>
                <button
                  type="button"
                  className="site-login"
                  disabled={running || authStatus === 'initializing'}
                  onClick={() => {
                    setMobileMenu(false);
                    setMoreMenu(false);
                    if (guest) navigate(appRoutes.login);
                    else setLogoutOpen(true);
                  }}
                >
                  {guest ? <LogIn size={17} /> : <LogOut size={17} />}
                  <span>{authStatus === 'initializing' ? 'Đang kiểm tra' : guest ? 'Đăng nhập' : 'Đăng xuất'}</span>
                </button>
              </>
            )}
            <button
              type="button"
              className="site-menu-toggle"
              aria-label={mobileMenu ? 'Đóng menu' : 'Mở menu'}
              aria-expanded={mobileMenu}
              onClick={() => setMobileMenu((v) => !v)}
            >
              {mobileMenu ? <X size={23} /> : <Menu size={23} />}
            </button>
          </div>
        </div>

        {mobileMenu && (
          <nav className="site-mobile-menu" aria-label="Điều hướng trên điện thoại">
            {PUBLIC_NAV_ITEMS.filter((n) => learningEnabled || n.id === 'home').map((n) => (
              <button
                key={n.id}
                type="button"
                disabled={running && n.id !== 'exam'}
                aria-current={activeMode === n.id ? 'page' : undefined}
                onClick={() => handleNavigateMode(n.id)}
              >
                <n.icon size={19} />
                {n.label}
                <ChevronRight size={16} />
              </button>
            ))}
            <button
              type="button"
              disabled={running}
              aria-current={activeMode === 'admissions' ? 'page' : undefined}
              onClick={handleNavigateAdmissions}
            >
              <GraduationCap size={19} />
              Tuyển sinh
              <ChevronRight size={16} />
            </button>
          </nav>
        )}
      </header>

      <main className={cn('site-main', mainClassName)}>{children}</main>

      <footer className="site-footer">
        <div className={cn('site-footer-inner', !learningEnabled && 'site-footer-admissions')}>
          <div className="site-footer-brand">
            <div className="site-footer-wordmark">
              <img src={appConfig.logoUrl} alt="" width={52} height={52} />
              <strong>DTLX360</strong>
            </div>
            {learningEnabled ? (
              <>
                <p>Ôn tập lý thuyết, thi thử và thực hành lái xe.</p>
                <small>Tiến độ bộ 600 câu được lưu trên trình duyệt này.</small>
              </>
            ) : <p>Cổng đăng ký tuyển sinh và tra cứu hồ sơ học lái xe trực tuyến.</p>}
          </div>

          {learningEnabled && <div className="site-footer-links">
            <strong>Học tập</strong>
            {PUBLIC_NAV_ITEMS.filter((n) =>
              ['study', 'exam', 'practical', 'history'].includes(n.id),
            ).map((n) => (
              <button
                key={n.id}
                type="button"
                disabled={running && n.id !== 'exam'}
                onClick={() => handleNavigateMode(n.id)}
              >
                {n.label}
              </button>
            ))}
          </div>}

          <div className="site-footer-links">
            <strong>{learningEnabled ? 'Tài liệu' : 'Tuyển sinh'}</strong>
            {learningEnabled && PUBLIC_NAV_ITEMS.filter((n) => ['licenses', 'subjects', 'tips'].includes(n.id)).map(
              (n) => (
                <button
                  key={n.id}
                  type="button"
                  disabled={running}
                  onClick={() => handleNavigateMode(n.id)}
                >
                  {n.label}
                </button>
              ),
            )}
            {!running && <Link to={appRoutes.admissions}>Đăng ký tuyển sinh</Link>}
            {!running && <Link to={appRoutes.admissionsLookup}>Tra cứu hồ sơ</Link>}
            {!running && authStatus !== 'initializing' && (
              <Link to={authenticated ? workspacePath : appRoutes.login}>
                {authenticated ? 'Vào hệ thống' : 'Đăng nhập hệ thống'}
              </Link>
            )}
          </div>

          {learningEnabled && <div className="site-footer-links">
            <strong>Hỗ trợ dữ liệu</strong>
            {dataSupportSlot ?? (
              <details>
                <summary className="flex cursor-pointer list-none items-center gap-1.5">
                  <Settings2 size={16} />
                  Ngân hàng câu hỏi
                </summary>
                <div className="mt-2 space-y-2 rounded-lg border border-white/20 p-3">
                  <p>600 câu · 60 điểm liệt</p>
                  <button
                    type="button"
                    className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    onClick={() => handleNavigateMode('study')}
                  >
                    Mở bộ câu hỏi
                  </button>
                </div>
              </details>
            )}
            {!running && !guest && (
              <button type="button" onClick={() => setLogoutOpen(true)}>
                Đổi học viên
              </button>
            )}
          </div>}
        </div>
        <div className="site-footer-bottom">DTLX360 · {learningEnabled ? 'Nền tảng học lái xe' : 'Cổng tuyển sinh trực tuyến'}</div>
      </footer>

      <ConfirmDialog
        open={sessionLogoutOpen && authenticated && !running}
        onOpenChange={setSessionLogoutOpen}
        title="Đăng xuất khỏi hệ thống?"
        description={learningEnabled ? 'Phiên đăng nhập hệ thống sẽ kết thúc. Tiến độ ôn thi lưu trên trình duyệt vẫn được giữ nguyên.' : 'Phiên đăng nhập hệ thống sẽ kết thúc.'}
        confirmLabel="Đăng xuất"
        pending={loggingOut}
        onConfirm={() => {
          if (loggingOut) return;
          setLoggingOut(true);
          void logout().finally(() => {
            setLoggingOut(false);
            setSessionLogoutOpen(false);
          });
        }}
      />
      <ConfirmDialog
        open={learningEnabled && logoutOpen && !running}
        onOpenChange={setLogoutOpen}
        title="Về chế độ khách?"
        description="Tiến độ của hồ sơ học viên vẫn được giữ trên trình duyệt này. Bạn sẽ tiếp tục với tiến độ riêng của khách."
        onConfirm={() => {
          setLogoutOpen(false);
          onLogoutProfile();
        }}
      />
    </div>
  );
}