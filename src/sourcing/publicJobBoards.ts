import type { JobSource } from '../ai/schemas.js';

export interface DiscoveredJob {
  source: Exclude<JobSource, 'manual'>;
  company: string;
  roleTitle: string;
  location: string;
  isRemote: boolean;
  applyUrl: string;
  rawDescription: string;
  tags?: string[];
}

const DEFAULT_TIMEOUT_MS = 10_000;
const USER_AGENT = 'CVHunterBot/1.0 (+https://fabsoft.app)';

const EXCLUDED_SENIORITY_REGEX =
  /\b(senior|sr\.?|staff|principal|director|vp|vice president|head of|chief|cto|ceo|manager|engineering manager|architect|distinguished|lead\s+engineer|tech\s+lead)\b/i;

const RELEVANT_ROLE_OR_STACK_REGEX =
  /\b(junior|jr\.?|entry[- ]?level|associate|intern|graduate|new grad|software engineer|software developer|full[- ]?stack|backend|back[- ]?end|frontend|front[- ]?end|ai engineer|ai automation|ml engineer|llm|typescript|node\.?js|next\.?js|react|web developer|developer|desarrollador|ingeniero de software|programador)\b/i;

const REMOTE_HINT_REGEX = /\b(remote|remoto|anywhere|worldwide|latam|latin america|global)\b/i;

const EXPLICIT_NON_LATAM_RESTRICTION_REGEX =
  /\b(us[- ]?only|usa[- ]?only|u\.s\.?[- ]?only|united states[- ]?only|north america[- ]?only|canada[- ]?only|uk[- ]?only|united kingdom[- ]?only|eu[- ]?only|europe[- ]?only|emea[- ]?only|apac[- ]?only|germany[- ]?only|spain[- ]?only|france[- ]?only|brazil[- ]?only|brasil[- ]?only|mexico[- ]?only|m[eé]xico[- ]?only|chile[- ]?only|argentina[- ]?only|peru[- ]?only|per[uú][- ]?only|uruguay[- ]?only|australia[- ]?only|india[- ]?only|singapore[- ]?only|must be (?:located|based|residing) in (?:the )?(?:us|usa|u\.s\.|united states|uk|united kingdom|canada|eu|europe|germany|spain|brazil|mexico|chile|argentina|australia|india)|(?:us|usa|u\.s\.|united states|uk|canada|eu|europe|germany|brazil|mexico|chile|argentina)\s+residents?\s+only|(?:must be )?(?:legally )?authorized to work in (?:the )?(?:us|usa|u\.s\.|united states|canada|uk|united kingdom|eu|europe)|(?:debes?|requiere|necesario)\s+(?:residir|vivir|estar\s+ubicad[oa])\s+en\s+(?:m[eé]xico|chile|argentina|brasil|espa[nñ]a|per[uú]|uruguay|estados unidos|ee\.?\s?uu\.?|canad[aá]|europa)(?!\s*(?:,|o|\/|y)\s*colombia))\b/i;

const LATAM_OR_GLOBAL_REGEX =
  /\b(worldwide|anywhere|global|latam|latin america|latinoam[eé]rica|south america|sudam[eé]rica|colombia|americas|am[eé]ricas)\b/i;

const TITLE_OPEN_REGION_REGEX =
  /\b(worldwide|anywhere|latam|latin america|latinoam[eé]rica|south america|sudam[eé]rica|colombia)\b/i;

const NON_LATAM_SPECIFIC_LOCATION_REGEX =
  /\b(united states|u\.s\.a|usa|u\.s|us|north america|canada|united kingdom|uk|england|scotland|ireland|europe|european union|eu|emea|apac|dach|cet|germany|deutschland|berlin|munich|m[uü]nchen|hamburg|frankfurt|france|paris|spain|espa[nñ]a|madrid|barcelona|portugal|lisbon|italy|netherlands|holland|amsterdam|poland|warsaw|krakow|sweden|stockholm|norway|denmark|finland|switzerland|zurich|austria|vienna|belgium|czechia|czech republic|prague|romania|ukraine|israel|australia|sydney|melbourne|new zealand|india|singapore|japan|south korea|china|philippines|brazil|brasil|s[aã]o paulo|mexico|m[eé]xico|cdmx|chile|santiago|argentina|buenos aires|peru|per[uú]|lima|uruguay|montevideo|paraguay|bolivia|ecuador|costa rica|panama|london|manchester|dublin|toronto|vancouver|montreal|san francisco|new york|nyc|austin|seattle|boston|chicago|los angeles|miami|denver|atlanta)\b/i;

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'");
}

