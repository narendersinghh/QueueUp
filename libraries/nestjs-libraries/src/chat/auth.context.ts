import { getAuth } from '@gitroom/nestjs-libraries/chat/async.storage';
import { CreativeViewer } from '@gitroom/nestjs-libraries/user/creative.member';

export const checkAuth = (
  inputData: any,
  context: any
) => {
  const auth = getAuth();
  const authInfo = context?.mcp?.extra?.authInfo || auth;
  if (authInfo && context?.requestContext) {
    (context.requestContext as any).set(
      'organization',
      JSON.stringify(authInfo)
    );
    (context.requestContext as any).set('ui', 'false');
  }
};

// Set by the server for a graphic designer or content creator, their tools
// only reach what this person can see
export const creativeViewerOf = (context: any): CreativeViewer => {
  const viewer: CreativeViewer | undefined =
    context?.requestContext?.get('creativeViewer');
  if (!viewer?.creativeOnly) {
    throw new Error('Only for graphic designers and content creators');
  }
  return viewer;
};
