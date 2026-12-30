import {
  Controller,
  Get,
  Inject,
  NotFoundException,
  ConflictException,
  Param,
  Patch,
  Query,
  Request,
} from '@nestjs/common';
import { ProfilesService } from '../profiles/profiles.service';
import { PrismaService } from '../shared/database/prisma.service';
import { EMBEDDING_PROVIDER } from '../shared/interfaces/embedding-provider.interface';
import { LocalEmbeddings } from '../shared/local-embeddings';
import { plan, roleTexts } from './career-plan';

@Controller({ version: '1' })
export class CareersController {
  private vectors?: Promise<number[][]>;

  constructor(
    private profiles: ProfilesService,
    private db: PrismaService,
    @Inject(EMBEDDING_PROVIDER) private embeddings: LocalEmbeddings,
  ) {}

  @Get('careers')
  async recommendations(@Request() req: { user: { id: string } }, @Query('target') target?: string) {
    const profile = await this.profiles.getMyProfile(req.user.id);
    const prepared = await this.embeddings.prepare(profile);
    let similarities: number[] = [];
    if (prepared) {
      this.vectors ??= Promise.all(roleTexts.map((text) => this.embeddings.getEmbedding(text))).catch(
        (error) => {
          this.vectors = undefined;
          throw error;
        },
      );
      similarities = (await this.vectors).map((v) =>
        v.reduce((sum, x, i) => sum + x * prepared.vector[i], 0),
      );
    }
    const jobs = await this.db.job.findMany({ select: { skillsRequired: true } });
    const result = plan(profile, jobs, similarities, target);
    if (target && result.targetId !== target) throw new NotFoundException('Unknown career');
    return result;
  }

  @Patch('roadmap/:id/complete')
  async complete(
    @Request() req: { user: { id: string } },
    @Param('id') id: string,
    @Query('target') target: string,
  ) {
    const current = await this.recommendations(req, target);
    const step = current.steps.find((s) => s.id === id);
    if (!step) throw new NotFoundException('Unknown step');
    if (step.status === 'Locked') throw new ConflictException('Complete the prerequisites first');
    if (step.status !== 'Completed') {
      await this.profiles.updateProfile(req.user.id, { preferences: { ['completed:' + id]: true } }, {});
    }
    return this.recommendations(req, current.targetId);
  }
}
