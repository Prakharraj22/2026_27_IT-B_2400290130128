import { Injectable } from '@nestjs/common';
import { PrismaService } from '../shared/database/prisma.service';
import { Profile } from '@prisma/client';

@Injectable()
export class ProfilesRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByUserId(userId: string): Promise<Profile | null> {
    return this.prisma.profile.findUnique({ where: { userId } });
  }

  async findById(id: string): Promise<Profile | null> {
    return this.prisma.profile.findUnique({ where: { id } });
  }

  async updateProfile(
    userId: string,
    data: {
      toggleSavedJobId?: string;
      fullName?: string;
      headline?: string;
      location?: string;
      yearsExperience?: number;
      preferences?: Record<string, any>;
      projects?: Record<string, any>[];
      experience?: Record<string, any>[];
      certifications?: Record<string, any>[];
    },
  ): Promise<Profile> {
    // Lock the row while merging partial preference updates from different tabs.
    if (data.preferences || 'toggleSavedJobId' in data) {
      return this.prisma.$transaction(async tx => {
        await tx.$queryRaw`SELECT user_id FROM auth.profiles WHERE user_id = ${userId}::uuid FOR UPDATE`;
        const current = await tx.profile.findUniqueOrThrow({ where: { userId } });
        const { toggleSavedJobId, ...fields } = data;
        const preferences = { ...(current.preferences as Record<string, any>), ...data.preferences };
        if (toggleSavedJobId) {
          const ids = new Set<string>(Array.isArray(preferences.savedJobIds) ? preferences.savedJobIds : []);
          if (!ids.delete(toggleSavedJobId)) ids.add(toggleSavedJobId);
          preferences.savedJobIds = [...ids];
        }
        return tx.profile.update({
          where: { userId },
          data: {
            ...fields,
            preferences,
            updatedAt: new Date(),
          },
        });
      });
    }
    return this.prisma.profile.update({
      where: { userId },
      data: {
        ...data,
        updatedAt: new Date(),
      },
    });
  }

  async updateSkills(userId: string, skills: string[]): Promise<Profile> {
    return this.prisma.profile.update({
      where: { userId },
      data: { skills, updatedAt: new Date() },
    });
  }

  async updateEmbedding(userId: string, embedding: number[]): Promise<void> {
    const vectorStr = `[${embedding.join(',')}]`;
    await this.prisma.$executeRawUnsafe(
      `UPDATE auth.profiles SET embedding = $1::public.vector, updated_at = NOW() WHERE user_id = $2::uuid`,
      vectorStr,
      userId,
    );
  }

  async getProfileEmbedding(userId: string): Promise<number[] | null> {
    const result = await this.prisma.$queryRawUnsafe<Array<{ embedding: string | null }>>(
      `SELECT embedding::text as embedding FROM auth.profiles WHERE user_id = $1::uuid`,
      userId,
    );
    if (!result || result.length === 0 || !result[0]?.embedding) return null;
    const cleaned = result[0].embedding.replace(/[\[\]]/g, '');
    if (!cleaned.trim()) return null;
    return cleaned.split(',').map(Number);
  }
}
