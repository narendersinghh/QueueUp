import { ClientReportPage } from '@gitroom/frontend/components/reports/client.report.page';

export const dynamic = 'force-dynamic';

export default async function Page(props: {
  searchParams: Promise<{
    month?: string;
    customer?: string;
  }>;
}) {
  const { month, customer } = await props.searchParams;
  return <ClientReportPage month={month || ''} customer={customer || undefined} />;
}
