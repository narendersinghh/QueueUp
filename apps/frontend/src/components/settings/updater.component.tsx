'use client';

import React, { FC, useCallback, useEffect, useMemo, useState } from 'react';
import useSWR from 'swr';
import dayjs from 'dayjs';
import copy from 'copy-to-clipboard';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useUser } from '@gitroom/frontend/components/layout/user.context';
import { Button } from '@gitroom/react/form/button';
import { Input } from '@gitroom/react/form/input';
import { Select } from '@gitroom/react/form/select';
import { Slider } from '@gitroom/react/form/slider';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { deleteDialog } from '@gitroom/react/helpers/delete.dialog';
import clsx from 'clsx';
import {
  SettingsHeader,
  settingsCard,
} from '@gitroom/frontend/components/settings/settings.ui';

type UpdaterMode = 'commit' | 'release';
type ImageStatus = 'ready' | 'building' | 'failed' | 'not_built' | 'unknown';

interface RunningVersion {
  version: string;
  commit: string | null;
  builtAt: string | null;
}

// an update that is running on the server, see UpdaterService.getProgress
interface ServerProgress {
  startedAt: number;
  from: string;
  host: string;
  expectedSeconds: number;
  ended?: 'nothing' | 'failed';
}

interface UpdaterSettingsData {
  repo: string;
  mode: UpdaterMode;
  branch: string;
  includePrereleases: boolean;
  autoCheck: boolean;
  hasToken: boolean;
  watchtower: boolean;
  expectedTag: string;
  running: RunningVersion;
  update?: ServerProgress | null;
}

interface UpdaterStatus {
  repo: string;
  mode: UpdaterMode;
  branch: string;
  expectedTag: string;
  watchtower: boolean;
  canBuild: boolean;
  checkedAt: string;
  cached: boolean;
  current: RunningVersion;
  latest: {
    sha: string;
    version: string;
    title: string;
    url: string;
    publishedAt: string | null;
    author: string | null;
    prerelease?: boolean;
  } | null;
  updateAvailable: boolean | null;
  commitsBehind: number | null;
  changelog: { sha: string; title: string; author: string | null; url: string }[];
  imageStatus: ImageStatus;
  imageRunUrl: string | null;
  error?: { code: string; message: string };
}

type UpdateState =
  | {
      state: 'updating' | 'starting';
      from: string;
      startedAt: number;
      expectedSeconds: number;
      // the container stopped answering, it is being replaced
      restarting: boolean;
    }
  | { state: 'idle' }
  | { state: 'done' }
  | { state: 'timeout' }
  | { state: 'nothing' }
  | { state: 'failed' }
  | { state: 'manual'; command: string; error?: string };

const DEFAULT_UPDATE_SECONDS = 240;
const updateTimeout = (expectedSeconds: number) =>
  Math.max(20 * 60, expectedSeconds * 4) * 1000;
const MANUAL_COMMAND = 'docker compose pull && docker compose up -d';

const shortSha = (sha?: string | null) => (sha ? sha.slice(0, 7) : '');
const versionKey = (p?: RunningVersion | null) =>
  p ? `${p.version}:${p.commit || ''}` : '';
const formatDate = (date?: string | null) =>
  date ? dayjs(date).format('D MMM YYYY, HH:mm') : '';

