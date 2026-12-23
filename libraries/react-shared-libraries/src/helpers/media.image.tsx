'use client';

import { FC, useEffect, useState } from 'react';

// what Next makes, see imageSizes and deviceSizes of its images
const WIDTHS = [64, 128, 256, 384, 640, 828, 1200, 1920];

// The same picture in a smaller size, only for uploads of this server. A gif
// stays as it is, to keep moving
const resized = (path: string, width: number) => {
  const upload = /^(https?:\/\/[^/]+)?(\/uploads\/[^?#]+)$/.exec(path);
  if (
    !upload ||
    /\.gif$/i.test(path) ||
    (upload[1] &&
      typeof window !== 'undefined' &&
      upload[1] !== window.location.origin)
  ) {
    return '';
  }
  const size = WIDTHS.find((p) => p >= width) || WIDTHS[WIDTHS.length - 1];
  return `/_next/image?url=${encodeURIComponent(upload[2])}&w=${size}&q=75`;
};

// A picture of the media library, not loaded bigger than it is shown. width is
// how wide it is on the page, in pixels
export const MediaImage: FC<{
  src: string;
  width: number;
  alt?: string;
  className?: string;
  draggable?: boolean;
  onLoad?: (image: HTMLImageElement) => void;
}> = ({ src, width, onLoad, ...props }) => {
  // the picture itself when the small one can't be made
  const [failed, setFailed] = useState(false);
  // not there anymore, or not a picture
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    setFailed(false);
    setMissing(false);
  }, [src]);
  const small = failed ? '' : resized(src, width);
  if (missing) {
    return <span className={props.className} />;
  }
  return (
    <img
      alt=""
      loading="lazy"
      decoding="async"
      {...props}
      // before src, or the browser can start with the big one
      srcSet={small ? `${small} 1x, ${resized(src, width * 2)} 2x` : undefined}
      src={small || src}
      onLoad={(e) => onLoad?.(e.currentTarget)}
      onError={() => (small ? setFailed(true) : setMissing(true))}
    />
  );
};
