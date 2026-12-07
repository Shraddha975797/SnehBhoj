import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import SiteImage from '../../components/common/SiteImage';

const STAGES = ['s1', 's2', 's3', 's4'];
const FEATURES = ['customer', 'admin', 'collector', 'map', 'compare', 'deadline'];
const STEPS = ['group', 'allocate', 'measure', 'order', 'trace', 'check'];

function Stages() {
  const { t } = useTranslation();
  return (
    <ol className="stages">
      {STAGES.map((s) => (
        <li key={s}>
          <h3>{t(`how.${s}t`)}</h3>
          <p>{t(`how.${s}`)}</p>
        </li>
      ))}
    </ol>
  );
}

function FeatureList() {
  const { t } = useTranslation();
  return (
    <dl>
      {FEATURES.map((f) => (
        <div key={f}>
          <dt>{t(`features.${f}T`)}</dt>
          <dd>{t(`features.${f}`)}</dd>
        </div>
      ))}
    </dl>
  );
}

function Process() {
  const { t } = useTranslation();
  return (
    <section className="process">
      <div className="wrap">
        <h2>{t('home.processTitle')}</h2>
        <p>{t('home.processIntro')}</p>
        <div className="table-wrap">
          <table className="process__table">
            <thead>
              <tr>
                <th scope="col">{t('process.step')}</th>
                <th scope="col">{t('process.method')}</th>
                <th scope="col">{t('process.what')}</th>
              </tr>
            </thead>
            <tbody>
              {STEPS.map((s) => (
                <tr key={s}>
                  <th scope="row">{t(`process.${s}`)}</th>
                  <td>{t(`process.${s}M`)}</td>
                  <td>{t(`process.${s}T`)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

function Join() {
  const { t } = useTranslation();
  return (
    <section className="wrap join">
      <h2>{t('home.joinTitle')}</h2>
      <p>{t('home.joinText')}</p>
      <div className="hero__actions">
        <Link className="btn btn--primary btn--lg" to="/register">
          {t('home.joinCustomer')}
        </Link>
        <Link className="btn btn--secondary btn--lg" to="/register?role=collector">
          {t('home.joinCollector')}
        </Link>
      </div>
    </section>
  );
}

export function Home() {
  const { t } = useTranslation();
  return (
    <>
      <section className="hero">
        <SiteImage slot="hero" className="hero__photo" eager />
        <div className="wrap hero__wrap">
          <div className="hero__text">
            <h1>{t('home.headline')}</h1>
            <p>{t('home.lead')}</p>
            <div className="hero__actions">
              <Link className="btn btn--primary btn--lg" to="/register">
                {t('home.cta')}
              </Link>
              <Link className="text-link" to="/how-it-works">
                {t('home.ctaLink')}
              </Link>
            </div>
          </div>
        </div>
      </section>
      <section className="wrap feature-split">
        <div>
          <h2>{t('home.problemTitle')}</h2>
          <p className="standfirst">{t('home.standfirst')}</p>
          <p>{t('home.problem1')}</p>
          <p>{t('home.problem2')}</p>
        </div>
        <SiteImage slot="problem" />
      </section>
      <section className="band">
        <div className="wrap feature-split feature-split--reverse">
          <SiteImage slot="journey" />
          <div>
            <h2>{t('home.howTitle')}</h2>
            <p>{t('home.howIntro')}</p>
            <Stages />
          </div>
        </div>
      </section>
      <section className="wrap features">
        <header>
          <h2>{t('home.featuresTitle')}</h2>
          <p>{t('home.featuresIntro')}</p>
        </header>
        <FeatureList />
      </section>
      <Process />
      <section className="wrap about">
        <div className="about__photos">
          <SiteImage slot="food" />
          <SiteImage slot="about" />
        </div>
        <div className="about__text">
          <h2>{t('about.title')}</h2>
          <p>{t('about.name')}</p>
          <p>{t('about.project')}</p>
          <Link className="btn btn--secondary btn--md" to="/about">
            {t('nav.about')}
          </Link>
        </div>
      </section>
      <Join />
    </>
  );
}

export function About() {
  const { t } = useTranslation();
  return (
    <>
      <section className="wrap feature-split">
        <div>
          <h1>{t('about.title')}</h1>
          <p className="standfirst">{t('about.name')}</p>
          <p>{t('about.project')}</p>
          <p>{t('about.context')}</p>
          <p>{t('home.standfirst')}</p>
        </div>
        <SiteImage slot="about" ratio="4 / 5" />
      </section>
      <Join />
    </>
  );
}

export function HowItWorks() {
  const { t } = useTranslation();
  return (
    <>
      <section className="wrap feature-split">
        <div>
          <h1>{t('home.howTitle')}</h1>
          <p className="standfirst">{t('home.howIntro')}</p>
          <Stages />
        </div>
        <SiteImage slot="journey" />
      </section>
      <Process />
      <Join />
    </>
  );
}

export function Features() {
  const { t } = useTranslation();
  return (
    <>
      <section className="wrap features">
        <header>
          <h1>{t('home.featuresTitle')}</h1>
          <p>{t('home.featuresIntro')}</p>
        </header>
        <FeatureList />
      </section>
      <div className="wrap">
        <SiteImage slot="food" ratio="21 / 9" />
      </div>
      <Join />
    </>
  );
}
