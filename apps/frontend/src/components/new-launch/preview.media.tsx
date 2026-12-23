'use client';

import { FC } from 'react';
import clsx from 'clsx';
import { VideoOrImage } from '@gitroom/react/helpers/video.or.image';
import { useMediaDirectory } from '@gitroom/react/helpers/use.media.directory';

// The pictures of a post in a box of a fixed height: up to four, the last one
// tells how many more there are
export const PreviewMedia: FC<{
  images: { path: string }[];
  className?: string;
}> = ({ images, className }) => {
  const mediaDir = useMediaDirectory();
  const shown = images.slice(0, 4);
  return (
    <div
      className={clsx(
        'overflow-hidden grid gap-[2px]',
        shown.length > 1 && 'grid-cols-2',
        shown.length > 2 && 'grid-rows-2',
        className
      )}
    >
      {shown.map((image, index) => (
        <a
          key={`image_${index}`}
          className={clsx(
            'relative min-w-0 min-h-0',
            shown.length === 3 && !index && 'row-span-2'
          )}
          href={mediaDir.set(image.path)}
          target="_blank"
        >
          <VideoOrImage
            autoplay={true}
            src={mediaDir.set(image.path)}
            width={shown.length > 1 ? 280 : 560}
          />
          {index === 3 && images.length > 4 && (
            <div className="absolute inset-0 bg-black/50 text-white text-[24px] font-[600] flex justify-center items-center">
              +{images.length - 4}
            </div>
          )}
        </a>
      ))}
    </div>
  );
};

// What a network that needs a picture or a video shows before there is one
export const PreviewNoMedia: FC<{ text: string; className?: string }> = ({
  text,
  className,
}) => (
  <div
    className={clsx(
      'w-full aspect-[calc(16/9)] bg-newBgLineColor text-textItemBlur text-[13px] font-[500] flex flex-col gap-[8px] justify-center items-center',
      className
    )}
  >
    <svg
      width="28"
      height="28"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="4" width="18" height="16" rx="3" />
      <circle cx="8.5" cy="9.5" r="1.5" />
      <path d="m21 16-5-5L6 20" />
    </svg>
    {text}
  </div>
);
