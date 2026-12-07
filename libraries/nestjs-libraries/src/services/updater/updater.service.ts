import { HttpException, Injectable, Logger } from '@nestjs/common';
import { createHash } from 'crypto';
import { hostname } from 'os';
import { ioRedis } from '@gitroom/nestjs-libraries/redis/redis.service';
import {
  InstanceSettingsService,
  UpdaterSettings,
} from '@gitroom/nestjs-libraries/database/prisma/instance-settings/instance.settings.service';

const GITHUB_API = 'https://api.github.com';
const BUILD_WORKFLOW = 'build-image.yml';
const CACHE_SECONDS = 600;
const CHANGELOG_LIMIT = 20;
export const MANUAL_UPDATE_COMMAND = 'docker compose pull && docker compose up -d';
// in redis, it outlives the container that is replaced
const PROGRESS_KEY = 'updater:progress';
const DURATION_KEY = 'updater:duration';
const PROGRESS_SECONDS = 30 * 60;
const DEFAULT_UPDATE_SECONDS = 240;
// Watchtower answers when it is done, unless it replaced this container first
const WATCHTOWER_LIMIT = 20 * 60 * 1000;

export type UpdaterErrorCode =
  | 'not_found'
  | 'bad_token'
  | 'rate_limited'
  | 'forbidden'
  | 'no_release'
  | 'invalid'
  | 'unreachable'
  | 'unknown';

export type ImageStatus =
  | 'ready'
  | 'building'
  | 'failed'
  | 'not_built'
  | 'unknown';

export class GithubError extends Error {
  constructor(
    public status: number,
    public code: UpdaterErrorCode,
    message: string
  ) {
    super(message);
  }
}

export interface RunningVersion {
  version: string;
  commit: string | null;
  builtAt: string | null;
}

// an update started from this page; ended is set when Watchtower answered
// without replacing this container
export interface UpdateProgress {
  startedAt: number;
  from: string;
  // the container that started it, Watchtower recreates it with another id
  host: string;
  expectedSeconds: number;
  ended?: 'nothing' | 'failed';
}

export interface LatestVersion {
  sha: string;
  version: string;
  title: string;
  url: string;
  publishedAt: string | null;
  author: string | null;
  prerelease?: boolean;
  // the branch or the tag the image is built from
  ref: string;
}

@Injectable()
export class UpdaterService {
  private readonly _logger = new Logger(UpdaterService.name);

  constructor(private _instanceSettingsService: InstanceSettingsService) {}

  // QUEUEUP_COMMIT / QUEUEUP_VERSION / QUEUEUP_BUILT_AT are baked in the image
  // by .github/workflows/build-image.yml
  getRunningVersion(): RunningVersion {
    const commit = (process.env.QUEUEUP_COMMIT || '').trim().toLowerCase();
    return {
      version:
        process.env.QUEUEUP_VERSION ||
        process.env.NEXT_PUBLIC_VERSION ||
        'development',
      commit: /^[0-9a-f]{40}$/.test(commit) ? commit : null,
      builtAt: process.env.QUEUEUP_BUILT_AT || null,
    };
  }

  versionKey(version: RunningVersion) {
    return `${version.version}:${version.commit || ''}`;
  }

  async getVersion() {
    return { ...this.getRunningVersion(), update: await this.getProgress() };
  }

  // the update that is running, null once this container runs another version
  async getProgress(): Promise<UpdateProgress | null> {
    try {
      const raw = await ioRedis.get(PROGRESS_KEY);
      if (!raw) {
        return null;
      }

      const saved: Omit<UpdateProgress, 'expectedSeconds'> = JSON.parse(raw);
      if (
        saved.from !== this.versionKey(this.getRunningVersion()) ||
        saved.host !== hostname()
      ) {
        await ioRedis.del(PROGRESS_KEY);
        // until this container started: the estimate of the next update
        const seconds = Math.round(
          (Date.now() - process.uptime() * 1000 - saved.startedAt) / 1000
        );
        if (seconds > 0 && seconds < PROGRESS_SECONDS) {
          await ioRedis.set(DURATION_KEY, String(seconds), 'EX', 90 * 24 * 60 * 60);
        }
        return null;
      }

      const expectedSeconds =
        Number(await ioRedis.get(DURATION_KEY)) || DEFAULT_UPDATE_SECONDS;
      return { ...saved, expectedSeconds };
    } catch (err) {
      this._logger.warn(`Could not read the update progress: ${(err as Error)?.message}`);
      return null;
    }
  }

