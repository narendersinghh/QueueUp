'use client';

import { withContinueProvider } from '../with-continue-provider';

interface InstagramItem {
  id: string;
  pageId: string;
  username: string;
  name: string;
  disabledReason?: 'not_granted';
  picture: {
    data: {
      url: string;
    };
  };
}

interface InstagramSelection {
  id: string;
  pageId: string;
}

const instagramPicker = {
  endpoint: 'pages',
  multiple: true,
  titleKey: 'select_instagram_account',
  titleDefault: 'Select Instagram Account:',
  getItemId: (item: InstagramItem) => item.id,
  getSelectionValue: (item: InstagramItem) => ({
    id: item.id,
    pageId: item.pageId,
  }),
  transformSaveData: (selection: InstagramSelection) => selection,
  isSelected: (item: InstagramItem, selection?: InstagramSelection) =>
    selection?.id === item.id,
  renderItem: (item: InstagramItem) => (
    <>
      <div>
        <img
          className="w-full max-w-[156px]"
          src={item.picture.data.url}
          alt="profile"
        />
      </div>
      <div>{item.name}</div>
    </>
  ),
};

export const InstagramContinue = withContinueProvider<
  InstagramItem,
  InstagramSelection
>({
  ...instagramPicker,
  swrKey: 'load-instagram-pages',
  emptyStateMessages: [
    {
      key: 'we_couldn_t_find_any_business_connected_to_the_selected_pages',
      text: "We couldn't find any business connected to the selected pages.",
    },
    {
      key: 'we_recommend_you_to_connect_all_the_pages_and_all_the_businesses',
      text: 'We recommend you to connect all the pages and all the businesses.',
    },
    {
      key: 'please_close_this_dialog_delete_your_integration_and_add_a_new_channel_again',
      text: 'Please close this dialog, delete your integration and add a new channel again.',
    },
  ],
  getDisabledMessage: (item) =>
    item.disabledReason === 'not_granted'
      ? {
          caption: {
            key: 'not_selectable_page_not_granted_to_queueup',
            text: 'Not selectable: page not granted to QueueUp',
          },
          tooltip: {
            key: 'you_did_not_grant_queueup_access_to_this_page',
            text: 'You did not grant QueueUp access to this Page in the Facebook dialog.\nReconnect the channel, click Edit settings on the Facebook screen, choose to opt in to current Pages only, and tick this Page together with your other connected Pages.',
          },
        }
      : undefined,
});

// Unified Login: the accounts shared in the Meta dialog, there is no Page
export const InstagramStandaloneContinue = withContinueProvider<
  InstagramItem,
  InstagramSelection
>({
  ...instagramPicker,
  swrKey: 'load-instagram-standalone-accounts',
  emptyStateMessages: [
    {
      key: 'no_instagram_account_was_shared',
      text: 'No Instagram account was shared with QueueUp in the Meta dialog.',
    },
    {
      key: 'only_business_or_creator_accounts_can_be_added',
      text: 'Only Business or Creator accounts can be added.',
    },
    {
      key: 'please_close_this_dialog_delete_your_integration_and_add_a_new_channel_again',
      text: 'Please close this dialog, delete your integration and add a new channel again.',
    },
  ],
});
