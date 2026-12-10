import { describe, expect, it } from 'vitest';
import {
  jobSourceSchema,
  scoringResultSchema,
  tailorResultSchema,
} from '../src/ai/schemas.js';

const BASE_TAILOR_RESULT = {
  tailoredCv: {
    headline: 'Full-Stack Software Engineer (TypeScript & AI)',
    summary:
      'Software Engineer with hands-on production experience building TypeScript/Node.js APIs, Next.js apps, and agentic AI workflows.',
    experience: [
      {
        role: 'CEO & Founder',
        company: 'FabSoft (fabsoft.app)',
        location: 'Remote',
        period: '2025 – Present',
        bullets: [
          'Lead custom software factory and AI automation studio delivering production systems weekly.',
          'Architected SpartanBot and Xeiva using TypeScript, Next.js, Node.js, and PostgreSQL.',
        ],
      },
    ],
    projects: [
      {
        name: 'SpartanBot',
        techStack: 'TypeScript, Node.js, Next.js, PostgreSQL',
        description: '24/7 AI WhatsApp automation platform for sales and scheduling.',
      },
    ],
    skills: [
      {
        category: 'Backend & APIs',
        items: ['Node.js', 'Fastify', 'REST APIs', 'Zod'],
      },
    ],
    education: [
      {
        degree: 'Ingeniería de Software y Computación',
        institution: 'Corporación Universitaria Autónoma del Cauca',
        period: '2024 – 2027',
        location: 'Popayán, Colombia',
      },
    ],
  },
  coverLetter:
    'Hello team, I am Salomón Montilla, Founder of FabSoft and Software Engineering student with production experience in TypeScript, Node.js, and Next.js.',
  recruiterDm:
    'Hi! Saw the Junior Full-Stack role — I ship TypeScript, Next.js & AI agents in production at FabSoft and would love to connect.',
  qaSnippets: [
    {
      question: 'Why are you interested in this role?',
      answer: 'I enjoy shipping production TypeScript and AI systems remotely.',
    },
  ],
};

describe('AI Zod Schemas', () => {
  it('validates a complete scoringResult payload', () => {
    const parsed = scoringResultSchema.parse({
      company: 'Vercel',
      roleTitle: 'Junior Software Engineer',
      location: 'Remote (Americas)',
      isRemote: true,
      language: 'en',
      contactEmail: 'jobs@vercel.com',
      matchScore: 88,
      matchSummary: 'Excelente ajuste por experiencia real en Next.js, TypeScript y liderazgo en FabSoft.',
      strengths: ['Next.js & TypeScript en producción', 'Experiencia con agentes IA'],
      gaps: ['Menor experiencia en Rust'],
      recommendedAction: 'apply',
    });

    expect(parsed.matchScore).toBe(88);
    expect(parsed.contactEmail).toBe('jobs@vercel.com');
    expect(parsed.language).toBe('en');
  });

  it('normalizes invalid or empty contactEmail to null', () => {
    const parsed = scoringResultSchema.parse({
      company: 'Acme',
      roleTitle: 'Backend Developer',
      isRemote: true,
      language: 'es',
      contactEmail: 'not-an-email',
      matchScore: 76,
      matchSummary: 'Buen ajuste en Node.js y PostgreSQL para posición remota.',
      strengths: ['Node.js y Fastify'],
      gaps: [],
      recommendedAction: 'apply',
    });

    expect(parsed.contactEmail).toBeNull();
  });

  it('rejects out-of-range matchScore', () => {
    const result = scoringResultSchema.safeParse({
      company: 'Acme',
      roleTitle: 'Backend Developer',
      isRemote: true,
      language: 'es',
      matchScore: 150,
      matchSummary: 'Score fuera de rango.',
      strengths: ['Node.js'],
      gaps: [],
      recommendedAction: 'apply',
    });

    expect(result.success).toBe(false);
  });

  it('validates a complete tailorResult payload including recruiterDm', () => {
    const parsed = tailorResultSchema.parse(BASE_TAILOR_RESULT);

    expect(parsed.tailoredCv.experience).toHaveLength(1);
    expect(parsed.qaSnippets).toHaveLength(1);
    expect(parsed.recruiterDm).toBe(BASE_TAILOR_RESULT.recruiterDm);
  });

  it('accepts recruiterDm at exact min (20) and max (300) lengths', () => {
    const minValid = tailorResultSchema.safeParse({
      ...BASE_TAILOR_RESULT,
      recruiterDm: 'a'.repeat(20),
    });
    const maxValid = tailorResultSchema.safeParse({
      ...BASE_TAILOR_RESULT,
      recruiterDm: 'b'.repeat(300),
    });

    expect(minValid.success).toBe(true);
    expect(maxValid.success).toBe(true);
  });

  it('rejects recruiterDm that is too short (<20 chars) or missing', () => {
    const tooShort = tailorResultSchema.safeParse({
      ...BASE_TAILOR_RESULT,
      recruiterDm: 'Too short DM!',
    });
    const whitespacePaddedShort = tailorResultSchema.safeParse({
      ...BASE_TAILOR_RESULT,
      recruiterDm: '       hi there       ',
    });
    const missing = tailorResultSchema.safeParse({
      tailoredCv: BASE_TAILOR_RESULT.tailoredCv,
      coverLetter: BASE_TAILOR_RESULT.coverLetter,
      qaSnippets: BASE_TAILOR_RESULT.qaSnippets,
    });

    expect(tooShort.success).toBe(false);
    expect(whitespacePaddedShort.success).toBe(false);
    expect(missing.success).toBe(false);
  });

  it('rejects recruiterDm that is too long (>300 chars)', () => {
    const tooLong = tailorResultSchema.safeParse({
      ...BASE_TAILOR_RESULT,
      recruiterDm: 'x'.repeat(301),
    });

    expect(tooLong.success).toBe(false);
  });

  it('validates supported jobSourceSchema values including getonboard, lever and ashby', () => {
    const validSources = [
      'remotive',
      'remoteok',
      'arbeitnow',
      'getonboard',
      'greenhouse',
      'lever',
      'ashby',
      'manual',
    ] as const;

    for (const source of validSources) {
      expect(jobSourceSchema.parse(source)).toBe(source);
    }

    const invalidSources = ['linkedin', 'indeed', 'wellfound', 'GETONBOARD', ''];
    for (const invalid of invalidSources) {
      expect(jobSourceSchema.safeParse(invalid).success).toBe(false);
    }
  });
});
