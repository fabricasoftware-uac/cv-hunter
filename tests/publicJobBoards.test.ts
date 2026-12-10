import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  discoverRemoteJuniorJobs,
  fetchAshbyBoardJobs,
  fetchGetOnBoardJobs,
  fetchLeverBoardJobs,
  isCandidateRelevantJob,
  isGeographicallyEligibleForLatam,
  stripHtmlToText,
} from '../src/sourcing/publicJobBoards.js';

function makeJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Geographic Eligibility Filter (LATAM / Colombia)', () => {
  it('accepts LATAM, Colombia, Americas, Worldwide, Anywhere and generic Remote locations', () => {
    const acceptedLocations = [
      'Remote',
      'Remote (Worldwide)',
      'LATAM Remote',
      'Remote - Americas',
      'Colombia',
      'Remote (US / LATAM)',
      'Anywhere',
    ];

    for (const location of acceptedLocations) {
      expect(isGeographicallyEligibleForLatam(location), `Expected "${location}" to be accepted`).toBe(
        true,
      );
    }
  });

  it('rejects US-only, EU-only, UK, Canada, and non-Colombia country-restricted locations', () => {
    const rejectedLocations = [
      'Remote (US Only)',
      'USA',
      'United States (Remote)',
      'Remote - EU',
      'Berlin, Germany',
      'London, UK',
      'Canada (Remote)',
      'Chile',
    ];

    for (const location of rejectedLocations) {
      expect(isGeographicallyEligibleForLatam(location), `Expected "${location}" to be rejected`).toBe(
        false,
      );
    }
  });

  it('rejects jobs with explicit US-only or regional work authorization clauses in description', () => {
    expect(
      isGeographicallyEligibleForLatam(
        'Remote',
        'Junior Software Engineer',
        'Candidates must be authorized to work in the United States without sponsorship.',
      ),
    ).toBe(false);

    expect(
      isGeographicallyEligibleForLatam(
        'Remote - Americas',
        'Full-Stack Developer',
        'This position is open to US residents only due to payroll requirements.',
      ),
    ).toBe(false);

    expect(
      isGeographicallyEligibleForLatam(
        'Remote (Worldwide)',
        'Backend Engineer',
        'Applicants must be located in Germany to qualify.',
      ),
    ).toBe(false);
  });

  it('rejects US-restricted roles even when the role title contains "Global" (e.g. Global Payments)', () => {
    expect(
      isGeographicallyEligibleForLatam(
        'United States',
        'Junior Software Engineer, Global Payments',
      ),
    ).toBe(false);

    expect(
      isCandidateRelevantJob({
        roleTitle: 'Junior Software Engineer, Global Payments',
        location: 'United States',
        isRemote: true,
      }),
    ).toBe(false);
  });
});