// the image tag that follows what is tracked, see build-image.yml
const expectedTag = (mode: UpdaterMode, branch: string, pre: boolean) =>
  mode === 'release'
    ? pre
      ? 'next'
      : 'latest'
    : branch === 'main'
    ? 'edge'
    : branch.replace(/\//g, '-');

// whether the current user can manage the updates of this instance, to show
// or hide the "Updates" section
export const useUpdaterAccess = () => {
  const fetch = useFetch();
  const user = useUser();
  const load = useCallback(async () => {
    const response = await fetch('/updater/access');
    return response.ok ? response.json() : { allowed: false };
  }, []);

  // designers and content creators can't ask
  return useSWR<{ allowed: boolean }>(
    user?.creativeOnly ? null : 'updater-access',
    load,
    { revalidateOnFocus: false }
  );
};

const useUpdaterSettings = (enabled: boolean) => {
  const fetch = useFetch();
  const load = useCallback(async () => {
    return (await fetch('/updater/settings')).json();
  }, []);

  return useSWR<UpdaterSettingsData>(enabled ? 'updater-settings' : null, load, {
    revalidateOnFocus: false,
  });
};

const useUpdaterStatus = (enabled: boolean) => {
  const fetch = useFetch();
  const load = useCallback(async () => {
    return (await fetch('/updater/status')).json();
  }, []);

  return useSWR<UpdaterStatus>(enabled ? 'updater-status' : null, load, {
    revalidateOnFocus: false,
    refreshInterval: 60 * 60 * 1000,
  });
};

// polled while the container restarts, the backend can be down for a while:
// null when it does not answer
const useRunningVersion = (startedAt?: number) => {
  const fetch = useFetch();
  const load = useCallback(async () => {
    try {
      const response = await fetch('/updater/version');
      return response.ok ? await response.json() : null;
    } catch {
      return null;
    }
  }, []);

  return useSWR<(RunningVersion & { update: ServerProgress | null }) | null>(
    // one key per update, a second one does not start from the last answer
    startedAt ? ['updater-version', startedAt] : null,
    load,
    {
      refreshInterval: 3000,
      revalidateOnFocus: false,
      shouldRetryOnError: false,
    }
  );
};

export const UpdaterSettings: FC = () => {
  const t = useT();
  const { data: access, isLoading } = useUpdaterAccess();

  if (isLoading) {
    return (
      <div className="animate-pulse text-textItemBlur">
        {t('loading', 'Loading...')}
      </div>
    );
  }

  if (!access?.allowed) {
    return (
      <SettingsHeader
        title={t('updater_title', 'Updates')}
        description={t(
          'updater_not_allowed',
          'Only the instance admin can see and install updates.'
        )}
      />
    );
  }

  return <UpdaterPanel />;
};

const UpdaterPanel: FC = () => {
  const t = useT();
  const { data: settings, mutate: mutateSettings } = useUpdaterSettings(true);
  const [manualCheck, setManualCheck] = useState(false);
  const {
    data: status,
    mutate: mutateStatus,
    isLoading: statusLoading,
  } = useUpdaterStatus(!!settings && (settings.autoCheck || manualCheck));

  return (
    <div className="flex flex-col gap-[16px]">
      <SettingsHeader
        title={t('updater_title', 'Updates')}
        description={t(
          'updater_description',
          'Keep QueueUp up to date with its GitHub repository. Updates replace the app container with the newer image, your data stays where it is.'
        )}
      />
      {!settings ? (
        <div className="animate-pulse text-textItemBlur">
          {t('loading', 'Loading...')}
        </div>
      ) : (
        <>
          <StatusCard
            settings={settings}
            status={status}
            loading={statusLoading}
            setStatus={(value) => mutateStatus(value, false)}
            enableCheck={() => setManualCheck(true)}
          />
          <AdvancedSettings
            settings={settings}
            onSaved={async (value) => {
              await mutateSettings(value, false);
              if (value.autoCheck || manualCheck) {
                await mutateStatus();
              }
            }}
          />
        </>
      )}
    </div>
  );
};

const StatusCard: FC<{
  settings: UpdaterSettingsData;
  status?: UpdaterStatus;
  loading: boolean;
  setStatus: (status: UpdaterStatus) => void;
  enableCheck: () => void;
}> = (props) => {
  const { settings, status, loading, setStatus, enableCheck } = props;
  const t = useT();
  const fetch = useFetch();
  const toaster = useToaster();
  const [checking, setChecking] = useState(false);
  const [building, setBuilding] = useState(false);
  // an update started before this page was opened keeps being followed
  const [update, setUpdate] = useState<UpdateState>(() =>
    settings.update && !settings.update.ended
      ? {
          state: 'updating',
          from: settings.update.from,
          startedAt: settings.update.startedAt,
          expectedSeconds: settings.update.expectedSeconds,
          restarting: false,
        }
      : { state: 'idle' }
  );
  const { data: running } = useRunningVersion(
    update.state === 'updating' ? update.startedAt : undefined
  );

  const current = status?.current || settings.running;

  // downloading while the old container answers, restarting while nothing
  // answers, starting once the new one answers with another version
  useEffect(() => {
    if (update.state !== 'updating' || running === undefined) {
      return;
    }

    if (running === null) {
      if (!update.restarting) {
        setUpdate({ ...update, restarting: true });
      }
      return;
    }

    // another version, or the same one in a new container (the server
    // forgets the update once it runs in another container)
    if (versionKey(running) !== update.from || !running.update) {
      setUpdate({ ...update, state: 'starting' });
      return;
    }

    if (running.update?.ended) {
      setUpdate({
        state: running.update.ended === 'nothing' ? 'nothing' : 'failed',
      });
      return;
    }

    if (
      running.update &&
      running.update.expectedSeconds !== update.expectedSeconds
    ) {
      setUpdate({ ...update, expectedSeconds: running.update.expectedSeconds });
    }
  }, [running, update]);

  useEffect(() => {
    if (update.state !== 'updating') {
      return;
    }

    const left =
      update.startedAt + updateTimeout(update.expectedSeconds) - Date.now();
    const timer = setTimeout(
      () => setUpdate({ state: 'timeout' }),
      Math.max(0, left)
    );
    return () => clearTimeout(timer);
  }, [update]);

  // the API answers before the pages do: reloads once this page loads again
  useEffect(() => {
    if (update.state !== 'starting') {
      return;
    }

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const check = async () => {
      try {
        const response = await window.fetch(window.location.href, {
          cache: 'no-store',
        });
        if (cancelled) {
          return;
        }
        if (response.ok) {
          setUpdate({ state: 'done' });
          return;
        }
      } catch {
        // not up yet
      }
      if (!cancelled) {
        timer = setTimeout(check, 2000);
      }
    };
    timer = setTimeout(check, 1000);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [update.state]);

  useEffect(() => {
    if (update.state !== 'done') {
      return;
    }

    const timer = setTimeout(() => window.location.reload(), 1500);
    return () => clearTimeout(timer);
  }, [update.state]);

  const checkNow = useCallback(async () => {
    setChecking(true);
    try {
      const response = await fetch('/updater/status?refresh=1');
      if (response.ok) {
        setStatus(await response.json());
        // without automatic checks, keeps showing the (now cached) result
        enableCheck();
      } else {
        toaster.show(
          t('updater_check_failed', 'Could not check for updates, please try again.'),
          'warning'
        );
      }
    } finally {
      setChecking(false);
    }
  }, [enableCheck, setStatus]);

  const updateNow = useCallback(async () => {
    if (
      !(await deleteDialog(
        t(
          'updater_confirm',
          'QueueUp downloads the newer version, then restarts with it and is unavailable for about a minute. Posts that are due meanwhile are published once it is back.'
        ),
        t('updater_update_now', 'Update now'),
        t('updater_confirm_title', 'Update QueueUp?'),
        t('cancel', 'Cancel')
      ))
    ) {
      return;
    }

    const from = versionKey(current);
    const startUpdating = () =>
      setUpdate({
        state: 'updating',
        from,
        startedAt: Date.now(),
        expectedSeconds: settings.update?.expectedSeconds || DEFAULT_UPDATE_SECONDS,
        restarting: false,
      });

    try {
      const response = await fetch('/updater/update', { method: 'POST' });
      // the container was stopped before it could answer
      if (response.status >= 500) {
        startUpdating();
        return;
      }

      if (!response.ok) {
        toaster.show(
          t('updater_update_failed', 'Could not start the update.'),
          'warning'
        );
        return;
      }

      const result: {
        started: boolean;
        finished: boolean;
        command: string;
        error?: string;
      } = await response.json();

      if (!result.started) {
        setUpdate({
          state: 'manual',
          command: result.command || MANUAL_COMMAND,
          error: result.error,
        });
        return;
      }

      if (result.finished) {
        setUpdate({ state: 'nothing' });
        return;
      }

      startUpdating();
    } catch {
      startUpdating();
    }
  }, [current]);

  const buildImage = useCallback(async () => {
    setBuilding(true);
    try {
      const response = await fetch('/updater/build', { method: 'POST' });
      const result = await response.json().catch(() => ({} as any));
      if (!response.ok) {
        toaster.show(
          result.message ||
            t('updater_build_failed', 'Could not start the image build.'),
          'warning'
        );
        return;
      }

      toaster.show(
        t(
          'updater_build_started',
          'The image build started on GitHub, it usually takes 10 to 20 minutes.'
        ),
        'success'
      );
      if (result.url) {
        window.open(result.url, '_blank', 'noopener,noreferrer');
      }
      setTimeout(checkNow, 5000);
    } finally {
      setBuilding(false);
    }
  }, [checkNow]);

  const showManual = useCallback(() => {
    setUpdate({ state: 'manual', command: MANUAL_COMMAND });
  }, []);

  const repoUrl = `https://github.com/${settings.repo}`;
  const latest = status?.latest;
  const canBuild =
    !!status?.canBuild &&
    !!latest &&
    ['not_built', 'failed', 'unknown'].includes(status.imageStatus);

  return (
    <div className={clsx(settingsCard, 'p-[20px] mobile:p-[16px] flex flex-col gap-[20px] text-newTextColor')}>
      <div className="flex mobile:flex-col gap-[16px]">
        <VersionBlock
          label={t('updater_current_version', 'Running now')}
          title={current.version}
          sha={current.commit}
          shaUrl={current.commit ? `${repoUrl}/commit/${current.commit}` : null}
          detail={
            current.builtAt
              ? t('updater_built_at', 'Built {{date}}', {
                  date: formatDate(current.builtAt),
                })
              : !current.commit
              ? t(
                  'updater_no_commit',
                  'This build does not know its commit, only versions can be compared.'
                )
              : ''
          }
        />
        <VersionBlock
          label={
            settings.mode === 'release'
              ? t('updater_latest_release', 'Latest release')
              : t('updater_latest_commit', 'Latest on {{branch}}', {
                  branch: settings.branch,
                })
          }
          title={
            latest
              ? settings.mode === 'release'
                ? latest.version
                : latest.title
              : status?.error
              ? '-'
              : loading
              ? t('loading', 'Loading...')
              : t('updater_not_checked', 'Not checked yet')
          }
          sha={settings.mode === 'release' ? null : latest?.sha}
          shaUrl={latest?.url || null}
          badge={
            latest?.prerelease
              ? t('updater_prerelease', 'Pre-release')
              : undefined
          }
          detail={
            latest
              ? [
                  settings.mode === 'release' && latest.title !== latest.version
                    ? latest.title
                    : '',
                  latest.author,
                  formatDate(latest.publishedAt),
                ]
                  .filter((p) => p)
                  .join(' · ')
              : ''
          }
        />
      </div>

      <StatusLine status={status} />

      {status?.error && (
        <div className="text-[14px] text-red-600 dark:text-red-400" role="alert">
          {status.error.message}
        </div>
      )}

      {!!status?.changelog?.length && (
        <div className="flex flex-col gap-[8px]">
          <div className="text-[14px] font-[600]">
            {t('updater_whats_new', "What's new")}
          </div>
          <ul className="flex flex-col gap-[6px] max-h-[240px] overflow-y-auto">
            {status.changelog.map((p) => (
              <li key={p.sha} className="flex gap-[8px] text-[13px] min-w-0">
                <a
                  href={p.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono text-textItemBlur hover:underline shrink-0"
                >
                  {shortSha(p.sha)}
                </a>
                <span className="break-words min-w-0">{p.title}</span>
                {!!p.author && (
                  <span className="text-textItemBlur shrink-0 mobile:hidden">
                    {p.author}
                  </span>
                )}
              </li>
            ))}
          </ul>
          {(status.commitsBehind || 0) > status.changelog.length && (
            <a
              href={`${repoUrl}/compare/${current.commit}...${latest?.sha}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[13px] text-textItemBlur hover:underline"
            >
              {t('updater_see_all', 'See all {{count}} changes on GitHub', {
                count: status.commitsBehind || 0,
              })}
            </a>
          )}
        </div>
      )}

      <UpdateProgress update={update} reset={() => setUpdate({ state: 'idle' })} />

      <div className="flex flex-wrap gap-[8px]">
        <Button
          secondary={true}
          loading={checking}
          onClick={checkNow}
          disabled={update.state === 'updating' || update.state === 'starting'}
          className="rounded-[8px] whitespace-nowrap mobile:flex-auto"
        >
          {t('updater_check_now', 'Check now')}
        </Button>
        {status?.updateAvailable !== false && !!latest && (
          <Button
            onClick={updateNow}
            disabled={
              update.state === 'updating' ||
              update.state === 'starting' ||
              update.state === 'done'
            }
            className="rounded-[8px] whitespace-nowrap mobile:flex-auto"
          >
            {t('updater_update_now', 'Update now')}
          </Button>
        )}
        {canBuild && (
          <Button
            secondary={true}
            loading={building}
            onClick={buildImage}
            className="rounded-[8px] whitespace-nowrap mobile:flex-auto"
          >
            {t('updater_build_image', 'Build image')}
          </Button>
        )}
        {!settings.watchtower && update.state !== 'manual' && (
          <Button
            secondary={true}
            onClick={showManual}
            className="rounded-[8px] whitespace-nowrap mobile:flex-auto"
          >
            {t('updater_how_to_update', 'How to update by hand')}
          </Button>
        )}
      </div>

      {!!status?.checkedAt && (
        <div className="text-[12px] text-textItemBlur">
          {t('updater_checked_at', 'Checked {{date}}', {
            date: formatDate(status.checkedAt),
          })}
        </div>
      )}
    </div>
  );
};

const VersionBlock: FC<{
  label: string;
  title: string;
  sha?: string | null;
  shaUrl?: string | null;
  badge?: string;
  detail?: string;
}> = ({ label, title, sha, shaUrl, badge, detail }) => {
  return (
    <div className="flex-1 min-w-0 flex flex-col gap-[4px] rounded-[10px] border border-newBorder bg-newBgColor p-[16px]">
      <div className="text-[12px] uppercase tracking-[0.04em] font-[500] text-textItemBlur">
        {label}
      </div>
      <div className="flex flex-wrap items-center gap-[8px]">
        <div className="text-[16px] font-[600] break-words min-w-0">
          {title}
        </div>
        {!!sha &&
          (shaUrl ? (
            <a
              href={shaUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono text-[12px] text-textItemBlur border border-newBorder rounded-full px-[8px] hover:underline"
            >
              {shortSha(sha)}
            </a>
          ) : (
            <span className="font-mono text-[12px] text-textItemBlur border border-newBorder rounded-full px-[8px]">
              {shortSha(sha)}
            </span>
          ))}
        {!!badge && (
          <span className="text-[12px] border border-newBorder rounded-full px-[8px]">
            {badge}
          </span>
        )}
      </div>
      {!!detail && (
        <div className="text-[12px] text-textItemBlur break-words">
          {detail}
        </div>
      )}
    </div>
  );
};

const StatusLine: FC<{ status?: UpdaterStatus }> = ({ status }) => {
  const t = useT();
  if (!status || status.error) {
    return null;
  }

  const image = {
    ready: t('updater_image_ready', 'The image is built and ready to install.'),
    building: t(
      'updater_image_building',
      'The image is being built on GitHub, Update now will install it once the build is done.'
    ),
    failed: t(
      'updater_image_failed',
      'The image build failed on GitHub, check the workflow run.'
    ),
    not_built: t(
      'updater_image_not_built',
      'No image was built for this version yet. Build it first, or wait for the build to start.'
    ),
    unknown: '',
  }[status.imageStatus];

  return (
    <div className="flex flex-col gap-[6px]">
      {status.updateAvailable === true ? (
        <div className="flex flex-wrap items-center gap-[8px]">
          <span className="bg-btnPrimary text-white rounded-full px-[12px] py-[2px] text-[13px] font-[600]">
            {t('updater_update_available', 'Update available')}
          </span>
          {!!status.commitsBehind && (
            <span className="text-[14px] text-newTextColor">
              {status.commitsBehind === 1
                ? t('updater_one_commit_behind', '1 commit behind')
                : t('updater_commits_behind', '{{count}} commits behind', {
                    count: status.commitsBehind,
                  })}
            </span>
          )}
        </div>
      ) : status.updateAvailable === false ? (
        <div className="flex items-center gap-[8px] text-[14px] font-[600]">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            width="18"
            height="18"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <polyline points="20 6 9 17 4 12" />
          </svg>
          {t('updater_up_to_date', "You're up to date")}
        </div>
      ) : (
        <div className="text-[14px] text-newTextColor">
          {t(
            'updater_unknown',
            "Can't tell whether this is the latest version, the running build has no commit to compare."
          )}
        </div>
      )}
      {status.updateAvailable !== false && !!image && (
        <div className="text-[13px] text-textItemBlur">
          {image}{' '}
          {!!status.imageRunUrl && (
            <a
              href={status.imageRunUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
            >
              {t('updater_view_build', 'View build')}
            </a>
          )}
        </div>
      )}
    </div>
  );
};

const UpdateProgress: FC<{ update: UpdateState; reset: () => void }> = ({
  update,
  reset,
}) => {
  const t = useT();

  if (update.state === 'idle') {
    return null;
  }

  if (update.state === 'manual') {
    return (
      <div className="flex flex-col gap-[8px] rounded-[8px] border border-newBorder p-[16px]">
        {!!update.error && (
          <div className="text-[14px] text-red-600 dark:text-red-400" role="alert">
            {update.error}
          </div>
        )}
        <div className="text-[14px]">
          {t(
            'updater_manual',
            'Automatic updates are not set up on this server. Run this in the folder of your docker-compose.yaml on the server:'
          )}
        </div>
        <CopyCommand command={update.command} />
        <div className="text-[12px] text-textItemBlur">
          {t(
            'updater_manual_hint',
            'To update from here with one click, add the Watchtower service described in docs/QUEUEUP.md (Updates).'
          )}
        </div>
      </div>
    );
  }

  if (update.state === 'updating' || update.state === 'starting') {
    return <UpdateSteps update={update} />;
  }

  const messages = {
    done: t('updater_done', 'Updated! Reloading...'),
    nothing: t(
      'updater_nothing',
      'Watchtower found no newer image for the tag this container runs. If the change was just pushed, wait for the image build to finish and try again.'
    ),
    failed: t(
      'updater_failed',
      'Watchtower finished without replacing QueueUp. Check the logs on the server (docker logs watchtower), or update by hand with: docker compose pull && docker compose up -d'
    ),
    timeout: t(
      'updater_timeout',
      "The update is taking longer than expected. Check the logs on the server (docker logs watchtower), or update by hand with: docker compose pull && docker compose up -d"
    ),
  } as const;

  return (
    <div
      className="flex items-start gap-[12px] rounded-[8px] border border-newBorder p-[16px] text-[14px]"
      role="status"
      aria-live="polite"
    >
      <div className="flex-1">{messages[update.state]}</div>
      {update.state !== 'done' && (
        <button
          type="button"
          onClick={reset}
          className="text-[13px] text-textItemBlur hover:underline"
        >
          {t('updater_dismiss', 'Dismiss')}
        </button>
      )}
    </div>
  );
};

const formatElapsed = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

// Watchtower reports nothing while it downloads: the bar follows the time
// the last update took, the steps follow what the server answers
const UpdateSteps: FC<{
  update: Extract<UpdateState, { state: 'updating' | 'starting' }>;
}> = ({ update }) => {
  const t = useT();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const elapsed = Math.max(0, Math.round((now - update.startedAt) / 1000));
  const current =
    update.state === 'starting' ? 2 : update.restarting ? 1 : 0;
  const percent =
    update.state === 'starting'
      ? 95
      : Math.min(90, Math.round((elapsed / update.expectedSeconds) * 90));
  const slow = elapsed > update.expectedSeconds * 1.5;

  const steps = [
    t('updater_step_download', 'Downloading the new version'),
    t('updater_step_restart', 'Restarting QueueUp'),
    t('updater_step_start', 'Starting the new version'),
  ];

  return (
    <div
      className="flex flex-col gap-[14px] rounded-[8px] border border-newBorder p-[16px] text-[14px]"
      role="status"
      aria-live="polite"
    >
      <div className="flex items-center justify-between gap-[12px]">
        <div className="font-[600]">{t('updater_updating_title', 'Updating QueueUp')}</div>
        <div className="text-[13px] text-textItemBlur tabular-nums">
          {formatElapsed(elapsed)}
        </div>
      </div>
      <div
        className="h-[6px] rounded-full bg-newBgLineColor overflow-hidden"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <div
          className="h-full rounded-full bg-btnPrimary transition-[width] duration-1000 ease-linear"
          style={{ width: `${percent}%` }}
        />
      </div>
      <ol className="flex flex-col gap-[8px]">
        {steps.map((label, index) => (
          <li
            key={label}
            className={clsx(
              'flex items-center gap-[10px]',
              index > current && 'text-textItemBlur'
            )}
          >
            {index < current ? (
              <span className="w-[16px] h-[16px] shrink-0 rounded-full bg-btnPrimary text-white flex items-center justify-center">
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 12l5 5L20 7" />
                </svg>
              </span>
            ) : index === current ? (
              <span className="w-[16px] h-[16px] shrink-0 rounded-full border-2 border-newTextColor/20 border-t-newTextColor animate-spin" />
            ) : (
              <span className="w-[16px] h-[16px] shrink-0 rounded-full border-2 border-newBorder" />
            )}
            <span>{label}</span>
          </li>
        ))}
      </ol>
      <div className="text-[13px] text-textItemBlur">
        {slow
          ? t(
              'updater_slow',
              'This is taking longer than the last update. Large updates can take a few more minutes, this page keeps following it.'
            )
          : t(
              'updater_estimate',
              'Usually about {{minutes}} min. You can leave this page, the update continues on the server and this page reloads by itself when it is done.',
              { minutes: Math.max(1, Math.round(update.expectedSeconds / 60)) }
            )}
      </div>
    </div>
  );
};

const CopyCommand: FC<{ command: string }> = ({ command }) => {
  const t = useT();
  const toaster = useToaster();

  return (
    <div className="flex items-center gap-[8px] rounded-[8px] bg-newBgColor border border-newBorder ps-[12px] pe-[4px] py-[4px]">
      <code className="flex-1 font-mono text-[13px] break-all">{command}</code>
      <Button
        secondary={true}
        className="rounded-[6px] h-[32px] px-[12px] text-[13px]"
        onClick={() => {
          copy(command);
          toaster.show(t('copied', 'Copied'), 'success');
        }}
      >
        {t('copy', 'Copy')}
      </Button>
    </div>
  );
};

const AdvancedSettings: FC<{
  settings: UpdaterSettingsData;
  onSaved: (settings: UpdaterSettingsData) => Promise<void>;
}> = ({ settings, onSaved }) => {
  const t = useT();
  const fetch = useFetch();
  const toaster = useToaster();
  const [saving, setSaving] = useState(false);
  const [values, setValues] = useState({
    repo: settings.repo,
    mode: settings.mode,
    branch: settings.branch,
    includePrereleases: settings.includePrereleases,
    autoCheck: settings.autoCheck,
    token: '',
  });

  useEffect(() => {
    setValues((current) => ({
      ...current,
      repo: settings.repo,
      mode: settings.mode,
      branch: settings.branch,
      includePrereleases: settings.includePrereleases,
      autoCheck: settings.autoCheck,
    }));
  }, [settings]);

  const tag = useMemo(
    () =>
      expectedTag(values.mode, values.branch.trim(), values.includePrereleases),
    [values.mode, values.branch, values.includePrereleases]
  );

  // the settings page is a form, Enter must not submit it
  const noSubmit = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
    }
  }, []);

  const save = useCallback(
    async (removeToken?: boolean) => {
      setSaving(true);
      try {
        const response = await fetch('/updater/settings', {
          method: 'PUT',
          body: JSON.stringify({
            repo: values.repo.trim(),
            mode: values.mode,
            branch: values.branch.trim() || 'main',
            includePrereleases: values.includePrereleases,
            autoCheck: values.autoCheck,
            ...(values.token.trim() && !removeToken
              ? { token: values.token.trim() }
              : {}),
            ...(removeToken ? { removeToken: true } : {}),
          }),
        });

        if (!response.ok) {
          const { message } = await response
            .json()
            .catch(() => ({ message: '' }));
          toaster.show(
            (Array.isArray(message) ? message[0] : message) ||
              t('updater_save_failed', 'Could not save the update settings'),
            'warning'
          );
          return;
        }

        setValues((current) => ({ ...current, token: '' }));
        await onSaved(await response.json());
        toaster.show(t('settings_updated', 'Settings updated'), 'success');
      } finally {
        setSaving(false);
      }
    },
    [values, onSaved]
  );

  return (
    <details className={clsx(settingsCard, 'group')}>
      <summary className="flex items-center justify-between gap-[12px] cursor-pointer select-none list-none px-[20px] py-[16px] mobile:px-[16px] rounded-[12px] group-open:rounded-b-none hover:bg-boxHover transition-colors [&::-webkit-details-marker]:hidden">
        <div className="flex flex-col gap-[2px]">
          <div className="text-[14px] leading-[20px] font-[600]">
            {t('updater_advanced', 'Advanced')}
          </div>
          <div className="text-[13px] leading-[18px] text-textItemBlur">
            {t(
              'updater_advanced_description',
              'Repository, what to track, GitHub token and automatic checks'
            )}
          </div>
        </div>
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          width="18"
          height="18"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="shrink-0 transition-transform group-open:rotate-180"
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </summary>
      <div className="flex flex-col gap-[16px] px-[20px] pb-[20px] pt-[4px] mobile:px-[16px] mobile:pb-[16px]">
        <Input
          label={t('updater_repository', 'GitHub repository')}
          name="updaterRepo"
          disableForm={true}
          removeError={true}
          value={values.repo}
          onKeyDown={noSubmit}
          onChange={(e) => setValues({ ...values, repo: e.target.value })}
          placeholder="owner/name"
        />

        <Select
          label={t('updater_track', 'Track')}
          name="updaterMode"
          disableForm={true}
          hideErrors={true}
          value={values.mode}
          onChange={(e) =>
            setValues({ ...values, mode: e.target.value as UpdaterMode })
          }
        >
          <option value="commit">
            {t('updater_track_commit', 'The latest commit on a branch')}
          </option>
          <option value="release">
            {t('updater_track_release', 'The latest release')}
          </option>
        </Select>

        {values.mode === 'commit' ? (
          <Input
            label={t('updater_branch', 'Branch')}
            name="updaterBranch"
            disableForm={true}
            removeError={true}
            value={values.branch}
            onKeyDown={noSubmit}
            onChange={(e) => setValues({ ...values, branch: e.target.value })}
            placeholder="main"
          />
        ) : (
          <ToggleRow
            title={t('updater_include_prereleases', 'Include pre-releases')}
            description={t(
              'updater_include_prereleases_description',
              'Also offer releases marked as pre-release on GitHub.'
            )}
            value={values.includePrereleases}
            onChange={(value) =>
              setValues({ ...values, includePrereleases: value })
            }
          />
        )}

        <div className="text-[12px] text-textItemBlur">
          {t(
            'updater_tag_hint',
            'The image in your docker-compose.yaml should use the tag :{{tag}}, Watchtower installs the newer image of that tag.',
            { tag }
          )}
        </div>

        <div className="flex flex-col gap-[6px]">
          <Input
            label={t('updater_token', 'GitHub token')}
            name="updaterToken"
            type="password"
            autoComplete="off"
            disableForm={true}
            removeError={true}
            value={values.token}
            onKeyDown={noSubmit}
            onChange={(e) => setValues({ ...values, token: e.target.value })}
            placeholder={
              settings.hasToken
                ? t(
                    'updater_token_saved',
                    'A token is saved, type a new one to replace it'
                  )
                : t(
                    'updater_token_placeholder',
                    'Only needed for a private repository'
                  )
            }
          />
          <div className="text-[12px] text-textItemBlur">
            {t(
              'updater_token_description',
              'A fine-grained token with read access to Contents and Actions of the repository. Add "Actions: Read and write" to build images from here. It is stored encrypted and never shown again.'
            )}
          </div>
          {settings.hasToken && (
            <div>
              <button
                type="button"
                className="text-[13px] text-red-600 dark:text-red-400 hover:underline"
                onClick={() => save(true)}
                disabled={saving}
              >
                {t('updater_remove_token', 'Remove the saved token')}
              </button>
            </div>
          )}
        </div>

        <ToggleRow
          title={t('updater_auto_check', 'Check automatically')}
          description={t(
            'updater_auto_check_description',
            'Check for updates when this page opens and every hour while it stays open. GitHub answers are cached for 10 minutes.'
          )}
          value={values.autoCheck}
          onChange={(value) => setValues({ ...values, autoCheck: value })}
        />

        <div>
          <Button
            loading={saving}
            onClick={() => save()}
            className="rounded-[8px] mobile:w-full"
          >
            {t('save', 'Save')}
          </Button>
        </div>
      </div>
    </details>
  );
};

const ToggleRow: FC<{
  title: string;
  description: string;
  value: boolean;
  onChange: (value: boolean) => void;
}> = ({ title, description, value, onChange }) => {
  return (
    <div className="flex items-center justify-between gap-[16px]">
      <div className="flex flex-col gap-[2px]">
        <div className="text-[14px] font-[500]">{title}</div>
        <div className="text-[13px] text-textItemBlur">{description}</div>
      </div>
      <Slider
        value={value ? 'on' : 'off'}
        fill={true}
        label={title}
        onChange={(p) => onChange(p === 'on')}
      />
    </div>
  );
};
