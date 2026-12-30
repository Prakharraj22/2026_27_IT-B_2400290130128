import { BadRequestException, Controller, Post, Request, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ProfilesService } from './profiles.service';

const catalog = [
  'Java', 'Python', 'JavaScript', 'TypeScript', 'React', 'Node.js', 'SQL', 'MongoDB',
  'Spring Boot', 'Docker', 'Kubernetes', 'AWS', 'Azure', 'GCP', 'Git', 'Linux',
  'System Design', 'DSA', 'REST APIs', 'GraphQL', 'HTML', 'CSS', 'Tailwind CSS',
  'PyTorch', 'TensorFlow', 'Statistics', 'Power BI', 'Excel', 'Terraform',
  'CI/CD', 'Redis', 'Kafka', 'Flutter', 'Swift', 'Kotlin', 'C++', 'Golang', 'Rust',
  'PostgreSQL', 'MySQL', 'NestJS', 'Angular', 'C#', 'Django', 'Pandas',
];

function analyze(text: string) {
  const normalized = text.toLowerCase().replace(/\s+/g, ' ');
  const skillsDetected = catalog.filter(skill => {
    const escaped = skill.toLowerCase().replace(/[.+]/g, '\\$&');
    return new RegExp('(?:^|[^a-z0-9])' + escaped + '(?![a-z0-9])').test(normalized);
  });
  const sections: Record<string, string[]> = { projects: [], education: [], experience: [], certifications: [] };
  let current: string[] | undefined;
  for (const line of text.split(/\r?\n/).map(s => s.trim()).filter(Boolean)) {
    const heading = line.toLowerCase().replace(/:$/, '').replace(/^(work|professional|personal|technical|relevant|academic) /, '');
    if (Object.prototype.hasOwnProperty.call(sections, heading)) current = sections[heading];
    else if (/^(skills|summary|languages|interests|awards|achievements|references|objective|contact|activities|publications|profile)$/.test(heading)) current = undefined;
    else if (current && current.length < 8 && !current.includes(line)) current.push(line.slice(0, 250));
  }
  const strengths: string[] = [];
  const weakAreas: string[] = [];
  const suggestions: string[] = [];
  if (skillsDetected.length) strengths.push('Recognized ' + skillsDetected.length + ' technical skills.');
  else {
    weakAreas.push('No matches in the skill catalog.');
    suggestions.push('Add missing skills manually in your profile.');
  }
  for (const name of ['projects', 'education', 'experience']) {
    if (sections[name].length) strengths.push('Found a ' + name + ' section.');
    else {
      weakAreas.push('Could not identify a ' + name + ' section.');
      suggestions.push('Use a separate heading for ' + name + ' if applicable.');
    }
  }
  return {
    skillsDetected, projectsDetected: sections.projects, educationDetected: sections.education,
    experienceDetected: sections.experience, certificationsDetected: sections.certifications,
    strengths, weakAreas, suggestions,
  };
}

@Controller({ path: 'resume', version: '1' })
export class ResumeController {
  constructor(private readonly profiles: ProfilesService) {}

  @Post('upload')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 0 } }))
  async upload(@Request() req: any, @UploadedFile() file?: { buffer: Buffer; originalname: string; size: number }) {
    if (!file || file.buffer.subarray(0, 5).toString() !== '%PDF-') {
      throw new BadRequestException('Choose a PDF file.');
    }
    const { PDFParse } = await import('pdf-parse');
    const parser = new PDFParse({ data: file.buffer });
    let text: string;
    try {
      const result = await parser.getText({ first: 11 });
      if (result.total > 10) throw new BadRequestException('Choose a PDF with up to 10 pages.');
      text = result.pages.map(p => p.text).join('\n').trim();
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      throw new BadRequestException('Could not read this PDF. Use an unlocked text PDF.');
    } finally {
      await parser.destroy();
    }
    if (!text) throw new BadRequestException('No selectable text found. Scanned PDFs require OCR.');
    const analysis = analyze(text);
    if (analysis.skillsDetected.length) await this.profiles.updateSkills(req.user.id, analysis.skillsDetected);
    return {
      ...analysis, fileName: file.originalname, fileSize: Math.ceil(file.size / 1024) + ' KB',
      uploadDate: new Date().toISOString().slice(0, 10),
    };
  }
}
