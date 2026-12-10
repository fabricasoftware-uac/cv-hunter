import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { TailoredCv } from '../ai/schemas.js';
import { MASTER_PROFILE } from '../config/masterProfile.js';
import { generateAtsResumePdf } from '../pdf/atsResumeGenerator.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const OUTPUT_DIR = path.resolve(__dirname, '../../preview-output');

const DEMO_CV_ES: TailoredCv = {
  headline: 'Ingeniero de Software Full-Stack & Especialista en Automatización con IA',
  summary:
    'Ingeniero de Software en formación con experiencia real en producción liderando arquitectura, apps Full-Stack, APIs REST y pipelines agénticos con IA. Fundador de FabSoft y Tech Lead de la Fábrica de Software en Uniautónoma del Cauca.',
  experience: [
    {
      role: 'Fundador e Ingeniero Full-Stack',
      company: 'FabSoft (fabsoft.app)',
      location: 'Remoto',
      period: '2025 – Presente',
      bullets: [
        'Lidero fábrica de software y automatización IA, entregando plataformas web en producción para clientes reales (proinserco.org, lavienaturelleshop.com, genix.fabsoft.app).',
        'Diseñé y lancé SpartanBot (WhatsApp IA 24/7) y Xeiva (PWA offline-first para restaurantes usada en tiempo real por 8+ meseros y administradores).',
        'Construí microservicios en TypeScript, Node.js, Fastify, PostgreSQL, OpenRouter LLMs, Cloudflare R2 y Docker/Coolify CI/CD.',
      ],
    },
    {
      role: 'Tech Lead de Fábrica de Software',
      company: 'Corporación Universitaria Autónoma del Cauca',
      location: 'Popayán, Colombia',
      period: '2026 – Presente',
      bullets: [
        'Coordino un equipo de 3 desarrolladores en proyectos institucionales y de emprendedores, definiendo arquitectura técnica y sprints.',
        'Lideré TransfoEdu (IA + HITL), usada por 5+ coordinadores académicos y reduciendo el proceso de homologación de 2 semanas a ~30 minutos.',
        'Dirigí la transformación digital del Consultorio Jurídico de un flujo 100% manual a una plataforma web usada por 100+ estudiantes y supervisores.',
      ],
    },
    {
      role: 'Asistente Técnico de Desarrollo',
      company: 'Corporación Universitaria Autónoma del Cauca',
      location: 'Popayán, Colombia',
      period: '2025 – 2026',
      bullets: [
        'Desarrollé aplicaciones web Full-Stack, APIs REST y servicios backend para plataformas académicas y administrativas.',
        'Gestioné despliegues cloud, automatización de procesos y mantenimiento evolutivo de sistemas institucionales.',
      ],
    },
  ],
  projects: [
    {
      name: 'Pipeline Agéntico HITL de Redes Sociales',
      techStack: 'TypeScript, Node.js 22, Fastify, PostgreSQL, OpenRouter, Satori/Sharp, Cloudflare R2, Docker',
      description:
        'Microservicio de generación y publicación automatizada con aprobación humana por Telegram, idempotencia y CI/CD con GitHub Actions + Coolify.',
    },
    {
      name: 'TransfoEdu — Homologaciones Académicas con IA',
      techStack: 'TypeScript, Next.js, React, Node.js, AI Agents, Supabase, PostgreSQL',
      description:
        'Plataforma institucional con agentes IA y revisión humana usada por 5+ coordinadores, reduciendo homologaciones de 2 semanas a ~30 minutos.',
    },
    {
      name: 'Xeiva (Offline-First Restaurant PWA)',
      techStack: 'TypeScript, Next.js, React, PWA, Tailwind CSS, Supabase, PostgreSQL',
      description:
        'PWA offline-first en producción usada en tiempo real por 8+ meseros y administradores entre mesa, caja, cocina y administración.',
    },
  ],
  skills: MASTER_PROFILE.skills.map((s) => ({
    category: s.category,
    items: [...s.items],
  })),
  education: MASTER_PROFILE.education.map((e) => ({
    degree: e.degree,
    institution: e.institution,
    period: e.period,
    location: e.location,
  })),
};

