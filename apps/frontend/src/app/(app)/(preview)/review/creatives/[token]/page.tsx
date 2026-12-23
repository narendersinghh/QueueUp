import { Metadata } from 'next';
import { ClientPage } from '@gitroom/frontend/components/creatives/client.page';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Approve creatives',
  description: '',
};

export default async function Page(props: {
  params: Promise<{
    token: string;
  }>;
}) {
  const { token } = await props.params;
  return <ClientPage token={token} />;
}
