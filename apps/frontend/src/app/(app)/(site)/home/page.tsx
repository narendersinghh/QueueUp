export const dynamic = 'force-dynamic';
import { HomeComponent } from '@gitroom/frontend/components/home/home.component';
import { Metadata } from 'next';
import { isGeneralServerSide } from '@gitroom/helpers/utils/is.general.server.side';
export const metadata: Metadata = {
  title: `${isGeneralServerSide() ? 'QueueUp' : 'Gitroom'} Home`,
  description: '',
};
export default async function Index() {
  return <HomeComponent />;
}