describe('Public Job Boards Pre-Filter', () => {
  it('accepts remote Junior / Entry / Full-Stack / Backend / AI jobs in eligible regions', () => {
    const acceptedCases = [
      {
        roleTitle: 'Junior Full-Stack Software Engineer',
        location: 'Remote',
        isRemote: true,
        tags: ['typescript', 'react'],
      },
      {
        roleTitle: 'Junior Full-Stack Software Engineer',
        location: 'Remote (Worldwide)',
        isRemote: true,
        tags: ['typescript', 'react'],
      },
      {
        roleTitle: 'Associate Backend Developer (Node.js)',
        location: 'LATAM Remote',
        isRemote: false,
        tags: ['node', 'postgresql'],
      },
      {
        roleTitle: 'Software Developer',
        location: 'Remote - Americas',
        isRemote: true,
        tags: ['next.js'],
      },
      {
        roleTitle: 'Backend Developer',
        location: 'Colombia',
        isRemote: true,
        tags: ['typescript'],
      },
      {
        roleTitle: 'Full-Stack Developer',
        location: 'Remote (US / LATAM)',
        isRemote: true,
        tags: ['react'],
      },
      {
        roleTitle: 'AI Engineer - Entry Level',
        location: 'Anywhere',
        isRemote: true,
        tags: ['llm'],
      },
    ];

    for (const job of acceptedCases) {
      expect(isCandidateRelevantJob(job), `Expected job at "${job.location}" to be accepted`).toBe(
        true,
      );
    }
  });

  it('rejects remote Junior roles restricted to US, EU, UK, Canada, Chile or US work auth in description', () => {
    const rejectedLocations = [
      'Remote (US Only)',
      'USA',
      'United States (Remote)',
      'Remote - EU',
      'Berlin, Germany',
      'London, UK',
      'Canada (Remote)',
      'Chile',
    ];

    for (const location of rejectedLocations) {
      expect(
        isCandidateRelevantJob({
          roleTitle: 'Junior Full-Stack Software Engineer',
          location,
          isRemote: true,
          tags: ['typescript', 'node'],
        }),
        `Expected location "${location}" to be rejected`,
      ).toBe(false);
    }

    expect(
      isCandidateRelevantJob({
        roleTitle: 'Junior Backend Developer',
        location: 'Remote',
        isRemote: true,
        tags: ['node', 'typescript'],
        rawDescription: 'Applicants must be authorized to work in the United States.',
      }),
    ).toBe(false);

    expect(
      isCandidateRelevantJob({
        roleTitle: 'Junior AI Engineer',
        location: 'Remote',
        isRemote: true,
        tags: ['llm'],
        rawDescription: 'US residents only. Competitive salary.',
      }),
    ).toBe(false);
  });

  it('rejects Senior, Staff, Principal, Director, VP and Manager roles', () => {
    const seniorTitles = [
      'Senior Software Engineer',
      'Staff Backend Engineer',
      'Principal AI Architect',
      'Engineering Manager',
      'Director of Engineering',
      'VP of Technology',
      'Sr. Full-Stack Developer',
      'Tech Lead',
    ];

    for (const roleTitle of seniorTitles) {
      expect(
        isCandidateRelevantJob({
          roleTitle,
          location: 'Remote',
          isRemote: true,
          tags: ['typescript', 'node'],
        }),
      ).toBe(false);
    }
  });

  it('rejects non-remote onsite positions and unrelated non-engineering roles', () => {
    expect(
      isCandidateRelevantJob({
        roleTitle: 'Junior Software Engineer',
        location: 'Berlin, Germany (On-site)',
        isRemote: false,
        tags: ['typescript'],
      }),
    ).toBe(false);

    expect(
      isCandidateRelevantJob({
        roleTitle: 'Account Executive',
        location: 'Remote (Worldwide)',
        isRemote: true,
        tags: ['sales', 'b2b'],
      }),
    ).toBe(false);
  });

  it('strips HTML tags and scripts cleanly', () => {
    const text = stripHtmlToText(
      '<html><head><script>alert(1)</script><style>body{}</style></head><body><h1>Backend Engineer</h1><p>TypeScript &amp; Node.js</p></body></html>',
    );
    expect(text).toContain('Backend Engineer');
    expect(text).toContain('TypeScript & Node.js');
    expect(text).not.toContain('alert(1)');
    expect(text).not.toContain('<h1>');
  });
});

