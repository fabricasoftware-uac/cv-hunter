import PDFDocument from 'pdfkit';
import type { JobLanguage, TailoredCv } from '../ai/schemas.js';
import { MASTER_PROFILE } from '../config/masterProfile.js';

const COLORS = {
  navy: '#1B365D',
  text: '#1F2937',
  muted: '#4B5563',
  rule: '#CBD5E1',
} as const;

interface LayoutDensity {
  marginX: number;
  marginTop: number;
  marginBottom: number;
  nameSize: number;
  headlineSize: number;
  contactSize: number;
  sectionTitleSize: number;
  bodySize: number;
  subSize: number;
  lineGap: number;
  sectionGap: number;
  itemGap: number;
  bulletGap: number;
}

const DENSITY_PRESETS: readonly LayoutDensity[] = [
  {
    marginX: 38,
    marginTop: 32,
    marginBottom: 28,
    nameSize: 18,
    headlineSize: 10,
    contactSize: 8.5,
    sectionTitleSize: 10,
    bodySize: 9.2,
    subSize: 8.7,
    lineGap: 1.8,
    sectionGap: 9,
    itemGap: 5.5,
    bulletGap: 2,
  },
  {
    marginX: 34,
    marginTop: 26,
    marginBottom: 24,
    nameSize: 16.5,
    headlineSize: 9.5,
    contactSize: 8.2,
    sectionTitleSize: 9.5,
    bodySize: 8.7,
    subSize: 8.2,
    lineGap: 1.4,
    sectionGap: 7,
    itemGap: 4.5,
    bulletGap: 1.5,
  },
  {
    marginX: 30,
    marginTop: 22,
    marginBottom: 20,
    nameSize: 15.5,
    headlineSize: 9,
    contactSize: 7.9,
    sectionTitleSize: 9,
    bodySize: 8.2,
    subSize: 7.8,
    lineGap: 1.1,
    sectionGap: 5.5,
    itemGap: 3.5,
    bulletGap: 1,
  },
];

const SECTION_LABELS: Record<
  JobLanguage,
  {
    summary: string;
    experience: string;
    projects: string;
    skills: string;
    education: string;
    languages: string;
    languagesValue: string;
  }
> = {
  en: {
    summary: 'PROFESSIONAL SUMMARY',
    experience: 'EXPERIENCE',
    projects: 'SELECTED PROJECTS',
    skills: 'TECHNICAL SKILLS',
    education: 'EDUCATION',
    languages: 'Languages',
    languagesValue: 'Spanish (Native), English (Professional / Technical)',
  },
  es: {
    summary: 'PERFIL PROFESIONAL',
    experience: 'EXPERIENCIA',
    projects: 'PROYECTOS DESTACADOS',
    skills: 'HABILIDADES TÉCNICAS',
    education: 'EDUCACIÓN',
    languages: 'Idiomas',
    languagesValue: 'Español (Nativo), Inglés (Profesional / Técnico)',
  },
};