export function stripHtmlToText(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<(br|p|div|li|h[1-6]|tr)\b[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function isGeographicallyEligibleForLatam(
  location: string,
  roleTitle = '',
  descriptionSnippet = '',
): boolean {
  const loc = location.trim();
  const title = roleTitle.trim();
  const snippet = descriptionSnippet.slice(0, 3_000);
  const combined = `${loc} ${title} ${snippet}`;

  if (EXPLICIT_NON_LATAM_RESTRICTION_REGEX.test(combined)) {
    return false;
  }

  if (LATAM_OR_GLOBAL_REGEX.test(loc) || TITLE_OPEN_REGION_REGEX.test(title)) {
    return true;
  }

  if (NON_LATAM_SPECIFIC_LOCATION_REGEX.test(loc)) {
    return false;
  }

  return true;
}

export function isCandidateRelevantJob(
  job: Pick<DiscoveredJob, 'roleTitle' | 'location' | 'isRemote' | 'tags'> & {
    rawDescription?: string;
  },
): boolean {
  const remoteMatch =
    job.isRemote || REMOTE_HINT_REGEX.test(job.location) || REMOTE_HINT_REGEX.test(job.roleTitle);
  if (!remoteMatch) {
    return false;
  }

  if (!isGeographicallyEligibleForLatam(job.location, job.roleTitle, job.rawDescription ?? '')) {
    return false;
  }

  if (EXCLUDED_SENIORITY_REGEX.test(job.roleTitle)) {
    return false;
  }

  const combined = [job.roleTitle, ...(job.tags ?? [])].join(' ');
  return RELEVANT_ROLE_OR_STACK_REGEX.test(combined);
}

async function fetchJsonWithTimeout<T>(
  url: string,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<T | null> {
  const controller = new AbortController();
  let res: Response | undefined;
  const timer = setTimeout(() => {
    controller.abort();
    void res?.body?.cancel?.().catch(() => {});
  }, timeoutMs);

  try {
    res = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/json, text/html;q=0.9, */*;q=0.8',
      },
    });
    if (!res.ok) {
      void res.body?.cancel?.().catch(() => {});
      return null;
    }
    return (await res.json()) as T;
  } catch (err) {
    void res?.body?.cancel?.().catch(() => {});
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchTextWithTimeout(
  url: string,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<string> {
  const controller = new AbortController();
  let res: Response | undefined;
  const timer = setTimeout(() => {
    controller.abort();
    void res?.body?.cancel?.().catch(() => {});
  }, timeoutMs);

  try {
    res = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/json, text/html;q=0.9, */*;q=0.8',
      },
    });
    if (!res.ok) {
      void res.body?.cancel?.().catch(() => {});
      throw new Error(`No se pudo descargar la vacante (HTTP ${res.status})`);
    }
    return await res.text();
  } catch (err) {
    void res?.body?.cancel?.().catch(() => {});
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

interface RemotiveResponse {
  jobs?: Array<{
    title?: string;
    company_name?: string;
    candidate_required_location?: string;
    url?: string;
    description?: string;
    tags?: string[];
  }>;
}

export async function fetchRemotiveJobs(): Promise<DiscoveredJob[]> {
  try {
    const data = await fetchJsonWithTimeout<RemotiveResponse>(
      'https://remotive.com/api/remote-jobs?category=software-dev&limit=25',
    );
    if (!data) return [];
    const jobs: DiscoveredJob[] = [];

    for (const item of data.jobs ?? []) {
      if (!item.title || !item.company_name || !item.url || !item.description) continue;
      jobs.push({
        source: 'remotive',
        company: item.company_name.trim(),
        roleTitle: item.title.trim(),
        location: item.candidate_required_location?.trim() || 'Remote',
        isRemote: true,
        applyUrl: item.url.trim(),
        rawDescription: stripHtmlToText(item.description),
        tags: item.tags ?? [],
      });
    }
    return jobs;
  } catch (err) {
    console.warn('[sourcing:remotive] Fetch failed:', err instanceof Error ? err.message : String(err));
    return [];
  }
}

interface RemoteOkItem {
  position?: string;
  company?: string;
  location?: string;
  url?: string;
  apply_url?: string;
  description?: string;
  tags?: string[];
}

export async function fetchRemoteOkJobs(): Promise<DiscoveredJob[]> {
  try {
    const data = await fetchJsonWithTimeout<RemoteOkItem[]>('https://remoteok.com/api');
    if (!Array.isArray(data)) return [];

    const jobs: DiscoveredJob[] = [];
    for (const item of data.slice(1, 40)) {
      if (!item.position || !item.company || !item.description) continue;
      const applyUrl = item.apply_url || item.url;
      if (!applyUrl) continue;

      jobs.push({
        source: 'remoteok',
        company: item.company.trim(),
        roleTitle: item.position.trim(),
        location: item.location?.trim() || 'Remote',
        isRemote: true,
        applyUrl: applyUrl.trim(),
        rawDescription: stripHtmlToText(item.description),
        tags: item.tags ?? [],
      });
    }
    return jobs;
  } catch (err) {
    console.warn('[sourcing:remoteok] Fetch failed:', err instanceof Error ? err.message : String(err));
    return [];
  }
}

interface ArbeitnowResponse {
  data?: Array<{
    company_name?: string;
    title?: string;
    description?: string;
    remote?: boolean;
    url?: string;
    tags?: string[];
    location?: string;
  }>;
}

export async function fetchArbeitnowJobs(): Promise<DiscoveredJob[]> {
  try {
    const payload = await fetchJsonWithTimeout<ArbeitnowResponse>(
      'https://www.arbeitnow.com/api/job-board-api',
    );
    if (!payload) return [];
    const jobs: DiscoveredJob[] = [];

    for (const item of (payload.data ?? []).slice(0, 40)) {
      if (!item.title || !item.company_name || !item.url || !item.description) continue;
      jobs.push({
        source: 'arbeitnow',
        company: item.company_name.trim(),
        roleTitle: item.title.trim(),
        location: item.location?.trim() || (item.remote ? 'Remote' : 'Unspecified'),
        isRemote: Boolean(item.remote),
        applyUrl: item.url.trim(),
        rawDescription: stripHtmlToText(item.description),
        tags: item.tags ?? [],
      });
    }
    return jobs;
  } catch (err) {
    console.warn('[sourcing:arbeitnow] Fetch failed:', err instanceof Error ? err.message : String(err));
    return [];
  }
}

interface GreenhouseResponse {
  jobs?: Array<{
    title?: string;
    absolute_url?: string;
    location?: { name?: string };
    content?: string;
  }>;
}

export async function fetchGreenhouseBoardJobs(boardSlug: string): Promise<DiscoveredJob[]> {
  const safeSlug = boardSlug.trim().toLowerCase();
  if (!/^[a-z0-9_-]+$/.test(safeSlug)) {
    return [];
  }

  try {
    const data = await fetchJsonWithTimeout<GreenhouseResponse>(
      `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(safeSlug)}/jobs?content=true`,
    );
    if (!data) return [];
    const jobs: DiscoveredJob[] = [];
    const companyName = safeSlug.charAt(0).toUpperCase() + safeSlug.slice(1);

    for (const item of data.jobs ?? []) {
      if (!item.title || !item.absolute_url || !item.content) continue;
      const loc = item.location?.name?.trim() || 'Unspecified';
      const isRemote = REMOTE_HINT_REGEX.test(loc) || REMOTE_HINT_REGEX.test(item.title);
      jobs.push({
        source: 'greenhouse',
        company: companyName,
        roleTitle: item.title.trim(),
        location: loc,
        isRemote,
        applyUrl: item.absolute_url.trim(),
        rawDescription: stripHtmlToText(decodeHtmlEntities(item.content)),
      });
    }
    return jobs;
  } catch (err) {
    console.warn(
      `[sourcing:greenhouse:${safeSlug}] Fetch failed:`,
      err instanceof Error ? err.message : String(err),
    );
    return [];
  }
}

interface GetOnBoardResponse {
  data?: Array<{
    id?: string;
    attributes?: {
      title?: string;
      description?: string | null;
      functions?: string | null;
      projects?: string | null;
      desirable?: string | null;
      remote?: boolean;
      remote_modality?: string | null;
      remote_zone?: string | null;
      countries?: string[] | null;
      company?: {
        data?: {
          attributes?: {
            name?: string;
          };
        };
      };
    };
    links?: {
      public_url?: string;
    };
  }>;
}

const GETONBOARD_CATEGORIES = ['programming', 'machine-learning-ai'] as const;

export async function fetchGetOnBoardJobs(): Promise<DiscoveredJob[]> {
  const fetchCategory = async (category: string): Promise<DiscoveredJob[]> => {
    try {
      const payload = await fetchJsonWithTimeout<GetOnBoardResponse>(
        `https://www.getonbrd.com/api/v0/categories/${encodeURIComponent(category)}/jobs?per_page=25&page=1&expand=%5B%22company%22%5D`,
      );
      if (!payload) return [];
      const jobs: DiscoveredJob[] = [];

      for (const item of payload.data ?? []) {
        const attrs = item.attributes;
        const title = attrs?.title?.trim();
        const company = attrs?.company?.data?.attributes?.name?.trim();
        const applyUrl = item.links?.public_url?.trim();
        if (!attrs || !title || !company || !applyUrl) continue;

        const rawDescription = [attrs.description, attrs.functions, attrs.projects, attrs.desirable]
          .filter((part): part is string => typeof part === 'string' && part.trim().length > 0)
          .map((part) => stripHtmlToText(part))
          .filter((part) => part.length > 0)
          .join('\n\n');
        if (!rawDescription) continue;

        const countries = Array.isArray(attrs.countries)
          ? attrs.countries.map((c) => c.trim()).filter((c) => c.length > 0)
          : [];
        const hasColombiaOrRemote = countries.some((c) => /^(colombia|remote)$/i.test(c));
        const isRemote = attrs.remote !== false && attrs.remote_modality !== 'no_remote';

        let location: string;
        if (!isRemote) {
          const nonRemoteCountries = countries.filter((c) => !/^remote$/i.test(c));
          location = nonRemoteCountries.length > 0 ? nonRemoteCountries.join(', ') : 'On-site';
        } else if (attrs.remote_modality === 'remote_local' && countries.length > 0 && !hasColombiaOrRemote) {
          location = `${countries.join(', ')} only`;
        } else {
          location =
            attrs.remote_zone?.trim() ||
            (countries.length > 0 ? countries.join(', ') : 'Remote (LATAM)');
        }

        jobs.push({
          source: 'getonboard',
          company,
          roleTitle: title,
          location,
          isRemote,
          applyUrl,
          rawDescription,
          tags: [category],
        });
      }
      return jobs;
    } catch (err) {
      console.warn(
        `[sourcing:getonboard:${category}] Fetch failed:`,
        err instanceof Error ? err.message : String(err),
      );
      return [];
    }
  };

  const batches = await Promise.all(GETONBOARD_CATEGORIES.map((cat) => fetchCategory(cat)));
  return batches.flat();
}

interface LeverPosting {
  text?: string;
  hostedUrl?: string;
  applyUrl?: string;
  workplaceType?: string;
  categories?: {
    location?: string;
    team?: string;
    department?: string;
  };
  descriptionPlain?: string;
  description?: string;
  additionalPlain?: string;
  additional?: string;
  lists?: Array<{ text?: string; content?: string }>;
}

export async function fetchLeverBoardJobs(boardSlug: string): Promise<DiscoveredJob[]> {
  const safeSlug = boardSlug.trim().toLowerCase();
  if (!/^[a-z0-9_-]+$/.test(safeSlug)) {
    return [];
  }

  try {
    const data = await fetchJsonWithTimeout<LeverPosting[]>(
      `https://api.lever.co/v0/postings/${encodeURIComponent(safeSlug)}?mode=json`,
    );
    if (!Array.isArray(data)) return [];

    const jobs: DiscoveredJob[] = [];
    const companyName = safeSlug.charAt(0).toUpperCase() + safeSlug.slice(1);

    for (const item of data) {
      const title = item.text?.trim();
      const applyUrl = (item.hostedUrl || item.applyUrl)?.trim();
      if (!title || !applyUrl) continue;

      const listText = (item.lists ?? [])
        .map((list) =>
          [list.text?.trim(), list.content ? stripHtmlToText(list.content) : '']
            .filter(Boolean)
            .join('\n'),
        )
        .filter(Boolean)
        .join('\n\n');

      const rawDescription = [
        item.descriptionPlain?.trim() || stripHtmlToText(item.description || ''),
        listText,
        item.additionalPlain?.trim() || stripHtmlToText(item.additional || ''),
      ]
        .filter((part) => part.length > 0)
        .join('\n\n');
      if (!rawDescription) continue;

      const workplaceIsRemote = item.workplaceType?.toLowerCase() === 'remote';
      const loc =
        item.categories?.location?.trim() || (workplaceIsRemote ? 'Remote' : 'Unspecified');
      const isRemote =
        workplaceIsRemote || REMOTE_HINT_REGEX.test(loc) || REMOTE_HINT_REGEX.test(title);

      jobs.push({
        source: 'lever',
        company: companyName,
        roleTitle: title,
        location: loc,
        isRemote,
        applyUrl,
        rawDescription,
        tags: [item.categories?.department, item.categories?.team].filter(
          (t): t is string => typeof t === 'string' && t.trim().length > 0,
        ),
      });
    }
    return jobs;
  } catch (err) {
    console.warn(
      `[sourcing:lever:${safeSlug}] Fetch failed:`,
      err instanceof Error ? err.message : String(err),
    );
    return [];
  }
}

interface AshbyResponse {
  jobs?: Array<{
    title?: string;
    jobUrl?: string;
    applyUrl?: string;
    location?: string;
    isRemote?: boolean;
    workplaceType?: string;
    descriptionPlain?: string;
    descriptionHtml?: string;
    department?: string;
    team?: string;
  }>;
}

export async function fetchAshbyBoardJobs(boardSlug: string): Promise<DiscoveredJob[]> {
  const safeSlug = boardSlug.trim().toLowerCase();
  if (!/^[a-z0-9_-]+$/.test(safeSlug)) {
    return [];
  }

  try {
    const data = await fetchJsonWithTimeout<AshbyResponse>(
      `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(safeSlug)}`,
    );
    if (!data) return [];
    const jobs: DiscoveredJob[] = [];
    const companyName = safeSlug.charAt(0).toUpperCase() + safeSlug.slice(1);

    for (const item of data.jobs ?? []) {
      const title = item.title?.trim();
      const applyUrl = (item.jobUrl || item.applyUrl)?.trim();
      if (!title || !applyUrl) continue;

      const rawDescription =
        item.descriptionPlain?.trim() || stripHtmlToText(item.descriptionHtml || '');
      if (!rawDescription) continue;

      const loc = item.location?.trim() || (item.isRemote ? 'Remote' : 'Unspecified');
      const workplaceType = item.workplaceType?.trim().toLowerCase();
      let isRemote: boolean;
      if (workplaceType === 'remote') {
        isRemote = true;
      } else if (workplaceType === 'hybrid' || workplaceType === 'onsite' || workplaceType === 'on-site') {
        isRemote = false;
      } else {
        isRemote =
          Boolean(item.isRemote) || REMOTE_HINT_REGEX.test(loc) || REMOTE_HINT_REGEX.test(title);
      }

      if (workplaceType === 'hybrid' || workplaceType === 'onsite' || workplaceType === 'on-site') {
        continue;
      }

      jobs.push({
        source: 'ashby',
        company: companyName,
        roleTitle: title,
        location: loc,
        isRemote,
        applyUrl,
        rawDescription,
        tags: [item.department, item.team].filter(
          (t): t is string => typeof t === 'string' && t.trim().length > 0,
        ),
      });
    }
    return jobs;
  } catch (err) {
    console.warn(
      `[sourcing:ashby:${safeSlug}] Fetch failed:`,
      err instanceof Error ? err.message : String(err),
    );
    return [];
  }
}

export interface DiscoverJobsOptions {
  greenhouseBoards: string[];
  leverBoards?: string[];
  ashbyBoards?: string[];
  getOnBoardEnabled?: boolean;
}

export async function discoverRemoteJuniorJobs(
  options: string[] | DiscoverJobsOptions,
): Promise<DiscoveredJob[]> {
  const config: DiscoverJobsOptions = Array.isArray(options)
    ? {
        greenhouseBoards: options,
        leverBoards: [],
        ashbyBoards: [],
        getOnBoardEnabled: true,
      }
    : options;

  const fetchPromises: Array<Promise<DiscoveredJob[]>> = [
    fetchRemotiveJobs(),
    fetchRemoteOkJobs(),
    fetchArbeitnowJobs(),
    ...(config.getOnBoardEnabled !== false ? [fetchGetOnBoardJobs()] : []),
    ...config.greenhouseBoards.map((board) => fetchGreenhouseBoardJobs(board)),
    ...(config.leverBoards ?? []).map((board) => fetchLeverBoardJobs(board)),
    ...(config.ashbyBoards ?? []).map((board) => fetchAshbyBoardJobs(board)),
  ];

  const batches = await Promise.all(fetchPromises);
  const seenUrls = new Set<string>();
  const uniqueRelevantJobs: DiscoveredJob[] = [];

  for (const job of batches.flat()) {
    if (!isCandidateRelevantJob(job)) {
      continue;
    }
    const rawUrl = job.applyUrl.trim();
    if (!rawUrl) {
      continue;
    }
    let normalizedUrl = rawUrl;
    try {
      const parsed = new URL(rawUrl);
      normalizedUrl = `${parsed.protocol.toLowerCase()}//${parsed.host.toLowerCase()}${parsed.pathname}${parsed.search}${parsed.hash}`;
    } catch {
      normalizedUrl = rawUrl;
    }
    if (seenUrls.has(normalizedUrl)) {
      continue;
    }
    seenUrls.add(normalizedUrl);
    uniqueRelevantJobs.push(job);
  }

  return uniqueRelevantJobs;
}

function isBlockedHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }
  if (/^(10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[0-1])\.)/.test(lower)) {
    return true;
  }
  return false;
}

export async function fetchJobFromUrl(rawUrl: string): Promise<{
  url: string;
  titleHint: string | null;
  text: string;
}> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('URL inválida. Debe comenzar con http:// o https://');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Solo se permiten URLs http:// o https://');
  }

  if (isBlockedHostname(parsed.hostname)) {
    throw new Error('Host no permitido por seguridad.');
  }

  const html = await fetchTextWithTimeout(parsed.toString(), DEFAULT_TIMEOUT_MS);
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const titleHint = titleMatch?.[1] ? stripHtmlToText(titleMatch[1]).slice(0, 140) : null;
  const text = stripHtmlToText(html).slice(0, 15_000);

  if (text.length < 80) {
    throw new Error(
      'La página devolvió muy poco texto (puede requerir JavaScript o login). Pega directamente la descripción con /vacante <texto>.',
    );
  }

  return {
    url: parsed.toString(),
    titleHint,
    text,
  };
}
