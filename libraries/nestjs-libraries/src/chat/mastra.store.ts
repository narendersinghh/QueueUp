import { PostgresStore } from '@mastra/pg';

export const pStore = new PostgresStore({
  id: 'queueup-store',
  connectionString: process.env.DATABASE_URL!,
});
