import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IMAGES } from '../../config/images';

// A framed photograph, with a labelled placeholder until the file exists.
export default function SiteImage({ slot, ratio, position, className = '', eager = false }) {
  const { t, i18n } = useTranslation();
  const image = IMAGES[slot];
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const alt = image.alt[i18n.language] ?? image.alt.en;

  return (
    <figure className={`photo ${className}`.trim()}>
      <div className="photo__frame" style={{ aspectRatio: ratio ?? image.ratio }}>
        {!loaded && (
          <div className="photo__placeholder" role="img" aria-label={alt}>
            <span>{t('photo.label')}</span>
            <strong>{image.src.replace('/assets/images/', '')}</strong>
            <small>{image.size} px</small>
          </div>
        )}
        {!failed && (
          <img
            src={image.src}
            alt={alt}
            loading={eager ? 'eager' : 'lazy'}
            style={{ objectPosition: position ?? image.position, opacity: loaded ? 1 : 0 }}
            onLoad={() => setLoaded(true)}
            onError={() => setFailed(true)}
          />
        )}
      </div>
      {loaded && image.credit && (
        <figcaption>
          <a href={image.credit.href} target="_blank" rel="noreferrer">
            {image.credit.text}
          </a>
        </figcaption>
      )}
    </figure>
  );
}
