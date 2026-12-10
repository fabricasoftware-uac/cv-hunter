export interface ProfileExperience {
  readonly role: string;
  readonly company: string;
  readonly location: string;
  readonly period: string;
  readonly highlights: readonly string[];
  readonly techStack: readonly string[];
}

export interface ProfileProject {
  readonly name: string;
  readonly tagline: string;
  readonly description: string;
  readonly techStack: readonly string[];
  readonly url?: string;
}

export interface ProfileEducation {
  readonly degree: string;
  readonly institution: string;
  readonly period: string;
  readonly location: string;
}

export interface ProfileSkillCategory {
  readonly category: string;
  readonly items: readonly string[];
}

export interface MasterProfile {
  readonly fullName: string;
  readonly location: string;
  readonly contact: {
    readonly email: string;
    readonly phone: string;
    readonly linkedin: string;
    readonly github: string;
    readonly website: string;
    readonly credly: string;
    readonly googleSkills: string;
  };
  readonly preferences: {
    readonly remoteOnly: boolean;
    readonly availability: string;
    readonly targetLevels: readonly string[];
    readonly targetRoles: readonly string[];
    readonly languages: readonly string[];
  };
  readonly summary: string;
  readonly clientWebsites: readonly string[];
  readonly experience: readonly ProfileExperience[];
  readonly projects: readonly ProfileProject[];
  readonly education: readonly ProfileEducation[];
  readonly skills: readonly ProfileSkillCategory[];
}

