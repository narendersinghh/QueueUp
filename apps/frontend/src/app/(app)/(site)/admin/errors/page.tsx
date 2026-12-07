export const dynamic = 'force-dynamic';
import { AdminErrorsComponent } from '@gitroom/frontend/components/admin/admin-errors.component';
import { Metadata } from 'next';
import { isGeneralServerSide } from '@gitroom/helpers/utils/is.general.server.side';

export const metadata: Metadata = {
  title: `${isGeneralServerSide() ? 'QueueUp' : 'Gitroom'} Admin Errors`,
  description: '',
};

export default async function Page() {
  return (
    <div className="bg-newBgColor flex-1 min-w-0 flex-col flex p-[24px] mobile:p-[16px] gap-[20px] overflow-y-auto">
      <AdminErrorsComponent />
    </div>
  );
}
