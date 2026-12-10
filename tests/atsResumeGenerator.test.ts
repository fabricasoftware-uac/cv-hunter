import { describe, expect, it } from 'vitest';
import type { TailoredCv } from '../src/ai/schemas.js';
import { MASTER_PROFILE } from '../src/config/masterProfile.js';
import { buildResumeFilename, generateAtsResumePdf } from '../src/pdf/atsResumeGenerator.js';

const SAMPLE_CV: TailoredCv = {
  headline: 'Full-Stack Software Engineer | TypeScript, Node.js, Next.js & AI',
  summary:
    'Software Engineer with production experience building scalable web applications, REST APIs, and agentic AI automation pipelines. Founder & CEO of FabSoft and Tech Lead of the Software Factory at Corporación Universitaria Autónoma del Cauca.',
  experience: MASTER_PROFILE.experience.map((e) => ({
    role: e.role,
    company: e.company,
    location: e.location,
    period: e.period,
    bullets: [...e.highlights],
  })),
  projects: MASTER_PROFILE.projects.slice(0, 3).map((p) => ({
    name: p.name,
    techStack: p.techStack.join(', '),
    description: p.description,
  })),
  skills: MASTER_PROFILE.skills.map((s) => ({
    category: s.category,
    items: [...s.items],
  })),
  education: MASTER_PROFILE.education.map((ed) => ({
    degree: ed.degree,
    institution: ed.institution,
    period: ed.period,
    location: ed.location,
  })),
};

describe('ATS Resume PDF Generator', () => {
  it('generates a valid single-page PDF in English', async () => {
    const buffer = await generateAtsResumePdf(SAMPLE_CV, 'en');
    const header = buffer.subarray(0, 5).toString('ascii');
    const rawPdf = buffer.toString('latin1');

    expect(header).toBe('%PDF-');
    expect(buffer.length).toBeGreaterThan(2000);
    expect(rawPdf).toContain('/Count 1');
  });

  it('generates a valid single-page PDF in Spanish', async () => {
    const buffer = await generateAtsResumePdf(SAMPLE_CV, 'es');
    const header = buffer.subarray(0, 5).toString('ascii');
    const rawPdf = buffer.toString('latin1');

    expect(header).toBe('%PDF-');
    expect(buffer.length).toBeGreaterThan(2000);
    expect(rawPdf).toContain('/Count 1');
  });

  it('builds sanitized ATS filenames', () => {
    const filename = buildResumeFilename('Corporación Autónoma / Tech', 'Junior Full-Stack Engineer (Node.js)');
    expect(filename).toMatch(/^CV_Salomon_Montilla_[A-Za-z0-9_]+\.pdf$/);
    expect(filename).not.toContain(' ');
    expect(filename).not.toContain('/');
  });
});
