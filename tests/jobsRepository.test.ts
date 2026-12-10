import { describe, expect, it } from 'vitest';
import { computeExternalHash } from '../src/db/jobsRepository.js';

describe('computeExternalHash (RFC 3986 URL normalization)', () => {
  it('produces the same hash for scheme and host case differences', () => {
    const upperHost = computeExternalHash({
      source: 'lever',
      applyUrl: 'https://EXAMPLE.COM/jobs/AbC?id=1',
      company: 'Example',
      roleTitle: 'Junior Engineer',
    });
    const lowerHost = computeExternalHash({
      source: 'lever',
      applyUrl: 'https://example.com/jobs/AbC?id=1',
      company: 'Example',
      roleTitle: 'Junior Engineer',
    });
    const upperSchemeAndWhitespace = computeExternalHash({
      source: 'lever',
      applyUrl: '  HTTPS://ExAmPlE.CoM/jobs/AbC?id=1  ',
      company: 'Example',
      roleTitle: 'Junior Engineer',
    });

    expect(upperHost).toBe(lowerHost);
    expect(upperSchemeAndWhitespace).toBe(lowerHost);
  });

  it('produces distinct hashes when URL path case differs (case-sensitive per RFC 3986)', () => {
    const mixedCasePath = computeExternalHash({
      source: 'ashby',
      applyUrl: 'https://example.com/jobs/AbC',
      company: 'Example',
      roleTitle: 'Junior Engineer',
    });
    const lowerCasePath = computeExternalHash({
      source: 'ashby',
      applyUrl: 'https://example.com/jobs/abc',
      company: 'Example',
      roleTitle: 'Junior Engineer',
    });

    expect(mixedCasePath).not.toBe(lowerCasePath);
  });

  it('produces distinct hashes when URL query case differs (case-sensitive)', () => {
    const mixedCaseQuery = computeExternalHash({
      source: 'greenhouse',
      applyUrl: 'https://example.com/jobs?id=AbC',
      company: 'Example',
      roleTitle: 'Junior Engineer',
    });
    const lowerCaseQuery = computeExternalHash({
      source: 'greenhouse',
      applyUrl: 'https://example.com/jobs?id=abc',
      company: 'Example',
      roleTitle: 'Junior Engineer',
    });

    expect(mixedCaseQuery).not.toBe(lowerCaseQuery);
  });

  it('produces distinct hashes across different sources for the same URL and handles fallback without applyUrl', () => {
    const leverHash = computeExternalHash({
      source: 'lever',
      applyUrl: 'https://example.com/jobs/AbC',
      company: 'Example',
      roleTitle: 'Junior Engineer',
    });
    const ashbyHash = computeExternalHash({
      source: 'ashby',
      applyUrl: 'https://example.com/jobs/AbC',
      company: 'Example',
      roleTitle: 'Junior Engineer',
    });
    expect(leverHash).not.toBe(ashbyHash);

    const noUrlA = computeExternalHash({
      source: 'manual',
      applyUrl: null,
      company: 'Acme Corp',
      roleTitle: 'Junior Backend Developer',
      rawDescription: 'Build Node.js APIs.',
    });
    const noUrlB = computeExternalHash({
      source: 'manual',
      applyUrl: '   ',
      company: '  acme corp ',
      roleTitle: 'junior backend developer',
      rawDescription: 'build node.js apis.',
    });
    expect(noUrlA).toBe(noUrlB);
  });
});
