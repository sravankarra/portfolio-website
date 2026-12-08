import mammoth from 'mammoth';
import DOMMatrixPolyfill from '@thednp/dommatrix';
import WordExtractor from 'word-extractor';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

globalThis.DOMMatrix = globalThis.DOMMatrix || DOMMatrixPolyfill;

const SECTION_HEADINGS = new Map([
  ['about', 'Profile'],
  ['about me', 'Profile'],
  ['career objective', 'Profile'],
  ['objective', 'Profile'],
  ['professional profile', 'Profile'],
  ['professional summary', 'Profile'],
  ['profile', 'Profile'],
  ['summary', 'Profile'],
  ['academic background', 'Education'],
  ['education', 'Education'],
  ['qualifications', 'Education'],
  ['core competencies', 'Skills'],
  ['skills', 'Skills'],
  ['technical expertise', 'Skills'],
  ['technical skills', 'Skills'],
  ['employment history', 'Experience'],
  ['experience', 'Experience'],
  ['internship', 'Experience'],
  ['internships', 'Experience'],
  ['professional experience', 'Experience'],
  ['work experience', 'Experience'],
  ['work history', 'Experience'],
  ['academic projects', 'Projects'],
  ['key projects', 'Projects'],
  ['personal projects', 'Projects'],
  ['project experience', 'Projects'],
  ['selected projects', 'Projects'],
  ['projects', 'Projects'],
  ['certificates', 'Certifications'],
  ['certifications', 'Certifications'],
  ['achievements', 'Achievements'],
  ['awards', 'Achievements'],
  ['languages', 'Languages'],
]);

export class ResumeParseError extends Error {}

function cleanLine(line) {
  return line
    .replace(/\s+/g, ' ')
    .replace(/^[\s•●▪◦*-]+/, '')
    .trim();
}

function findHeading(line) {
  const [candidate, ...rest] = line.split(':');
  const heading = SECTION_HEADINGS.get(candidate.trim().toLowerCase().replace(/[^\w\s]/g, ''));
  return heading ? { heading, rest: rest.join(':').trim() } : null;
}

export function parseResumeText(text) {
  const lines = String(text || '')
    .replace(/\f/g, '\n')
    .split(/\r?\n/)
    .map(cleanLine)
    .filter(Boolean);
  if (!lines.length) {
    throw new ResumeParseError('No readable text was found. Use a text-based PDF or DOCX file.');
  }

  const email = lines.join(' ').match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0] || '';
  const phone = lines.slice(0, 8).join(' ').match(/(?:\+\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?)?\d{3,4}[\s.-]?\d{3,4}/)?.[0] || '';
  const firstHeadingIndex = lines.findIndex((line) => findHeading(line));
  const headerLines = lines.slice(0, firstHeadingIndex < 0 ? lines.length : firstHeadingIndex);
  const usableHeader = headerLines.filter((line) =>
    !line.includes('@') && !/https?:\/\//i.test(line) && !/^\+?[\d\s().-]{7,}$/.test(line)
  );
  const name = usableHeader.shift() || 'Resume';
  const title = usableHeader.find((line) => line.length <= 100) || '';
  const sections = [];
  let currentSection = null;

  for (const line of lines.slice(firstHeadingIndex < 0 ? lines.length : firstHeadingIndex)) {
    const match = findHeading(line);
    if (match) {
      currentSection = { heading: match.heading, lines: [] };
      sections.push(currentSection);
      if (match.rest) currentSection.lines.push(match.rest);
    } else if (currentSection) {
      currentSection.lines.push(line);
    } else {
      currentSection = { heading: 'Resume Details', lines: [line] };
      sections.push(currentSection);
    }
  }

  const profileLines = usableHeader.filter((line) => line !== title);
  if (profileLines.length && !sections.some((section) => section.heading === 'Profile')) {
    sections.unshift({ heading: 'Profile', lines: profileLines });
  }
  if (!sections.length) {
    const remaining = lines.filter((line) => line !== name && line !== title && !line.includes('@'));
    if (remaining.length) sections.push({ heading: 'Resume Details', lines: remaining });
  }

  const normalizedSections = sections
    .map((section) => ({
      heading: section.heading,
      lines: section.lines.map(cleanLine).filter(Boolean),
    }))
    .filter((section) => section.lines.length)
    .slice(0, 15);
  if (!normalizedSections.length) {
    throw new ResumeParseError('Could not identify readable resume sections. Use a text-based PDF or DOCX file.');
  }

  return { name, title, email, phone, sections: normalizedSections };
}

export async function extractResumeDetails(file, extension) {
  let text = '';
  try {
    if (extension === 'pdf') {
      const { PDFParse } = await import('pdf-parse');
      const workerPath = path.join(process.cwd(), 'node_modules', 'pdfjs-dist', 'legacy', 'build', 'pdf.worker.mjs');
      PDFParse.setWorker(pathToFileURL(workerPath).href);
      const parser = new PDFParse({ data: file });
      try {
        text = (await parser.getText()).text;
      } finally {
        await parser.destroy();
      }
    } else if (extension === 'docx') {
      text = (await mammoth.extractRawText({ buffer: file })).value;
    } else if (extension === 'doc') {
      const document = await new WordExtractor().extract(file);
      text = document.getBody();
    }
  } catch (error) {
    console.error(`Resume ${extension.toUpperCase()} extraction failed:`, error instanceof Error ? error.message : 'Unknown parser error');
    throw new ResumeParseError(`Could not extract text from this ${extension.toUpperCase()}. Try a text-based, unprotected document.`);
  }
  return parseResumeText(text);
}