function renderResumeWithDensity(
  cv: TailoredCv,
  language: JobLanguage,
  d: LayoutDensity,
): Promise<{ buffer: Buffer; pageCount: number }> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'LETTER',
      bufferPages: true,
      margins: {
        top: d.marginTop,
        bottom: d.marginBottom,
        left: d.marginX,
        right: d.marginX,
      },
      info: {
        Title: `${MASTER_PROFILE.fullName} - ${cv.headline}`,
        Author: MASTER_PROFILE.fullName,
        Subject: 'ATS Resume',
        Keywords: cv.skills.flatMap((s) => s.items).join(', '),
      },
    });

    const chunks: Buffer[] = [];
    let pageCount = 1;
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('error', (err: Error) => reject(err));
    doc.on('end', () => {
      resolve({
        buffer: Buffer.concat(chunks),
        pageCount,
      });
    });

    const labels = SECTION_LABELS[language];
    const contentWidth = doc.page.width - d.marginX * 2;
    const leftX = d.marginX;

    const drawSectionHeader = (title: string): void => {
      doc.y += d.sectionGap;
      doc
        .font('Helvetica-Bold')
        .fontSize(d.sectionTitleSize)
        .fillColor(COLORS.navy)
        .text(title, leftX, doc.y, { width: contentWidth, lineGap: 0 });
      const ruleY = doc.y + 1.5;
      doc
        .moveTo(leftX, ruleY)
        .lineTo(leftX + contentWidth, ruleY)
        .lineWidth(0.75)
        .strokeColor(COLORS.navy)
        .stroke();
      doc.y = ruleY + 4;
    };

    const drawSplitRow = (
      leftText: string,
      rightText: string,
      opts: {
        leftFont: string;
        rightFont: string;
        fontSize: number;
        leftColor: string;
        rightColor: string;
      },
    ): void => {
      const startY = doc.y;
      doc.font(opts.rightFont).fontSize(opts.fontSize);
      const rightWidth = Math.min(doc.widthOfString(rightText) + 8, contentWidth * 0.42);
      const leftWidth = contentWidth - rightWidth - 6;

      doc
        .font(opts.leftFont)
        .fontSize(opts.fontSize)
        .fillColor(opts.leftColor)
        .text(leftText, leftX, startY, { width: leftWidth, lineGap: d.lineGap });
      const afterLeftY = doc.y;

      doc
        .font(opts.rightFont)
        .fontSize(opts.fontSize)
        .fillColor(opts.rightColor)
        .text(rightText, leftX + contentWidth - rightWidth, startY, {
          width: rightWidth,
          align: 'right',
          lineGap: d.lineGap,
        });
      const afterRightY = doc.y;

      doc.y = Math.max(afterLeftY, afterRightY);
    };

    // Header: Name + Headline + Contact
    doc
      .font('Helvetica-Bold')
      .fontSize(d.nameSize)
      .fillColor(COLORS.navy)
      .text(MASTER_PROFILE.fullName.toUpperCase(), leftX, d.marginTop, {
        width: contentWidth,
        align: 'center',
      });

    doc.y += 1;
    doc
      .font('Helvetica-Bold')
      .fontSize(d.headlineSize)
      .fillColor(COLORS.text)
      .text(cv.headline, leftX, doc.y, {
        width: contentWidth,
        align: 'center',
      });

    doc.y += 2;
    const contactLine1 = [
      MASTER_PROFILE.contact.email,
      MASTER_PROFILE.contact.phone,
      MASTER_PROFILE.location,
    ].join('  |  ');
    const contactLine2 = [
      MASTER_PROFILE.contact.linkedin,
      MASTER_PROFILE.contact.github,
      MASTER_PROFILE.contact.website,
    ].join('  |  ');

    doc
      .font('Helvetica')
      .fontSize(d.contactSize)
      .fillColor(COLORS.muted)
      .text(contactLine1, leftX, doc.y, { width: contentWidth, align: 'center', lineGap: 1 });
    doc
      .font('Helvetica')
      .fontSize(d.contactSize)
      .fillColor(COLORS.muted)
      .text(contactLine2, leftX, doc.y, { width: contentWidth, align: 'center', lineGap: 1 });

    // Summary
    drawSectionHeader(labels.summary);
    doc
      .font('Helvetica')
      .fontSize(d.bodySize)
      .fillColor(COLORS.text)
      .text(cv.summary, leftX, doc.y, {
        width: contentWidth,
        align: 'left',
        lineGap: d.lineGap,
      });

    // Experience
    drawSectionHeader(labels.experience);
    cv.experience.forEach((exp, idx) => {
      if (idx > 0) {
        doc.y += d.itemGap;
      }
      drawSplitRow(`${exp.role} — ${exp.company}`, exp.period, {
        leftFont: 'Helvetica-Bold',
        rightFont: 'Helvetica-Bold',
        fontSize: d.bodySize,
        leftColor: COLORS.text,
        rightColor: COLORS.navy,
      });

      if (exp.location) {
        doc
          .font('Helvetica-Oblique')
          .fontSize(d.subSize)
          .fillColor(COLORS.muted)
          .text(exp.location, leftX, doc.y, { width: contentWidth, lineGap: 1 });
      }

      doc.y += 1.5;
      const bulletIndent = 10;
      for (const bullet of exp.bullets) {
        const bulletY = doc.y;
        doc
          .font('Helvetica-Bold')
          .fontSize(d.bodySize)
          .fillColor(COLORS.navy)
          .text('•', leftX + 2, bulletY, { width: bulletIndent, lineGap: d.lineGap });
        doc
          .font('Helvetica')
          .fontSize(d.bodySize)
          .fillColor(COLORS.text)
          .text(bullet, leftX + bulletIndent, bulletY, {
            width: contentWidth - bulletIndent,
            lineGap: d.lineGap,
          });
        doc.y += d.bulletGap;
      }
    });

    // Projects
    drawSectionHeader(labels.projects);
    cv.projects.forEach((proj, idx) => {
      if (idx > 0) {
        doc.y += d.itemGap * 0.85;
      }
      doc
        .font('Helvetica-Bold')
        .fontSize(d.bodySize)
        .fillColor(COLORS.text)
        .text(proj.name, leftX, doc.y, { continued: true, width: contentWidth, lineGap: d.lineGap })
        .font('Helvetica-Oblique')
        .fontSize(d.subSize)
        .fillColor(COLORS.muted)
        .text(`  |  ${proj.techStack}`, { continued: false, lineGap: d.lineGap });

      doc
        .font('Helvetica')
        .fontSize(d.bodySize)
        .fillColor(COLORS.text)
        .text(proj.description, leftX, doc.y + 0.5, {
          width: contentWidth,
          lineGap: d.lineGap,
        });
    });

    // Technical Skills
    drawSectionHeader(labels.skills);
    for (const group of cv.skills) {
      doc
        .font('Helvetica-Bold')
        .fontSize(d.bodySize)
        .fillColor(COLORS.text)
        .text(`${group.category}: `, leftX, doc.y, {
          continued: true,
          width: contentWidth,
          lineGap: d.lineGap,
        })
        .font('Helvetica')
        .fontSize(d.bodySize)
        .fillColor(COLORS.text)
        .text(group.items.join(', '), { continued: false, lineGap: d.lineGap });
      doc.y += 1.2;
    }

    doc
      .font('Helvetica-Bold')
      .fontSize(d.bodySize)
      .fillColor(COLORS.text)
      .text(`${labels.languages}: `, leftX, doc.y, {
        continued: true,
        width: contentWidth,
        lineGap: d.lineGap,
      })
      .font('Helvetica')
      .fontSize(d.bodySize)
      .fillColor(COLORS.text)
      .text(labels.languagesValue, { continued: false, lineGap: d.lineGap });

    // Education
    drawSectionHeader(labels.education);
    cv.education.forEach((edu, idx) => {
      if (idx > 0) {
        doc.y += d.itemGap * 0.7;
      }
      drawSplitRow(edu.degree, edu.period, {
        leftFont: 'Helvetica-Bold',
        rightFont: 'Helvetica-Bold',
        fontSize: d.bodySize,
        leftColor: COLORS.text,
        rightColor: COLORS.navy,
      });
      drawSplitRow(edu.institution, edu.location, {
        leftFont: 'Helvetica',
        rightFont: 'Helvetica-Oblique',
        fontSize: d.subSize,
        leftColor: COLORS.muted,
        rightColor: COLORS.muted,
      });
    });

    pageCount = doc.bufferedPageRange().count;
    doc.end();
  });
}

