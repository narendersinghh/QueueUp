export const dynamic = 'force-dynamic';
import { Join } from '@gitroom/frontend/components/auth/join';
import { Metadata } from 'next';
import { isGeneralServerSide } from '@gitroom/helpers/utils/is.general.server.side';
export const metadata: Metadata = {
  title: `${isGeneralServerSide() ? 'QueueUp' : 'Gitroom'} Join your team`,
  description: '',
};
export default async function JoinPage(params: {
  params: Promise<{
    token: string;
  }>;
}) {
  return <Join token={(await params.params).token} />;
}
