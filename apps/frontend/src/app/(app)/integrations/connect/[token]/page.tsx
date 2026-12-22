import { ConnectLink } from '@gitroom/frontend/components/launches/connect.link';

export const dynamic = 'force-dynamic';

// The person who opens a connect link may have no QueueUp account
export default async function Page(props: {
  params: Promise<{
    token: string;
  }>;
  searchParams: Promise<{
    added?: string;
  }>;
}) {
  const { token } = await props.params;
  // an invite link of the dashboard sends the person back here once the
  // platform approved the access
  const { added } = await props.searchParams;
  return <ConnectLink token={token} connected={!!added} />;
}