export async function generateAtsResumePdf(
  tailoredCv: TailoredCv,
  language: JobLanguage,
): Promise<Buffer> {
  let lastResult: { buffer: Buffer; pageCount: number } | null = null;

  for (const preset of DENSITY_PRESETS) {
    const result = await renderResumeWithDensity(tailoredCv, language, preset);
    lastResult = result;
    if (result.pageCount === 1) {
      return result.buffer;
    }
  }

  // Fallback: trim bullet counts slightly if content was unusually verbose
  const trimmedCv: TailoredCv = {
    ...tailoredCv,
    experience: tailoredCv.experience.map((exp) => ({
      ...exp,
      bullets: exp.bullets.slice(0, 2),
    })),
    projects: tailoredCv.projects.slice(0, 3),
  };

  const compactPreset = DENSITY_PRESETS[DENSITY_PRESETS.length - 1]!;
  const trimmedResult = await renderResumeWithDensity(trimmedCv, language, compactPreset);
  if (trimmedResult.pageCount === 1) {
    return trimmedResult.buffer;
  }

  return lastResult ? lastResult.buffer : trimmedResult.buffer;
}

export function buildResumeFilename(company: string, roleTitle: string): string {
  const sanitize = (text: string): string =>
    text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 32);

  const safeCompany = sanitize(company) || 'Company';
  const safeRole = sanitize(roleTitle) || 'Software_Engineer';
  return `CV_Salomon_Montilla_${safeCompany}_${safeRole}.pdf`;
}