  private async saveProgress(progress: Omit<UpdateProgress, 'expectedSeconds'>, seconds = PROGRESS_SECONDS) {
    try {
      await ioRedis.set(PROGRESS_KEY, JSON.stringify(progress), 'EX', seconds);
    } catch (err) {
      this._logger.warn(`Could not save the update progress: ${(err as Error)?.message}`);
    }
  }

  isWatchtowerConfigured() {
    return !!process.env.WATCHTOWER_URL && !!process.env.WATCHTOWER_TOKEN;
  }

  async getSettings() {
    const settings = await this._instanceSettingsService.getUpdaterSettings();
    return {
      repo: settings.repo,
      mode: settings.mode,
      branch: settings.branch,
      includePrereleases: settings.includePrereleases,
      autoCheck: settings.autoCheck,
      hasToken: !!settings.token,
      watchtower: this.isWatchtowerConfigured(),
      expectedTag: this.expectedTag(settings),
      running: this.getRunningVersion(),
      update: await this.getProgress(),
    };
  }

  // the image tag that follows what is tracked, see build-image.yml
  expectedTag(settings: UpdaterSettings) {
    if (settings.mode === 'release') {
      return settings.includePrereleases ? 'next' : 'latest';
    }

    return settings.branch === 'main'
      ? 'edge'
      : settings.branch.replace(/\//g, '-');
  }

  async getStatus(refresh: boolean) {
    const settings = await this._instanceSettingsService.getUpdaterSettings();
    const current = this.getRunningVersion();

    // the stored token is encrypted with a random iv, a new token is a new key
    const key =
      'updater:status:' +
      createHash('sha256')
        .update(JSON.stringify({ settings, current }))
        .digest('hex');

    if (!refresh) {
      const cached = await ioRedis.get(key);
      if (cached) {
        try {
          return { ...JSON.parse(cached), cached: true };
        } catch {
          // checked again below
        }
      }
    }

    const status = await this.checkForUpdates(settings, current);
    if (!status.error) {
      await ioRedis.set(key, JSON.stringify(status), 'EX', CACHE_SECONDS);
    }

    return { ...status, cached: false };
  }

  private async checkForUpdates(
    settings: UpdaterSettings,
    current: RunningVersion
  ) {
    const base = {
      repo: settings.repo,
      mode: settings.mode,
      branch: settings.branch,
      includePrereleases: settings.includePrereleases,
      expectedTag: this.expectedTag(settings),
      watchtower: this.isWatchtowerConfigured(),
      canBuild: !!settings.token,
      checkedAt: new Date().toISOString(),
      current,
    };

    try {
      const token = await this.getToken();
      const latest = await this.getLatest(settings, token);
      const compare = await this.compare(settings, token, current, latest);
      const image = await this.getImageStatus(settings, token, latest);

      return {
        ...base,
        latest,
        ...compare,
        imageStatus: image.status,
        imageRunUrl: image.url,
        error: undefined as undefined | { code: UpdaterErrorCode; message: string },
      };
    } catch (err) {
      const error =
        err instanceof GithubError
          ? { code: err.code, message: err.message }
          : {
              code: 'unknown' as UpdaterErrorCode,
              message: 'Could not check for updates, please try again.',
            };

      if (!(err instanceof GithubError)) {
        this._logger.error(`Update check failed: ${(err as Error)?.message}`);
      }

      return {
        ...base,
        latest: null,
        updateAvailable: null,
        commitsBehind: null,
        changelog: [],
        imageStatus: 'unknown' as ImageStatus,
        imageRunUrl: null,
        error,
      };
    }
  }

  private async getLatest(
    settings: UpdaterSettings,
    token?: string
  ): Promise<LatestVersion> {
    const repo = this.repoPath(settings.repo);

    if (settings.mode === 'commit') {
      const commit = await this.github<any>(
        `${repo}/commits/${this.refPath(settings.branch)}`,
        token,
        'Repository or branch not found. If the repository is private, add a GitHub token that can read it.'
      );

      return {
        sha: commit.sha,
        version: commit.sha.slice(0, 7),
        title: firstLine(commit.commit?.message),
        url: commit.html_url,
        publishedAt:
          commit.commit?.committer?.date || commit.commit?.author?.date || null,
        author: commit.author?.login || commit.commit?.author?.name || null,
        ref: settings.branch,
      };
    }

    const release = await this.getLatestRelease(settings, token);
    const commit = await this.github<any>(
      `${repo}/commits/${this.refPath(release.tag_name)}`,
      token
    );

    return {
      sha: commit.sha,
      version: release.tag_name,
      title: release.name || release.tag_name,
      url: release.html_url,
      publishedAt: release.published_at || release.created_at || null,
      author: release.author?.login || null,
      prerelease: !!release.prerelease,
      ref: release.tag_name,
    };
  }

  private async getLatestRelease(settings: UpdaterSettings, token?: string) {
    const repo = this.repoPath(settings.repo);
    const notFound =
      'Repository not found. If the repository is private, add a GitHub token that can read it.';
    const noRelease = new GithubError(
      404,
      'no_release',
      settings.includePrereleases
        ? 'This repository has no releases yet. Track the latest commit instead, or publish a release on GitHub.'
        : 'This repository has no published release yet (pre-releases are skipped). Track the latest commit, include pre-releases, or publish a release on GitHub.'
    );

    if (settings.includePrereleases) {
      const releases = await this.github<any[]>(
        `${repo}/releases?per_page=20`,
        token,
        notFound
      );
      const release = (releases || []).find((p) => !p.draft);
      if (!release) {
        throw noRelease;
      }
      return release;
    }

    try {
      return await this.github<any>(`${repo}/releases/latest`, token, notFound);
    } catch (err) {
      // a repository without a release answers 404 too
      if (err instanceof GithubError && err.code === 'not_found') {
        await this.github(repo, token, notFound);
        throw noRelease;
      }
      throw err;
    }
  }

  private async compare(
    settings: UpdaterSettings,
    token: string | undefined,
    current: RunningVersion,
    latest: LatestVersion
  ) {
    const changelog: {
      sha: string;
      title: string;
      author: string | null;
      url: string;
    }[] = [];

    if (!current.commit) {
      // a build without the commit (a local build): only versions can be compared
      const versions =
        settings.mode === 'release'
          ? compareVersions(current.version, latest.version)
          : null;
      return {
        updateAvailable: versions === null ? null : versions < 0,
        commitsBehind: null as number | null,
        changelog,
      };
    }

    if (current.commit === latest.sha) {
      return { updateAvailable: false, commitsBehind: 0, changelog };
    }

    try {
      const result = await this.github<any>(
        `${this.repoPath(settings.repo)}/compare/${current.commit}...${latest.sha}`,
        token
      );

      // the compare API lists the commits oldest first
      for (const commit of (result.commits || [])
        .slice(-CHANGELOG_LIMIT)
        .reverse()) {
        changelog.push({
          sha: commit.sha,
          title: firstLine(commit.commit?.message),
          author: commit.author?.login || commit.commit?.author?.name || null,
          url: commit.html_url,
        });
      }

      // "behind": the running commit is newer than the tracked one
      return {
        updateAvailable: (result.ahead_by || 0) > 0,
        commitsBehind: (result.ahead_by || 0) as number | null,
        changelog,
      };
    } catch (err) {
      // the running commit is not in this repository (another fork or a
      // commit that was force pushed away): the tracked one is still different
      if (
        err instanceof GithubError &&
        (err.code === 'not_found' || err.code === 'invalid')
      ) {
        return { updateAvailable: true, commitsBehind: null, changelog };
      }
      throw err;
    }
  }

  // the build workflow of the tracked branch or tag for this commit
  private async getImageStatus(
    settings: UpdaterSettings,
    token: string | undefined,
    latest: LatestVersion
  ): Promise<{ status: ImageStatus; url: string | null }> {
    try {
      const result = await this.github<any>(
        `${this.repoPath(settings.repo)}/actions/workflows/${BUILD_WORKFLOW}/runs?head_sha=${latest.sha}&per_page=20`,
        token
      );

      const runs: any[] = (result.workflow_runs || []).filter(
        (p: any) => p.head_branch === latest.ref
      );

      const success = runs.find(
        (p) => p.status === 'completed' && p.conclusion === 'success'
      );
      if (success) {
        return { status: 'ready', url: success.html_url };
      }

      const running = runs.find((p) => p.status !== 'completed');
      if (running) {
        return { status: 'building', url: running.html_url };
      }

      if (runs.length) {
        return { status: 'failed', url: runs[0].html_url };
      }

      return { status: 'not_built', url: null };
    } catch (err) {
      // a token without access to the Actions of the repository
      if (err instanceof GithubError && err.code !== 'unreachable') {
        return { status: 'unknown', url: null };
      }
      throw err;
    }
  }

  // Watchtower pulls the newer image of the tag this container runs and
  // recreates the container. It answers when it is done, so a request that
  // is still running after a few seconds is an update in progress, saved for
  // the page to follow it (getProgress).
  async update() {
    const manual = {
      started: false,
      finished: false,
      manual: true,
      command: MANUAL_UPDATE_COMMAND,
    };

    if (!this.isWatchtowerConfigured()) {
      return { ...manual, error: undefined as string | undefined };
    }

    // clicked again or by another admin: Watchtower would skip it and answer
    // at once, which reads as "nothing to pull"
    const running = await this.getProgress();
    if (running && !running.ended) {
      return { started: true, finished: false, manual: false, command: MANUAL_UPDATE_COMMAND, error: undefined };
    }

    const url = process.env.WATCHTOWER_URL!.replace(/\/+$/, '');
    const startedAt = Date.now();
    const from = this.versionKey(this.getRunningVersion());
    const host = hostname();
    const request = fetch(`${url}/v1/update`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.WATCHTOWER_TOKEN}` },
      signal: AbortSignal.timeout(WATCHTOWER_LIMIT),
    }).catch((err: Error) => err);
    const response = await Promise.race([
      request,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 8000)),
    ]);

    // still running: Watchtower is downloading the newer image
    if (response === null) {
      await this.saveProgress({ startedAt, from, host });
      request
        .then((late) =>
          // this container is still here, so it was not replaced
          this.saveProgress(
            {
              startedAt,
              from,
              host,
              ended: late instanceof Response && late.ok ? 'nothing' : 'failed',
            },
            120
          )
        )
        .catch(() => undefined);
      return { started: true, finished: false, manual: false, command: MANUAL_UPDATE_COMMAND, error: undefined };
    }

    if (response instanceof Error) {
      this._logger.error(`Watchtower update failed: ${response.message}`);
      return {
        ...manual,
        error: `Could not reach Watchtower at ${url}. Check that the watchtower service is running and on the same Docker network.`,
      };
    }

    if (response.status === 401) {
      return {
        ...manual,
        error:
          'Watchtower did not accept WATCHTOWER_TOKEN. It must be the same value as WATCHTOWER_HTTP_API_TOKEN of the watchtower service.',
      };
    }

    if (!response.ok) {
      return {
        ...manual,
        error: `Watchtower answered with an error (${response.status}).`,
      };
    }

    // done before this container was restarted: there was nothing to pull
    return { started: true, finished: true, manual: false, command: MANUAL_UPDATE_COMMAND, error: undefined };
  }

  // runs the build workflow (workflow_dispatch) for the tracked branch or tag
  async build() {
    const settings = await this._instanceSettingsService.getUpdaterSettings();
    if (!settings.token) {
      throw new HttpException(
        'Add a GitHub token with the "Actions: Read and write" permission in Advanced to build images from here.',
        400
      );
    }

    try {
      const token = await this.getToken();
      const latest = await this.getLatest(settings, token);
      await this.github(
        `${this.repoPath(settings.repo)}/actions/workflows/${BUILD_WORKFLOW}/dispatches`,
        token,
        `The ${BUILD_WORKFLOW} workflow was not found, or the token cannot see it.`,
        { method: 'POST', body: JSON.stringify({ ref: latest.ref }) }
      );

      return {
        started: true,
        ref: latest.ref,
        url: `https://github.com/${settings.repo}/actions/workflows/${BUILD_WORKFLOW}`,
      };
    } catch (err) {
      if (err instanceof GithubError) {
        // 401 from here would sign the user out of QueueUp
        throw new HttpException(
          err.code === 'forbidden'
            ? 'The GitHub token needs the "Actions: Read and write" permission to start a build.'
            : err.message,
          400
        );
      }
      throw err;
    }
  }

  private async getToken() {
    try {
      return await this._instanceSettingsService.getUpdaterToken();
    } catch (err) {
      this._logger.error(`Could not decrypt the updater token: ${(err as Error)?.message}`);
      throw new GithubError(
        0,
        'bad_token',
        'The saved GitHub token cannot be read (the encryption key changed). Save the token again in Advanced.'
      );
    }
  }

  private repoPath(repo: string) {
    const [owner, name] = repo.split('/');
    return `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`;
  }

  private refPath(ref: string) {
    return ref.split('/').map(encodeURIComponent).join('/');
  }

  private async github<T = unknown>(
    path: string,
    token?: string,
    notFoundMessage?: string,
    init: RequestInit = {}
  ): Promise<T> {
    let response: Response;
    try {
      response = await fetch(`${GITHUB_API}${path}`, {
        ...init,
        headers: {
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          'User-Agent': 'QueueUp-Updater',
          ...(init.body ? { 'Content-Type': 'application/json' } : {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        signal: AbortSignal.timeout(15000),
      });
    } catch (err) {
      throw new GithubError(
        0,
        'unreachable',
        'GitHub could not be reached from this server. Check its internet connection and try again.'
      );
    }

    if (response.ok) {
      return response.status === 204 ? (undefined as T) : response.json();
    }

    const body = await response.json().catch(() => ({} as any));
    throw githubError(
      response.status,
      response.headers,
      body?.message,
      !!token,
      notFoundMessage
    );
  }
}

export const githubError = (
  status: number,
  headers: Headers,
  message: string | undefined,
  hasToken: boolean,
  notFoundMessage?: string
) => {
  const remaining = headers.get('x-ratelimit-remaining');
  if (
    status === 429 ||
    (status === 403 &&
      (remaining === '0' || /rate limit/i.test(message || '')))
  ) {
    const reset = Number(headers.get('x-ratelimit-reset'));
    const minutes = reset
      ? Math.max(1, Math.ceil((reset * 1000 - Date.now()) / 60000))
      : null;
    return new GithubError(
      status,
      'rate_limited',
      `GitHub's rate limit was reached${
        minutes ? `, try again in ${minutes} minute${minutes > 1 ? 's' : ''}` : ''
      }.${
        hasToken
          ? ''
          : ' Adding a GitHub token in Advanced raises the limit to 5,000 requests per hour.'
      }`
    );
  }

  switch (status) {
    case 401:
      return new GithubError(
        status,
        'bad_token',
        'GitHub did not accept the token. Check that it is correct and has not expired.'
      );
    case 403:
      return new GithubError(
        status,
        'forbidden',
        'The GitHub token does not have access to this repository.'
      );
    case 404:
      return new GithubError(
        status,
        'not_found',
        notFoundMessage ||
          (hasToken
            ? 'Not found on GitHub. Check the repository, the branch and that the token can read the repository.'
            : 'Not found on GitHub. If the repository is private, add a GitHub token that can read it.')
      );
    case 422:
      return new GithubError(
        status,
        'invalid',
        message ? `GitHub: ${message}` : 'GitHub refused the request.'
      );
    default:
      return new GithubError(
        status,
        'unknown',
        `GitHub answered with an error (${status}), try again later.`
      );
  }
};

const firstLine = (message?: string) => (message || '').split('\n')[0].trim();

// -1 when a is older than b, null when they are not versions (e.g. "main")
export const compareVersions = (a: string, b: string) => {
  const parse = (value: string) => {
    const match = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?/.exec(
      (value || '').trim()
    );
    return match
      ? {
          numbers: [Number(match[1]), Number(match[2]), Number(match[3])],
          pre: match[4] || '',
        }
      : null;
  };

  const left = parse(a);
  const right = parse(b);
  if (!left || !right) {
    return null;
  }

  for (let i = 0; i < 3; i++) {
    if (left.numbers[i] !== right.numbers[i]) {
      return left.numbers[i] < right.numbers[i] ? -1 : 1;
    }
  }

  // 1.2.0-rc.1 is older than 1.2.0
  if (left.pre === right.pre) {
    return 0;
  }
  if (!left.pre) {
    return 1;
  }
  if (!right.pre) {
    return -1;
  }
  return left.pre.localeCompare(right.pre, undefined, { numeric: true }) < 0
    ? -1
    : 1;
};
