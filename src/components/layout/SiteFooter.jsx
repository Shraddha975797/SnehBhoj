import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Logo from './Logo';
import SiteImage from '../common/SiteImage';
import { NAVIGATION } from './navigation';

export default function SiteFooter() {
  const { t } = useTranslation();
  const links = [...NAVIGATION.public, { to: '/login', label: 'nav.login' }, { to: '/register', label: 'nav.register' }];
  return (
    <footer className="colophon">
      <SiteImage slot="footer" className="colophon__photo" />
      <div className="wrap colophon__grid">
        <div>
          <Logo />
          <p>{t('footer.about')}</p>
          <p className="colophon__tagline">{t('brand.tagline')}</p>
        </div>
        <nav aria-label={t('nav.footer')}>
          <h2>{t('footer.pages')}</h2>
          <ul>
            {links.map((item) => (
              <li key={item.to}>
                <Link to={item.to}>{t(item.label)}</Link>
              </li>
            ))}
          </ul>
        </nav>
        <div>
          <h2>{t('footer.project')}</h2>
          <p>{t('footer.course')}</p>
          <p>{t('footer.stack')}</p>
          <p>
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
              {t('footer.mapData')}
            </a>
          </p>
        </div>
      </div>
      <div className="wrap colophon__base">
        <span>
          © {new Date().getFullYear()} {t('brand.name')}
        </span>
        <span>{t('footer.disclaimer')}</span>
      </div>
    </footer>
  );
}
