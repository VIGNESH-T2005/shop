import { useState } from 'react';

export const FALLBACK_IMAGE = '/images/placeholder.svg';

/** Product photo with graceful fallback if the image is missing or fails to load. */
export function ProductImage({
  src,
  alt,
  className,
  priority = false,
}: {
  src?: string;
  alt: string;
  className?: string;
  priority?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const resolved = !src || failed ? FALLBACK_IMAGE : src;
  return (
    <img
      src={resolved}
      alt={alt}
      className={className}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      {...(priority ? ({ fetchpriority: 'high' } as Record<string, string>) : {})}
      onError={() => {
        if (!failed) setFailed(true);
      }}
    />
  );
}
