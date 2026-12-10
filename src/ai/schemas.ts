import { z } from 'zod';

export const jobLanguageSchema = z.enum(['es', 'en']);
export type JobLanguage = z.infer<typeof jobLanguageSchema>;

export const jobSourceSchema = z.enum([
  'remotive',
  'remoteok',
  'arbeitnow',
  'getonboard',
  'greenhouse',
  'lever',
  'ashby',
  'manual',
]);
export type JobSource = z.infer<typeof jobSourceSchema>;

export const applicationStatusSchema = z.enum([
  'discovered',
  'skipped_low_score',
  'pending_review',
  'applied',
  'interview',
  'rejected',
  'offer',
  'discarded',
]);
export type ApplicationStatus = z.infer<typeof applicationStatusSchema>;

export const scoringResultSchema = z.object({
  company: z.string().trim().min(1),
  roleTitle: z.string().trim().min(1),
  location: z.string().trim().min(1).default('Remote'),
  isRemote: z.boolean(),
  language: jobLanguageSchema,
  contactEmail: z
    .union([z.string().trim().email(), z.literal(''), z.null()])
    .optional()
    .transform((val) => (val && val.length > 0 ? val : null))
    .catch(null),
  matchScore: z.coerce.number().int().min(0).max(100),
  matchSummary: z.string().trim().min(10),
  strengths: z.array(z.string().trim().min(1)).min(1).max(6),
  gaps: z.array(z.string().trim().min(1)).max(6).default([]),
  recommendedAction: z.enum(['apply', 'skip']),
});
export type ScoringResult = z.infer<typeof scoringResultSchema>;

export const tailoredExperienceItemSchema = z.object({
  role: z.string().trim().min(1),
  company: z.string().trim().min(1),
  location: z.string().trim().min(1),
  period: z.string().trim().min(1),
  bullets: z.array(z.string().trim().min(5)).min(2).max(4),
});

export const tailoredProjectItemSchema = z.object({
  name: z.string().trim().min(1),
  techStack: z.string().trim().min(2),
  description: z.string().trim().min(10),
});

export const tailoredSkillGroupSchema = z.object({
  category: z.string().trim().min(1),
  items: z.array(z.string().trim().min(1)).min(1),
});

export const tailoredEducationItemSchema = z.object({
  degree: z.string().trim().min(1),
  institution: z.string().trim().min(1),
  period: z.string().trim().min(1),
  location: z.string().trim().min(1),
});

export const tailoredCvSchema = z.object({
  headline: z.string().trim().min(5).max(140),
  summary: z.string().trim().min(20).max(600),
  experience: z.array(tailoredExperienceItemSchema).min(1).max(3),
  projects: z.array(tailoredProjectItemSchema).min(1).max(4),
  skills: z.array(tailoredSkillGroupSchema).min(1).max(6),
  education: z.array(tailoredEducationItemSchema).min(1).max(3),
});
export type TailoredCv = z.infer<typeof tailoredCvSchema>;

export const qaSnippetSchema = z.object({
  question: z.string().trim().min(3),
  answer: z.string().trim().min(5),
});
export type QaSnippet = z.infer<typeof qaSnippetSchema>;

export const tailorResultSchema = z.object({
  tailoredCv: tailoredCvSchema,
  coverLetter: z.string().trim().min(30),
  recruiterDm: z.string().trim().min(20).max(300),
  qaSnippets: z.array(qaSnippetSchema).min(1).max(5),
});
export type TailorResult = z.infer<typeof tailorResultSchema>;