describe('Job Board Connectors (GetOnBoard, Lever, Ashby & Discovery)', () => {
  it('fetches and maps GetOnBoard jobs handling fully_remote vs remote_local (Chile only vs Colombia)', async () => {
    const fetchMock = vi.fn(async (input: string | URL) => {
      const url = String(input);
      if (url.includes('/categories/programming/jobs')) {
        return makeJsonResponse({
          data: [
            {
              id: 'gob-1',
              attributes: {
                title: 'Junior Full-Stack Developer',
                description: '<p>Build TypeScript and Next.js products for LATAM.</p>',
                functions: '<p>Develop REST APIs.</p>',
                remote: true,
                remote_modality: 'fully_remote',
                remote_zone: 'Remote (LATAM)',
                countries: ['Remote'],
                company: { data: { attributes: { name: 'LatamTech' } } },
              },
              links: { public_url: 'https://www.getonbrd.com/jobs/programming-junior-full-stack' },
            },
            {
              id: 'gob-2',
              attributes: {
                title: 'Junior Backend Developer',
                description: '<p>Node.js backend role.</p>',
                remote: true,
                remote_modality: 'remote_local',
                remote_zone: null,
                countries: ['Chile'],
                company: { data: { attributes: { name: 'ChileCorp' } } },
              },
              links: { public_url: 'https://www.getonbrd.com/jobs/programming-chile-only' },
            },
            {
              id: 'gob-3',
              attributes: {
                title: 'Junior Node.js Engineer',
                description: '<p>Node.js and PostgreSQL engineering.</p>',
                remote: true,
                remote_modality: 'remote_local',
                remote_zone: null,
                countries: ['Colombia', 'Chile'],
                company: { data: { attributes: { name: 'AndesSoft' } } },
              },
              links: { public_url: 'https://www.getonbrd.com/jobs/programming-colombia-local' },
            },
          ],
        });
      }

      if (url.includes('/categories/machine-learning-ai/jobs')) {
        return makeJsonResponse({
          data: [
            {
              id: 'gob-4',
              attributes: {
                title: 'AI Engineer Junior',
                description: '<p>Build LLM agents on-site.</p>',
                remote: false,
                remote_modality: 'no_remote',
                countries: ['Colombia'],
                company: { data: { attributes: { name: 'BogotaAI' } } },
              },
              links: { public_url: 'https://www.getonbrd.com/jobs/ai-onsite' },
            },
          ],
        });
      }

      return makeJsonResponse({}, 404);
    });

    vi.stubGlobal('fetch', fetchMock);

    const jobs = await fetchGetOnBoardJobs();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(jobs).toHaveLength(4);

    const fullyRemote = jobs.find((j) => j.company === 'LatamTech');
    expect(fullyRemote).toBeDefined();
    expect(fullyRemote?.source).toBe('getonboard');
    expect(fullyRemote?.isRemote).toBe(true);
    expect(fullyRemote?.location).toBe('Remote (LATAM)');
    expect(fullyRemote?.rawDescription).toContain('Build TypeScript and Next.js products');
    expect(fullyRemote?.rawDescription).toContain('Develop REST APIs.');
    expect(isCandidateRelevantJob(fullyRemote!)).toBe(true);

    const chileOnly = jobs.find((j) => j.company === 'ChileCorp');
    expect(chileOnly).toBeDefined();
    expect(chileOnly?.isRemote).toBe(true);
    expect(chileOnly?.location).toBe('Chile only');
    expect(isCandidateRelevantJob(chileOnly!)).toBe(false);

    const colombiaLocal = jobs.find((j) => j.company === 'AndesSoft');
    expect(colombiaLocal).toBeDefined();
    expect(colombiaLocal?.isRemote).toBe(true);
    expect(colombiaLocal?.location).toBe('Colombia, Chile');
    expect(isCandidateRelevantJob(colombiaLocal!)).toBe(true);

    const onsite = jobs.find((j) => j.company === 'BogotaAI');
    expect(onsite).toBeDefined();
    expect(onsite?.isRemote).toBe(false);
    expect(onsite?.location).toBe('Colombia');
    expect(isCandidateRelevantJob(onsite!)).toBe(false);
  });

  it('fetches and maps Lever board jobs and rejects invalid slugs without calling fetch', async () => {
    const fetchMock = vi.fn(async (_input: string | URL, _init?: RequestInit) =>
      makeJsonResponse([
        {
          text: 'Junior Backend Engineer (TypeScript)',
          hostedUrl: 'https://jobs.lever.co/acme/123',
          workplaceType: 'remote',
          categories: {
            location: 'Remote - Americas',
            department: 'Engineering',
            team: 'Platform',
          },
          descriptionPlain: 'Build scalable Node.js microservices.',
          lists: [{ text: 'Requirements', content: '<li>TypeScript</li><li>PostgreSQL</li>' }],
          additionalPlain: 'Great LATAM benefits.',
        },
        {
          // Missing description should be skipped
          text: 'Incomplete Role',
          hostedUrl: 'https://jobs.lever.co/acme/999',
        },
      ]),
    );

    vi.stubGlobal('fetch', fetchMock);

    // Invalid slugs should return [] without fetching
    expect(await fetchLeverBoardJobs('../etc/passwd')).toEqual([]);
    expect(await fetchLeverBoardJobs('bad slug')).toEqual([]);
    expect(await fetchLeverBoardJobs('')).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();

    const jobs = await fetchLeverBoardJobs('Acme');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
      'https://api.lever.co/v0/postings/acme?mode=json',
    );
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({
      source: 'lever',
      company: 'Acme',
      roleTitle: 'Junior Backend Engineer (TypeScript)',
      location: 'Remote - Americas',
      isRemote: true,
      applyUrl: 'https://jobs.lever.co/acme/123',
      tags: ['Engineering', 'Platform'],
    });
    expect(jobs[0]?.rawDescription).toContain('Build scalable Node.js microservices.');
    expect(jobs[0]?.rawDescription).toContain('Requirements');
    expect(jobs[0]?.rawDescription).toContain('TypeScript');
    expect(jobs[0]?.rawDescription).toContain('Great LATAM benefits.');
  });

  it('fetches and maps Ashby board jobs and rejects invalid slugs without calling fetch', async () => {
    const fetchMock = vi.fn(async (_input: string | URL, _init?: RequestInit) =>
      makeJsonResponse({
        jobs: [
          {
            title: 'Software Engineer - Full Stack',
            jobUrl: 'https://jobs.ashbyhq.com/linear/abc',
            location: 'Remote (Worldwide)',
            isRemote: true,
            descriptionHtml: '<p>Work with <strong>TypeScript</strong> and React.</p>',
            department: 'Engineering',
            team: 'Core',
          },
          {
            // Missing URL should be skipped
            title: 'No URL Job',
            descriptionPlain: 'Some description',
          },
        ],
      }),
    );

    vi.stubGlobal('fetch', fetchMock);

    expect(await fetchAshbyBoardJobs('invalid/slug')).toEqual([]);
    expect(await fetchAshbyBoardJobs('slug with space')).toEqual([]);
    expect(await fetchAshbyBoardJobs('')).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();

    const jobs = await fetchAshbyBoardJobs('linear');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
      'https://api.ashbyhq.com/posting-api/job-board/linear',
    );
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({
      source: 'ashby',
      company: 'Linear',
      roleTitle: 'Software Engineer - Full Stack',
      location: 'Remote (Worldwide)',
      isRemote: true,
      applyUrl: 'https://jobs.ashbyhq.com/linear/abc',
      tags: ['Engineering', 'Core'],
    });
    expect(jobs[0]?.rawDescription).toContain('Work with TypeScript and React.');
    expect(jobs[0]?.rawDescription).not.toContain('<p>');
  });

  it('deduplicates discovered jobs by applyUrl (case-insensitive) and filters non-LATAM/Senior roles', async () => {
    const fetchMock = vi.fn(async (input: string | URL) => {
      const url = String(input);

      if (url.includes('remotive.com')) {
        return makeJsonResponse({
          jobs: [
            {
              title: 'Junior Full-Stack Engineer',
              company_name: 'SharedCo',
              candidate_required_location: 'Worldwide',
              url: 'https://sharedco.dev/jobs/junior-1',
              description: '<p>TypeScript and Node.js remote role.</p>',
              tags: ['typescript'],
            },
            {
              title: 'Junior React Developer',
              company_name: 'UsOnlyCo',
              candidate_required_location: 'Remote (US Only)',
              url: 'https://usonly.dev/jobs/1',
              description: '<p>US only role.</p>',
              tags: ['react'],
            },
          ],
        });
      }

      if (url.includes('remoteok.com')) {
        return makeJsonResponse([
          { legal: 'header-item' },
          {
            position: 'Junior Full-Stack Engineer',
            company: 'SharedCo',
            location: 'Worldwide',
            apply_url: '  HTTPS://SHAREDCO.DEV/jobs/junior-1  ',
            description: '<p>Duplicate job across boards.</p>',
            tags: ['typescript'],
          },
        ]);
      }

      if (url.includes('arbeitnow.com')) {
        return makeJsonResponse({ data: [] });
      }

      if (url.includes('getonbrd.com/api/v0/categories/programming')) {
        return makeJsonResponse({
          data: [
            {
              id: 'gob-valid',
              attributes: {
                title: 'Junior Backend Developer',
                description: '<p>Node.js and PostgreSQL.</p>',
                remote: true,
                remote_modality: 'fully_remote',
                remote_zone: 'Remote (LATAM)',
                countries: ['Remote'],
                company: { data: { attributes: { name: 'LatamDev' } } },
              },
              links: { public_url: 'https://www.getonbrd.com/jobs/latamdev-backend' },
            },
            {
              id: 'gob-chile',
              attributes: {
                title: 'Junior Backend Developer',
                description: '<p>Chile only.</p>',
                remote: true,
                remote_modality: 'remote_local',
                countries: ['Chile'],
                company: { data: { attributes: { name: 'ChileOnly' } } },
              },
              links: { public_url: 'https://www.getonbrd.com/jobs/chile-only' },
            },
          ],
        });
      }

      if (url.includes('getonbrd.com/api/v0/categories/machine-learning-ai')) {
        return makeJsonResponse({ data: [] });
      }

      if (url.includes('api.lever.co/v0/postings/leverco')) {
        return makeJsonResponse([
          {
            text: 'Associate AI Engineer',
            hostedUrl: 'https://jobs.lever.co/leverco/ai-1',
            workplaceType: 'remote',
            categories: { location: 'LATAM Remote' },
            descriptionPlain: 'Build agentic LLM pipelines with TypeScript.',
          },
          {
            text: 'Senior Software Engineer',
            hostedUrl: 'https://jobs.lever.co/leverco/senior-1',
            workplaceType: 'remote',
            categories: { location: 'Worldwide' },
            descriptionPlain: 'Senior role should be excluded.',
          },
        ]);
      }

      if (url.includes('api.ashbyhq.com/posting-api/job-board/ashbyco')) {
        return makeJsonResponse({
          jobs: [
            {
              title: 'Associate AI Engineer',
              jobUrl: 'https://jobs.lever.co/leverco/ai-1', // duplicate of Lever URL
              location: 'LATAM Remote',
              isRemote: true,
              descriptionPlain: 'Duplicate URL across ATS.',
            },
            {
              title: 'Junior Software Developer',
              jobUrl: 'https://jobs.ashbyhq.com/ashbyco/jr-1',
              location: 'Remote (Americas)',
              isRemote: true,
              descriptionPlain: 'TypeScript & Next.js developer.',
            },
          ],
        });
      }

      return makeJsonResponse({}, 404);
    });

    vi.stubGlobal('fetch', fetchMock);

    const discovered = await discoverRemoteJuniorJobs({
      greenhouseBoards: [],
      leverBoards: ['leverco'],
      ashbyBoards: ['ashbyco'],
      getOnBoardEnabled: true,
    });

    const urls = discovered.map((j) => j.applyUrl);
    expect(urls).toEqual([
      'https://sharedco.dev/jobs/junior-1',
      'https://www.getonbrd.com/jobs/latamdev-backend',
      'https://jobs.lever.co/leverco/ai-1',
      'https://jobs.ashbyhq.com/ashbyco/jr-1',
    ]);
    expect(discovered).toHaveLength(4);
  });
});
