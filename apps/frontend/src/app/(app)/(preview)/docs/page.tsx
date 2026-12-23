import { redirect } from 'next/navigation';

export default async function DocsIndex() {
  redirect('/docs/start');
}
