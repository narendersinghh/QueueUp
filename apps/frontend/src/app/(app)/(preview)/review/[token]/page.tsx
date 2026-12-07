import { ReviewPage } from '@gitroom/frontend/components/review-links/review.page';

export const dynamic = 'force-dynamic';

export default async function Page(props: {
  params: Promise<{
    token: string;
  }>;
}) {
  const { token } = await props.params;
  return <ReviewPage token={token} />;
}
