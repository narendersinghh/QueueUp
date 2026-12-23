import { SettingsPopup } from '@gitroom/frontend/components/layout/settings.component';
export const dynamic = 'force-dynamic';
import { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { isGeneralServerSide } from '@gitroom/helpers/utils/is.general.server.side';
export const metadata: Metadata = {
  title: `${isGeneralServerSide() ? 'QueueUp' : 'Gitroom'} Settings`,
  description: '',
};
// they were settings before, old links still work
const POST_TOOLS = ['hashtag_groups', 'signatures', 'sets', 'autopost', 'plugs'];

export default async function Index(props: {
  searchParams: Promise<{
    code: string;
    tab?: string;
  }>;
}) {
  const searchParams = await props.searchParams;
  if (searchParams.tab && POST_TOOLS.includes(searchParams.tab)) {
    return redirect(`/post-tools?tab=${searchParams.tab}`);
  }
  return <SettingsPopup />;
}
