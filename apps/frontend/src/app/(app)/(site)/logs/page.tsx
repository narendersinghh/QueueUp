import { LogsComponent } from '@gitroom/frontend/components/logs/logs.component';
export const dynamic = 'force-dynamic';
import { Metadata } from 'next';
import { isGeneralServerSide } from '@gitroom/helpers/utils/is.general.server.side';
export const metadata: Metadata = {
  title: `${isGeneralServerSide() ? 'QueueUp' : 'Gitroom'} Logs`,
  description: '',
};
export default async function Index(props: {
  searchParams: Promise<{
    tab?: string;
  }>;
}) {
  const searchParams = await props.searchParams;
  return (
    <LogsComponent
      initialTab={searchParams.tab === 'errors' ? 'errors' : 'activity'}
    />
  );
}
