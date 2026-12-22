import { useEffect, useState } from 'react';
import { mediaService } from '../services/mediaService';

export default function SecureImage({ mediaId, alt, className = 'secure-thumb' }) {
  const [src, setSrc] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrl = null;
    if (!mediaId) return undefined;

    mediaService
      .fetchBlobUrl(mediaId)
      .then((url) => {
        objectUrl = url;
        if (active) setSrc(url);
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [mediaId]);

  if (failed || !src) {
    return <div className={`${className} secure-thumb-placeholder`}>{failed ? 'Unavailable' : 'Loading...'}</div>;
  }

  return <img src={src} alt={alt} className={className} />;
}
