import { Suspense, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Logo from './Logo';
import SiteFooter from './SiteFooter';
import { DemoNotice, LanguageSwitcher, ThemeToggle } from './Controls';
import { Loading } from '../common/Feedback';
import { useAuth } from '../../contexts/AuthContext';
import { HOME_FOR_ROLE } from '../../utils/constants';
import { NAVIGATION } from './navigation';

function useMenu() {
  const [open, setOpen] = useState(false);
  const { pathname, hash } = useLocation();
  useEffect(() => {
    setOpen(false);
    if (!hash) window.scrollTo(0, 0);
  }, [pathname, hash]);
  return [open, setOpen];
}

const Links = ({ items }) => {
  const { t } = useTranslation();
  return items.map((item) => (
    <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => (isActive ? 'is-active' : '')}>
      {t(item.label)}
    </NavLink>
  ));
};

function LogoutButton() {
  const { t } = useTranslation();
  const { logout } = useAuth();
  const navigate = useNavigate();
  return (
    <button
      type="button"
      className="link-btn logout"
      onClick={async () => {
        navigate('/');
        await logout();
      }}
    >
      {t('common.logout')}
    </button>
  );
}

function Header({ area, items, open, setOpen }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  return (
    <header className="masthead">
      <div className="wrap masthead__row">
        <Link to={area ? HOME_FOR_ROLE[area] : '/'} className="masthead__brand" aria-label={t('brand.name')}>
          <Logo />
        </Link>
        <nav id="site-nav" className={`masthead__nav ${open ? 'is-open' : ''}`} aria-label={t('nav.main')}>
          {items && <Links items={items} />}
          <span className="masthead__account">
            {area ? (
              <LogoutButton />
            ) : user ? (
              <Link to={HOME_FOR_ROLE[user.role]}>{t('common.myDashboard')}</Link>
            ) : (
              <>
                <NavLink to="/login">{t('nav.login')}</NavLink>
                <NavLink to="/register">{t('nav.register')}</NavLink>
              </>
            )}
          </span>
        </nav>
        <LanguageSwitcher />
        <ThemeToggle />
        <button type="button" className="masthead__menu" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="site-nav">
          {open ? t('common.close') : t('common.menu')}
        </button>
      </div>
    </header>
  );
}

function Shell({ header, children, footer }) {
  const { t } = useTranslation();
  return (
    <div className="site">
      <a className="skip-link" href="#content">
        {t('common.skip')}
      </a>
      <DemoNotice />
      {header}
      <main id="content" className="site__main">
        <Suspense fallback={<div className="wrap page"><Loading /></div>}>{children}</Suspense>
      </main>
      {footer}
    </div>
  );
}

export function PublicLayout() {
  const [open, setOpen] = useMenu();
  return (
    <Shell header={<Header items={NAVIGATION.public} open={open} setOpen={setOpen} />} footer={<SiteFooter />}>
      <Outlet />
    </Shell>
  );
}

// Customer and collector areas: a header with their own navigation only.
export function RoleLayout({ area }) {
  const [open, setOpen] = useMenu();
  const { t } = useTranslation();
  const { user } = useAuth();
  return (
    <Shell header={<Header area={area} items={NAVIGATION[area]} open={open} setOpen={setOpen} />}>
      <p className="wrap area-line">
        {t(`nav.${area}Area`)} · {user.full_name}
      </p>
      <Outlet />
    </Shell>
  );
}

// Admin: a compact sidebar, for information-dense work.
export function AdminLayout() {
  const [open, setOpen] = useMenu();
  const { t } = useTranslation();
  const { user } = useAuth();
  return (
    <Shell header={<Header area="admin" open={open} setOpen={setOpen} />}>
      <div className="admin">
        <aside className={`admin__side ${open ? 'is-open' : ''}`}>
          <p>
            {t('nav.adminArea')}
            <small>{user.full_name}</small>
          </p>
          <nav aria-label={t('nav.adminArea')}>
            <Links items={NAVIGATION.admin} />
          </nav>
        </aside>
        <div className="admin__body">
          <Outlet />
        </div>
      </div>
    </Shell>
  );
}
