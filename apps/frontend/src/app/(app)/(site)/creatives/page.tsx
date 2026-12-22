export const dynamic = 'force-dynamic';
import { Metadata } from 'next';
import { CreativesComponent } from '@gitroom/frontend/components/creatives/creatives.component';
import { isGeneralServerSide } from '@gitroom/helpers/utils/is.general.server.side';
export const metadata: Metadata = {
  title: `${isGeneralServerSide() ? 'QueueUp' : 'Gitroom'} Creatives`,
  description: '',
};
export default async function Index() {
  return <CreativesComponent />;
}