const DEMO_CV_EN: TailoredCv = {
  headline: 'Full-Stack Software Engineer & Agentic AI Systems Builder',
  summary:
    'Product-minded Software Engineer with production experience building Full-Stack web platforms, TypeScript/Node.js REST APIs, and agentic AI automation pipelines. Founder at FabSoft and Tech Lead of the Software Factory at Uniautónoma del Cauca.',
  experience: [
    {
      role: 'Founder & Full-Stack Software Engineer',
      company: 'FabSoft (fabsoft.app)',
      location: 'Remote',
      period: '2025 – Present',
      bullets: [
        'Lead custom software factory and AI studio, delivering live client web platforms (proinserco.org, lavienaturelleshop.com, genix.fabsoft.app, pixeles.fabsoft.app).',
        'Architected SpartanBot (24/7 AI WhatsApp SaaS) and Xeiva (Offline-First Restaurant PWA used live by 8+ waiters and administrators).',
        'Built resilient microservices with TypeScript, Node.js, Fastify, PostgreSQL, OpenRouter LLMs, Cloudflare R2, and Docker/Coolify CI/CD.',
      ],
    },
    {
      role: 'Tech Lead of Software Factory',
      company: 'Corporación Universitaria Autónoma del Cauca',
      location: 'Popayán, Colombia',
      period: '2026 – Present',
      bullets: [
        'Coordinate a team of 3 developers across institutional and entrepreneur projects, owning software architecture and sprint planning.',
        'Spearheaded TransfoEdu (AI agents + HITL), used by 5+ academic coordinators and cutting homologation time from 2 weeks to ~30 minutes.',
        'Directed the digital transformation of Consultorio Jurídico from 100% manual records to a web platform used by 100+ students and supervisors.',
      ],
    },
    {
      role: 'Technical Assistant',
      company: 'Corporación Universitaria Autónoma del Cauca',
      location: 'Popayán, Colombia',
      period: '2025 – 2026',
      bullets: [
        'Developed full-stack web applications, REST APIs, and backend services supporting institutional academic and administrative operations.',
        'Managed cloud deployments, workflow automation, and ongoing maintenance and optimization of web platforms.',
      ],
    },
  ],
  projects: [
    {
      name: 'Agentic Social Media HITL Pipeline',
      techStack: 'TypeScript, Node.js 22, Fastify, PostgreSQL, OpenRouter, Satori/Sharp, Cloudflare R2, Docker',
      description:
        'Production microservice for automated AI content generation and idempotent publishing with Telegram HITL approval and GitHub Actions CI/CD.',
    },
    {
      name: 'TransfoEdu — Intelligent Academic Homologation System',
      techStack: 'TypeScript, Next.js, React, Node.js, AI Agents, Supabase, PostgreSQL',
      description:
        'Agentic AI + HITL platform used by 5+ academic coordinators, reducing syllabus analysis and homologations from 2 weeks to ~30 minutes.',
    },
    {
      name: 'Xeiva (Offline-First Restaurant PWA)',
      techStack: 'TypeScript, Next.js, React, PWA, Tailwind CSS, Supabase, PostgreSQL',
      description:
        'Custom offline-first PWA in production used live by 8+ waiters and administrators across tables, cashier, kitchen display, and admin.',
    },
  ],
  skills: MASTER_PROFILE.skills.map((s) => ({
    category: s.category,
    items: [...s.items],
  })),
  education: MASTER_PROFILE.education.map((e) => ({
    degree: e.degree,
    institution: e.institution,
    period: e.period,
    location: e.location,
  })),
};

async function main(): Promise<void> {
  await mkdir(OUTPUT_DIR, { recursive: true });

  const [esPdf, enPdf] = await Promise.all([
    generateAtsResumePdf(DEMO_CV_ES, 'es'),
    generateAtsResumePdf(DEMO_CV_EN, 'en'),
  ]);

  const esPath = path.join(OUTPUT_DIR, 'CV_Salomon_Montilla_Demo_ES.pdf');
  const enPath = path.join(OUTPUT_DIR, 'CV_Salomon_Montilla_Demo_EN.pdf');

  await Promise.all([writeFile(esPath, esPdf), writeFile(enPath, enPdf)]);

  console.log(`[preview:cv] Generated ES PDF (${esPdf.length} bytes): ${esPath}`);
  console.log(`[preview:cv] Generated EN PDF (${enPdf.length} bytes): ${enPath}`);
}

main().catch((err: unknown) => {
  console.error('[preview:cv] Failed:', err);
  process.exit(1);
});