export const MASTER_PROFILE: MasterProfile = {
  fullName: 'Salomón Montilla Luna',
  location: 'Colombia (Remote)',
  contact: {
    email: 'salomontilla@outlook.com',
    phone: '+57 321-634-2133',
    linkedin: 'linkedin.com/in/salomon-montilla-luna',
    github: 'github.com/salomontilla',
    website: 'fabsoft.app',
    credly: 'credly.com/users/salomon-montilla-luna',
    googleSkills: 'skills.google/public_profiles/74da09e4-01b2-4a01-afe9-c839d700bdd1',
  },
  preferences: {
    remoteOnly: true,
    availability: 'Full-time Remote (Colombia, UTC-5 / EST compatible)',
    targetLevels: ['Junior', 'Entry-Level', 'Associate', 'Software Engineer'],
    targetRoles: [
      'Junior Software Engineer',
      'Full-Stack Developer',
      'Full-Stack AI Developer',
      'Backend Developer',
      'AI Engineer',
      'AI Automation Engineer',
      'TypeScript / Node.js Developer',
      'Next.js / React Developer',
    ],
    languages: ['Español (Nativo)', 'Inglés (Profesional / Técnico)'],
  },
  summary:
    'Software Engineer & AI Systems Builder with hands-on production experience leading software architecture, full-stack web platforms, REST APIs, and agentic AI automation pipelines. Founder & CEO of FabSoft and Tech Lead of the Software Factory at Corporación Universitaria Autónoma del Cauca.',
  clientWebsites: [
    'proinserco.org',
    'lavienaturelleshop.com',
    'genix.fabsoft.app',
    'pixeles.fabsoft.app',
    'narayana-eta.vercel.app',
  ],
  experience: [
    {
      role: 'CEO & Founder',
      company: 'FabSoft (fabsoft.app)',
      location: 'Remote',
      period: '2025 – Present',
      highlights: [
        'Lead custom software factory and AI automation studio, shipping production web platforms for real clients and entrepreneurs (proinserco.org, lavienaturelleshop.com, genix.fabsoft.app, pixeles.fabsoft.app, narayana-eta.vercel.app).',
        'Architected and shipped production SaaS products: SpartanBot (24/7 AI WhatsApp platform), Xeiva (Offline-First Restaurant PWA used live by 8+ waiters & administrators), and an Agentic Social Media HITL Pipeline.',
        'Designed resilient backend microservices with TypeScript, Node.js, Fastify, PostgreSQL, OpenRouter LLMs, Cloudflare R2, and Docker/Coolify CI/CD.',
      ],
      techStack: [
        'TypeScript',
        'Node.js',
        'Next.js',
        'React',
        'Fastify',
        'PostgreSQL',
        'Supabase',
        'AI Agents',
        'Docker',
        'Coolify',
        'Cloudflare R2',
      ],
    },
    {
      role: 'Tech Lead of Software Factory',
      company: 'Corporación Universitaria Autónoma del Cauca',
      location: 'Popayán, Colombia',
      period: '2026 – Present',
      highlights: [
        'Lead the institutional Software Factory, coordinating a team of 3 developers across institutional and entrepreneur projects, software architecture, and sprint planning.',
        'Spearheaded TransfoEdu (AI agents + HITL academic homologation system), actively used by 5+ academic coordinators and reducing homologation time from 2 weeks to ~30 minutes.',
        'Directed the full digital transformation of the University Legal Clinic (Consultorio Jurídico) from a 100% manual workflow to a production web platform used by 100+ students and academic supervisors.',
      ],
      techStack: ['TypeScript', 'Next.js', 'React', 'Node.js', 'PostgreSQL', 'Supabase', 'AI Agents', 'REST APIs'],
    },
    {
      role: 'Technical Assistant',
      company: 'Corporación Universitaria Autónoma del Cauca',
      location: 'Popayán, Colombia',
      period: '2025 – 2026',
      highlights: [
        'Developed full-stack web applications, REST APIs, and backend services supporting institutional academic and administrative operations.',
        'Managed cloud deployments, workflow automation, and ongoing maintenance and optimization of web platforms.',
      ],
      techStack: ['TypeScript', 'JavaScript', 'Java', 'Spring Boot', 'Next.js', 'Node.js', 'SQL', 'Docker'],
    },
  ],
  projects: [
    {
      name: 'Agentic Social Media HITL Pipeline',
      tagline: 'Automated AI content generation & publishing microservice',
      description:
        'TypeScript microservice (Node.js 22, Fastify, PostgreSQL, OpenRouter LLMs, Satori/Sharp, Cloudflare R2, Telegram Bot API, Meta Graph API) with human-in-the-loop approval via Telegram, idempotent publishing, Docker/Coolify deployment, and GitHub Actions CI/CD.',
      techStack: [
        'TypeScript',
        'Node.js',
        'Fastify',
        'PostgreSQL',
        'OpenRouter',
        'Satori',
        'Sharp',
        'Cloudflare R2',
        'Telegram Bot API',
        'Meta Graph API',
        'Docker',
        'GitHub Actions',
      ],
    },
    {
      name: 'SpartanBot (AI WhatsApp Automation Platform)',
      tagline: '24/7 AI WhatsApp chatbot for sales & scheduling',
      description:
        'Production AI WhatsApp automation platform featuring 24/7 conversational AI agents, appointment scheduling, sales workflows, administrative dashboard, and multi-tenant license management.',
      techStack: ['TypeScript', 'Node.js', 'Next.js', 'AI Agents', 'LLM Integration', 'PostgreSQL', 'REST APIs'],
      url: 'fabsoft.app',
    },
    {
      name: 'TransfoEdu — Intelligent Academic Homologation System',
      tagline: 'Agentic AI + HITL academic credit analysis platform',
      description:
        'Institutional platform at Uniautónoma del Cauca combining AI agents and human-in-the-loop validation; actively used by 5+ academic coordinators and reducing homologation time from 2 weeks to ~30 minutes.',
      techStack: ['TypeScript', 'Next.js', 'React', 'Node.js', 'AI Agents', 'PostgreSQL', 'Supabase'],
    },
    {
      name: 'Xeiva (Offline-First Restaurant PWA)',
      tagline: 'Real-time restaurant operations PWA with offline resilience',
      description:
        'Custom offline-first Progressive Web App in production used in real time by 8+ waiters and administrators across tables, cashier, kitchen display, and administration with seamless offline synchronization.',
      techStack: ['TypeScript', 'Next.js', 'React', 'PWA', 'Tailwind CSS', 'PostgreSQL', 'Supabase'],
      url: 'fabsoft.app',
    },
    {
      name: 'Legal Management Platform (Consultorio Jurídico)',
      tagline: 'Full-stack university legal clinic case management system',
      description:
        'Complete digital transformation of a 100% manual legal clinic process into a full-stack production web platform used by 100+ students and academic supervisors at Uniautónoma del Cauca.',
      techStack: ['TypeScript', 'Next.js', 'React', 'Node.js', 'PostgreSQL', 'Supabase', 'Tailwind CSS'],
    },
    {
      name: 'Production Client Web Platforms',
      tagline: 'Live web platforms deployed for entrepreneurs and real businesses',
      description:
        'Designed, built, and deployed custom production web platforms for real clients and entrepreneurs: proinserco.org, lavienaturelleshop.com, genix.fabsoft.app, pixeles.fabsoft.app, and narayana-eta.vercel.app.',
      techStack: ['TypeScript', 'Next.js', 'React', 'Tailwind CSS', 'Coolify', 'Technical SEO'],
      url: 'fabsoft.app',
    },
    {
      name: 'CitasMed',
      tagline: 'Full-stack medical appointment management platform',
      description:
        'Full-stack platform built for scheduling, managing, and tracking medical appointments with role-based workflows for patients and healthcare providers.',
      techStack: ['TypeScript', 'Next.js', 'React', 'Node.js', 'PostgreSQL', 'REST APIs'],
    },
    {
      name: 'Asopagos & Educación Continua',
      tagline: 'High-performance Next.js institutional web platforms',
      description:
        'Production Next.js web platforms engineered with a focus on Core Web Vitals performance, technical SEO, and web accessibility standards.',
      techStack: ['Next.js', 'React', 'TypeScript', 'Tailwind CSS', 'Technical SEO'],
    },
  ],
  education: [
    {
      degree: 'Ingeniería de Software y Computación',
      institution: 'Corporación Universitaria Autónoma del Cauca',
      period: '2024 – 2027',
      location: 'Popayán, Colombia',
    },
    {
      degree: 'Tecnólogo en Análisis y Desarrollo de Software',
      institution: 'SENA',
      period: '2024 – 2026',
      location: 'Colombia',
    },
  ],
  skills: [
    {
      category: 'Languages',
      items: ['TypeScript', 'JavaScript', 'Java', 'SQL'],
    },
    {
      category: 'Frontend',
      items: ['Next.js', 'React', 'Tailwind CSS', 'PWA'],
    },
    {
      category: 'Backend & APIs',
      items: ['Node.js', 'Fastify', 'Spring Boot', 'REST APIs', 'Zod'],
    },
    {
      category: 'AI & Automation',
      items: ['AI Agents', 'Agentic AI', 'LLM Integration', 'Prompt Engineering', 'OpenRouter', 'Google GenAI'],
    },
    {
      category: 'Cloud & DevOps',
      items: [
        'PostgreSQL',
        'Supabase',
        'Docker',
        'Coolify',
        'Google Cloud',
        'Oracle Cloud',
        'Cloudflare R2',
        'Git',
        'GitHub Actions CI/CD',
      ],
    },
  ],
};
