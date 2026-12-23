import { FC } from 'react';
import { clsx } from 'clsx';
import { PdfTile } from '@gitroom/react/helpers/pdf.frame';
import { MediaImage } from '@gitroom/react/helpers/media.image';
import { hasExtension } from '@gitroom/helpers/utils/has.extension';
export const VideoOrImage: FC<{
  src: string;
  autoplay: boolean;
  isContain?: boolean;
  imageClassName?: string;
  videoClassName?: string;
  // how wide it is on the page, in pixels: a picture is not loaded bigger
  width?: number;
}> = (props) => {
  const { src, autoplay, isContain, imageClassName, videoClassName, width } =
    props;
  if (hasExtension(src, 'mp4')) {
    return (
      <video
        src={src}
        autoPlay={autoplay}
        className={clsx('w-full h-full', videoClassName)}
        muted={true}
        loop={true}
      />
    );
  }
  if (hasExtension(src, 'pdf')) {
    return <PdfTile className="aspect-[4/3]" />;
  }
  const className = clsx(
    isContain ? 'object-contain' : 'object-cover',
    'w-full h-full',
    imageClassName
  );
  if (width) {
    return <MediaImage className={className} src={src} width={width} />;
  }
  return <img className={className} src={src} />;
};
