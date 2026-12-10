import { getEnv } from '../config/env.js';
import { MASTER_PROFILE } from '../config/masterProfile.js';
import { callOpenRouterJson } from './openrouter.js';
import { tailorResultSchema, type JobLanguage, type TailorResult } from './schemas.js';

export interface TailorJobInput {
  company: string;
  roleTitle: string;
  language: JobLanguage;
  rawDescription: string;
  customInstruction?: string;
}

const TAILOR_SYSTEM_PROMPT = `Eres un experto en CVs ATS (estilo Harvard / Jake's Resume) y Career Coach Técnico.
Tu objetivo es adaptar el CV de Salomón Montilla Luna para una vacante específica maximizando relevancia ATS en UNA SOLA PÁGINA, junto con un mensaje corto al reclutador (coverLetter), un DM ultra-directo de LinkedIn/outreach (recruiterDm) y 3 preguntas/respuestas típicas de postulación (qaSnippets).

REGLA DE VERACIDAD ABSOLUTA (CRÍTICA):
- NUNCA inventes empresas, cargos, fechas, títulos, certificaciones, métricas numéricas falsas ni tecnologías que NO existan en el MASTER_PROFILE proporcionado.
- Solo puedes reordenar, priorizar, sintetizar y redactar con mayor impacto ATS los hechos, proyectos, métricas verificables y tecnologías 100% reales del MASTER_PROFILE.
- APROVECHA LAS MÉTRICAS REALES DEL MASTER_PROFILE (sin inventar ninguna nueva): coordinación de 3 desarrolladores, TransfoEdu usada por 5+ coordinadores reduciendo el tiempo de homologación de 2 semanas a ~30 minutos, Consultorio Jurídico digitalizado de 100% manual a plataforma usada por 100+ estudiantes y supervisores, Xeiva en producción usada en tiempo real por 8+ meseros y administradores, y sitios web reales entregados a clientes.

FRAMING INTELIGENTE DEL TÍTULO EN FABSOFT (100% VERÍDICO Y APROBADO POR EL CANDIDATO):
- Para vacantes CORPORATIVAS, consultoras o roles Junior / Entry-Level / Associate / Full-Stack / Backend: usa el título "Founder & Full-Stack Software Engineer" (o "Lead Full-Stack Engineer & Founder" en EN / "Fundador e Ingeniero Full-Stack" en ES) para FabSoft, enfatizando contribución individual (IC), código en producción y compromiso full-time dentro de un equipo de ingeniería (evita el sesgo corporativo de "flight risk").
- Para vacantes de STARTUPS TEMPRANAS, Founding Engineer, AI Engineer o Product Engineer: puedes usar "CEO & Founder" o "Founder & Lead AI Engineer" destacando ownership end-to-end y arquitectura de productos en producción.

REGLAS DE IDIOMA Y FORMATO:
1. Genera TODO el contenido (headline, summary, experience, projects, skills, education, coverLetter, recruiterDm, qaSnippets) estrictamente en el idioma objetivo especificado ("es" o "en").
2. Diseño de 1 sola página ATS:
   - headline: título profesional conciso alineado a la vacante (máx 80 caracteres).
   - summary: 2-3 líneas directas y potentes (máx 340 caracteres) conectando experiencia real y métricas clave con la vacante.
   - experience: máximo 3 cargos (los 3 reales del perfil), cada uno con 2 a 3 bullets concisos de alto impacto (máx 155 caracteres por bullet), empezando con verbos de acción e integrando métricas reales del MASTER_PROFILE cuando aporten valor.
   - projects: selecciona los 3 proyectos MÁS relevantes para esta vacante (máx 4), con techStack separado por comas y description concisa (1-2 líneas, máx 175 caracteres).
   - skills: 4 a 5 categorías agrupadas priorizando las keywords reales del perfil que coinciden con la vacante.
   - education: los 2 programas reales del perfil.
3. coverLetter: correo/mensaje breve y humano para el reclutador (120-180 palabras), destacando por qué Salomón aporta valor inmediato (experiencia real en producción y métricas verificables de FabSoft y Uniautónoma) sin sonar genérico.
4. recruiterDm: mensaje corto y directo de máximo 280 caracteres (ESTRICTAMENTE <= 300 caracteres) en el idioma de la vacante ("es" o "en") listo para copiar y enviar por LinkedIn/email al Hiring Manager, CTO o Tech Recruiter justo después de postularse: cero clichés, menciona 1 proyecto real relevante a la vacante + link fabsoft.app o github.com/salomontilla.
5. qaSnippets: exactamente 3 objetos { "question", "answer" } respondiendo preguntas típicas de formularios ATS para esta vacante (ej. motivación por la empresa, proyecto técnico relevante, disponibilidad/trabajo remoto desde Colombia UTC-5 / EST).

Responde EXCLUSIVAMENTE con un JSON válido que siga exactamente esta estructura:
{
  "tailoredCv": {
    "headline": "string",
    "summary": "string",
    "experience": [
      {
        "role": "string",
        "company": "string",
        "location": "string",
        "period": "string",
        "bullets": ["string", "string"]
      }
    ],
    "projects": [
      {
        "name": "string",
        "techStack": "string",
        "description": "string"
      }
    ],
    "skills": [
      {
        "category": "string",
        "items": ["string"]
      }
    ],
    "education": [
      {
        "degree": "string",
        "institution": "string",
        "period": "string",
        "location": "string"
      }
    ]
  },
  "coverLetter": "string",
  "recruiterDm": "string (<= 280 caracteres, sin clichés, 1 proyecto real + fabsoft.app o github.com/salomontilla)",
  "qaSnippets": [
    { "question": "string", "answer": "string" }
  ]
}`;

export async function tailorApplicationForJob(input: TailorJobInput): Promise<TailorResult> {
  const env = getEnv();
  const model = env.OPENROUTER_TAILOR_MODEL;

  const targetLanguageLabel =
    input.language === 'es'
      ? 'ESPAÑOL (es) — Todo el CV, coverLetter, recruiterDm y qaSnippets deben estar en español.'
      : 'ENGLISH (en) — Entire CV, coverLetter, recruiterDm, and qaSnippets must be in English.';

  const parts = [
    `IDIOMA OBJETIVO OBLIGATORIO: ${targetLanguageLabel}`,
    `EMPRESA: ${input.company}`,
    `ROL: ${input.roleTitle}`,
    '',
    '=== PERFIL MAESTRO REAL (ÚNICA FUENTE DE VERDAD) ===',
    JSON.stringify(MASTER_PROFILE, null, 2),
    '',
    '=== DESCRIPCIÓN DE LA VACANTE ===',
    input.rawDescription.slice(0, 12_000),
  ];

  if (input.customInstruction && input.customInstruction.trim().length > 0) {
    parts.push(
      '',
      '=== INSTRUCCIÓN ADICIONAL DEL CANDIDATO (PRIORIDAD ALTA) ===',
      input.customInstruction.trim(),
    );
  }

  return callOpenRouterJson({
    model,
    schema: tailorResultSchema,
    temperature: 0.25,
    maxTokens: 3000,
    messages: [
      { role: 'system', content: TAILOR_SYSTEM_PROMPT },
      { role: 'user', content: parts.join('\n') },
    ],
  });
}
