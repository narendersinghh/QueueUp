# QueueUp NodeJS SDK

This is the NodeJS SDK for QueueUp.

It is part of this repository and not published on npm. Build it with `pnpm run --filter ./apps/sdk exec tsup`.

## Usage
```typescript
import QueueUp from '@queueup/node';
const queueup = new QueueUp('your api key', 'https://your-queueup-server/api');
```

The available methods are:
- `post(posts: CreatePostDto)` - Schedule a post to QueueUp
- `postList(filters: GetPostsDto)` - Get a list of posts
- `upload(file: Buffer, extension: string)` - Upload a file to QueueUp
- `integrations()` - Get a list of connected channels
- `deletePost(id: string)` - Delete a post by ID

Alternatively you can use the SDK with curl, check the API documentation in Settings → Developers for more information.