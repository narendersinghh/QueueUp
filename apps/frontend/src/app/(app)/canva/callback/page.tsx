import { Metadata } from 'next';
import { CanvaCallback } from '@gitroom/frontend/components/canva/canva.callback';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Canva',
};

export default async function Page(props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const searchParams = await props.searchParams;
  const get = (name: string) => [searchParams[name]].flat()[0] || '';
  return (
    <CanvaCallback code={get('code')} state={get('state')} error={get('error')} />
  );
}
