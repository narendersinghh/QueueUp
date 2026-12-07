import { LifetimeDeal } from '@gitroom/frontend/components/billing/lifetime.deal';
export const dynamic = 'force-dynamic';
import { Metadata } from 'next';
import { isGeneralServerSide } from '@gitroom/helpers/utils/is.general.server.side';
import { billingEnabled } from '@gitroom/helpers/utils/billing.enabled';
import { redirect } from 'next/navigation';
export const metadata: Metadata = {
  title: `${isGeneralServerSide() ? 'QueueUp' : 'Gitroom'} Lifetime deal`,
  description: '',
};
export default async function Page() {
  // hidden from the menu while billing is off
  if (!billingEnabled()) {
    return redirect('/launches');
  }
  return (
    <div className="bg-newBgColor flex-1 min-w-0 flex-col flex p-[24px] mobile:p-[16px] gap-[20px] overflow-y-auto">
      <LifetimeDeal />
    </div>
  );
}
