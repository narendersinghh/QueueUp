import { PostToolsComponent } from '@gitroom/frontend/components/post-tools/post.tools.component';
export const dynamic = 'force-dynamic';
import { Metadata } from 'next';
import { isGeneralServerSide } from '@gitroom/helpers/utils/is.general.server.side';

export const metadata: Metadata = {
  title: `${isGeneralServerSide() ? 'QueueUp' : 'Gitroom'} Post tools`,
  description: '',
};

export default async function Page() {
  return <PostToolsComponent />;
}
