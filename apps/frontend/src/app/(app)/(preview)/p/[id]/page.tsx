import { internalFetch } from '@gitroom/helpers/utils/internal.fetch';
import { sanitizePostContent } from '@gitroom/helpers/utils/sanitize.post.content';
export const dynamic = 'force-dynamic';
import { Metadata } from 'next';
import { isGeneralServerSide } from '@gitroom/helpers/utils/is.general.server.side';
import SafeImage from '@gitroom/react/helpers/safe.image';
import { PlatformIcon } from '@gitroom/frontend/components/ui/platform.icon.component';
import Link from 'next/link';
import { CommentsComponents } from '@gitroom/frontend/components/preview/comments.components';
import { PreviewCommentsProvider } from '@gitroom/frontend/components/preview/preview.comments.context';
import { PostContentClient } from '@gitroom/frontend/components/preview/post.content.client';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import { VideoOrImage } from '@gitroom/react/helpers/video.or.image';
import { CopyClient } from '@gitroom/frontend/components/preview/copy.client';
import { getT } from '@gitroom/react/translation/get.translation.service.backend';
import { RenderPreviewDateClient } from '@gitroom/frontend/components/preview/render.preview.date.client';
import { CreationMethodBadge } from '@gitroom/frontend/components/launches/creation.method.badge';

dayjs.extend(utc);
export const metadata: Metadata = {
  title: `${isGeneralServerSide() ? 'QueueUp' : 'Gitroom'} Preview`,
  description: '',
};
export default async function Auth(
  props: {
    params: Promise<{
      id: string;
    }>;
    searchParams?: Promise<{
      share?: string;
    }>;
  }
) {
  const searchParams = await props.searchParams;
  const params = await props.params;

  const {
    id
  } = params;

  const post = await (await internalFetch(`/public/posts/${id}`)).json();
  const t = await getT();
  if (!post.length) {
    return (
      <div className="text-newTextColor bg-newBgColor fixed start-0 top-0 w-full h-full flex justify-center items-center font-heading text-[16px] font-[600]">
        {t('post_not_found', 'Post not found')}
      </div>
    );
  }
  return (
    <PreviewCommentsProvider
      previewId={id}
      postIds={post.map((p: any) => p.id)}
      organizationId={post[0].organizationId}
    >
      <div className="min-h-screen w-full flex flex-col bg-newBgColor text-newTextColor">
        <header className="sticky top-0 z-[30] bg-newBgColorInner border-b border-newBorder">
          <div className="mx-auto w-full max-w-[1240px] min-h-[64px] px-[24px] mobile:px-[16px] mobile:py-[10px] flex items-center flex-wrap gap-x-[16px] gap-y-[8px]">
            <Link href="/" className="flex items-center gap-[10px] shrink-0">
              <SafeImage
                src={'/queueup.svg'}
                width={32}
                height={32}
                alt="Logo"
              />
              <span className="font-heading text-[19px] font-[700] tracking-[-0.03em] mobile:hidden">
                Queue
                <span className="text-brand-blue dark:text-brand-yellow">
                  Up
                </span>
              </span>
            </Link>
            <span className="h-[24px] px-[10px] rounded-full bg-newBgLineColor text-[12px] font-[600] text-textItemBlur flex items-center whitespace-nowrap">
              {t('preview', 'Preview')}
            </span>
            <div className="flex-1" />
            <div className="flex items-center gap-[16px] text-[13px] text-textItemBlur min-w-0 mobile:basis-full mobile:justify-between">
              <div className="flex items-center gap-[8px] min-w-0">
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="shrink-0"
                >
                  <rect x="3" y="5" width="18" height="16" rx="3" />
                  <path d="M16 3v4M8 3v4M3 10h18" />
                </svg>
                <span className="mobile:hidden">
                  {t('publication_date', 'Publication Date:')}
                </span>
                <span className="text-newTextColor font-[500] truncate">
                  <RenderPreviewDateClient date={post[0].publishDate} />
                </span>
              </div>
              {!!searchParams?.share && (
                <>
                  <div className="w-[1px] h-[20px] bg-newBorder mobile:hidden" />
                  <CopyClient />
                </>
              )}
            </div>
          </div>
        </header>

        <div className="mx-auto w-full max-w-[1240px] p-[24px] mobile:p-[16px] flex flex-col lg:flex-row gap-[24px] mobile:gap-[16px] items-start">
          <div className="flex-1 min-w-0 w-full flex flex-col gap-[16px]">
            {post.map((p: any, index: number) => (
              <article
                key={String(p.id)}
                className="bg-newBgColorInner border border-newBorder rounded-[12px] shadow-[0_1px_2px_rgba(16,24,40,0.04)] p-[24px] mobile:p-[16px]"
              >
                <div className="flex gap-[12px]">
                  <div>
                    <div className="flex shrink-0 rounded-full relative">
                      <div className="w-[44px] h-[44px] z-[20]">
                        <img
                          className="w-full h-full relative z-[20] bg-newBgLineColor aspect-square rounded-full object-cover"
                          alt={post[0].integration.name}
                          src={post[0].integration.picture || '/no-picture.jpg'}
                        />
                      </div>
                      <PlatformIcon
                        identifier={post[0].integration.providerIdentifier}
                        size={20}
                        channel={post[0].integration.profile || ''}
                        className="absolute -end-[4px] -bottom-[4px] z-[20]"
                        iconClassName="w-[20px] h-[20px] bg-newBgColorInner aspect-square rounded-full border-2 border-newBgColorInner"
                        markClassName="bg-newBgColorInner"
                      />
                    </div>
                  </div>
                  <div className="flex-1 flex flex-col gap-[12px] min-w-0">
                    <div className="flex items-center gap-[8px] flex-wrap min-h-[44px]">
                      <div className="flex flex-col min-w-0">
                        <h2 className="text-[14px] font-[600] leading-[20px] truncate">
                          {post[0].integration.name}
                        </h2>
                        <span className="text-[13px] leading-[18px] text-textItemBlur truncate">
                          @{post[0].integration.profile}
                        </span>
                      </div>
                      {index === 0 && (
                        <CreationMethodBadge
                          creationMethod={p.creationMethod}
                          size="md"
                        />
                      )}
                    </div>
                    <div className="flex flex-col gap-[16px] text-[15px] leading-[1.6]">
                      <PostContentClient
                        postId={p.id}
                        html={sanitizePostContent(p.content)}
                      />
                      {!!JSON.parse(p?.image || '[]').length && (
                        <div className="flex w-full gap-[10px]">
                          {JSON.parse(p?.image || '[]').map((p: any) => (
                            <div
                              key={p.name}
                              className="flex-1 rounded-[12px] border border-newBorder max-h-[500px] overflow-hidden"
                            >
                              <VideoOrImage
                                isContain={true}
                                src={p.path}
                                autoplay={true}
                              />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
          <aside className="w-full lg:w-[380px] lg:flex-shrink-0 lg:sticky lg:top-[88px]">
            <div className="bg-newBgColorInner border border-newBorder rounded-[12px] shadow-[0_1px_2px_rgba(16,24,40,0.04)] p-[20px] mobile:p-[16px]">
              <CommentsComponents previewId={id} />
            </div>
          </aside>
        </div>
      </div>
    </PreviewCommentsProvider>
  );
}
