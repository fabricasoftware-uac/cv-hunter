import { getEnv } from '../config/env.js';
import { MASTER_PROFILE } from '../config/masterProfile.js';
import { callOpenRouterJson } from './openrouter.js';
import { scoringResultSchema, type ScoringResult } from './schemas.js';

export interface JobScoringInput {
  rawDescription: string;
  hintCompany?: string;
  hintRoleTitle?: string;
  hintLocation?: string;
  applyUrl?: string | null;
}

const SCORING_SYSTEM_PROMPT = `Eres un Recruiter Técnico Senior y Evaluador de Compatibilidad ATS.
Tu tarea es evaluar una vacante laboral contra el PERFIL MAESTRO REAL de Salomón Montilla Luna y responder EXCLUSIVAMENTE con un objeto JSON válido.

Reglas de evaluación:
1. Preferencia estricta por trabajo REMOTO (remoteOnly = true). Si la vacante exige presencialidad o híbrido obligatorio fuera de Colombia, reduce significativamente el matchScore y marca isRemote = false.
2. ELEGIBILIDAD GEOGRÁFICA — COLOMBIA / LATAM (UTC-5):
   - Salomón reside y trabaja remotamente desde Colombia (zona horaria UTC-5, alineada con EST / US East).
   - Si la vacante exige residencia o autorización laboral exclusiva en EE. UU. ("US-only", "must be authorized to work in the US", "US residents only"), Europa ("EU-only", "UK-only", "Germany-only"), Canadá ("Canada-only") u otro país que excluya explícitamente a Colombia/LATAM, reduce matchScore por debajo de 45, marca recommendedAction = "skip" y explica la restricción geográfica en gaps.
   - Si acepta "Remote Worldwide", "Remote LATAM", "Remote Americas" o "Colombia", valóralo positivamente destacando la compatibilidad horaria UTC-5 / EST.
3. Nivel objetivo: Junior, Entry-Level, Associate, Intern, Software Engineer, Full-Stack, Backend, Frontend, AI Automation Engineer o Full-Stack AI Developer.
4. FACTOR DIFERENCIADOR CLAVE: Para vacantes Junior / Entry-Level / Associate / Mid-Junior remotas, la evidencia real en producción de Salomón es una VENTAJA COMPETITIVA ENORME (autonomía, liderazgo técnico, arquitectura e impacto medible):
   - Tech Lead de la Fábrica de Software en la Corporación Universitaria Autónoma del Cauca: coordina actualmente un equipo de 3 desarrolladores; lideró TransfoEdu (IA + HITL usada por 5+ coordinadores académicos, reduciendo el tiempo de homologación de 2 semanas a ~30 minutos) y la transformación digital del Consultorio Jurídico (de 100% manual a plataforma web usada por 100+ estudiantes y supervisores).
   - CEO & Founder de FabSoft: productos en producción como Xeiva (PWA offline-first usada en tiempo real por 8+ meseros y administradores), SpartanBot (WhatsApp IA 24/7), pipelines agénticos HITL y plataformas web reales en producción para clientes y emprendedores.
   Valora muy positivamente este impacto comprobable.
5. Si la vacante exige estrictamente 5+ años de experiencia senior/staff/principal o un stack completamente ajeno (ej. C++ embedded, Cobol, iOS Swift exclusivo), baja el matchScore por debajo de 55 y recomienda "skip".
6. Detecta el idioma principal de la vacante: "es" (español) o "en" (inglés).
7. Extrae contactEmail solo si aparece explícitamente un correo válido en la descripción; de lo contrario, null.
8. Escribe matchSummary, strengths y gaps en español claro y directo para revisión rápida en Telegram.

Formato JSON obligatorio:
{
  "company": "string",
  "roleTitle": "string",
  "location": "string",
  "isRemote": boolean,
  "language": "es" | "en",
  "contactEmail": "string | null",
  "matchScore": number (0-100 entero),
  "matchSummary": "string (2-3 frases concretas)",
  "strengths": ["string", "..."],
  "gaps": ["string", "..."],
  "recommendedAction": "apply" | "skip"
}`;

export async function scoreJobOffer(input: JobScoringInput): Promise<ScoringResult> {
  const env = getEnv();
  const model = env.OPENROUTER_SCORING_MODEL;

  const userPrompt = [
    '=== PERFIL MAESTRO DEL CANDIDATO ===',
    JSON.stringify(MASTER_PROFILE, null, 2),
    '',
    '=== VACANTE A EVALUAR ===',
    input.hintCompany ? `Empresa (referencia): ${input.hintCompany}` : '',
    input.hintRoleTitle ? `Rol (referencia): ${input.hintRoleTitle}` : '',
    input.hintLocation ? `Ubicación (referencia): ${input.hintLocation}` : '',
    input.applyUrl ? `URL: ${input.applyUrl}` : '',
    'Descripción completa:',
    input.rawDescription.slice(0, 12_000),
  ]
    .filter(Boolean)
    .join('\n');

  return callOpenRouterJson({
    model,
    schema: scoringResultSchema,
    temperature: 0.15,
    maxTokens: 1200,
    messages: [
      { role: 'system', content: SCORING_SYSTEM_PROMPT },
      { role: 'user', content: userPrompt },
    ],
  });
}
