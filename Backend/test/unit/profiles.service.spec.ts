import { Test, TestingModule } from '@nestjs/testing';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { BadRequestException } from '@nestjs/common';
import { ProfilesService } from '../../src/profiles/profiles.service';
import { ProfilesRepository } from '../../src/profiles/profiles.repository';
import { AuthRepository } from '../../src/auth/auth.repository';
import { EVENTS } from '../../src/shared/events/event-bus.interface';

describe('ProfilesService (Unit Tests)', () => {
  let service: ProfilesService;
  let profilesRepo: jest.Mocked<ProfilesRepository>;
  let authRepo: jest.Mocked<AuthRepository>;
  let eventEmitter: jest.Mocked<EventEmitter2>;

  beforeEach(async () => {
    const mockProfilesRepo = {
      findByUserId: jest.fn(),
      findById: jest.fn(),
      updateProfile: jest.fn(),
      updateSkills: jest.fn(),
      updateEmbedding: jest.fn(),
      getProfileEmbedding: jest.fn(),
    };

    const mockAuthRepo = {
      findUserById: jest.fn(),
    };

    const mockEventEmitter = {
      emit: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProfilesService,
        { provide: ProfilesRepository, useValue: mockProfilesRepo },
        { provide: AuthRepository, useValue: mockAuthRepo },
        { provide: EventEmitter2, useValue: mockEventEmitter },
      ],
    }).compile();

    service = module.get<ProfilesService>(ProfilesService);
    profilesRepo = module.get(ProfilesRepository);
    authRepo = module.get(AuthRepository);
    eventEmitter = module.get(EventEmitter2);
  });

  it('combines manual and imported skills without counting duplicates', async () => {
    const preferences = { manualSkills: [
      { name: 'react', proficiency: 'Advanced' },
      { name: 'Java', proficiency: 'Beginner' },
    ] };
    const profile = { userId: 'u', skills: ['React', 'SQL'], preferences } as any;
    profilesRepo.findByUserId.mockResolvedValue(profile);
    profilesRepo.updateProfile.mockResolvedValue(profile);
    authRepo.findUserById.mockResolvedValue({ email: 'u@example.org' } as any);
    const result = await service.updateProfile('u', { preferences }, {});
    expect(result.skills).toEqual(['react', 'SQL', 'Java']);
    expect(result.email).toBe('u@example.org');
    expect((await service.getMyProfile('u')).skills).toEqual(result.skills);
    expect(profile.skills).toEqual(['React', 'SQL']);
  });

  it('rejects invalid manual proficiency before saving', async () => {
    profilesRepo.findByUserId.mockResolvedValue({ userId: 'u' } as any);
    const preferences = { manualSkills: [{ name: 'SQL', proficiency: 'invalid' }] };
    await expect(service.updateProfile('u', { preferences }, {})).rejects.toThrow(BadRequestException);
    expect(profilesRepo.updateProfile).not.toHaveBeenCalled();
  });

  describe('updateProfile', () => {
    it('should reject update if skills field is directly provided', async () => {
      await expect(
        service.updateProfile('user-1', {}, { skills: ['Hacking'] }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should update permitted fields and emit user.profile.updated event', async () => {
      profilesRepo.findByUserId.mockResolvedValue({
        id: 'prof-1',
        userId: 'user-1',
        skills: ['TypeScript'],
        preferences: {},
        createdAt: new Date(),
        updatedAt: new Date(),
      } as any);

      profilesRepo.updateProfile.mockResolvedValue({
        id: 'prof-1',
        userId: 'user-1',
        fullName: 'Jane Doe',
        headline: 'Lead Architect',
        skills: ['TypeScript'],
        preferences: {},
        createdAt: new Date(),
        updatedAt: new Date(),
      } as any);

      const res = await service.updateProfile(
        'user-1',
        { fullName: 'Jane Doe', headline: 'Lead Architect' },
        {},
      );

      expect(res.fullName).toBe('Jane Doe');
      expect(eventEmitter.emit).toHaveBeenCalledWith(
        EVENTS.USER_PROFILE_UPDATED,
        expect.objectContaining({ userId: 'user-1' }),
      );
    });

    it('should persist and return projects/experience/certifications', async () => {
      profilesRepo.findByUserId.mockResolvedValue({
        id: 'prof-1',
        userId: 'user-1',
        skills: [],
        preferences: {},
        createdAt: new Date(),
        updatedAt: new Date(),
      } as any);

      const projects = [{ id: 'p1', title: 'Tracker App', skills: ['React'] }];
      const experience = [{ id: 'e1', role: 'Intern', company: 'Acme', duration: '2025' }];
      const certifications = [{ id: 'c1', name: 'AWS Dev', issuer: 'AWS', year: 2025 }];

      profilesRepo.updateProfile.mockResolvedValue({
        id: 'prof-1',
        userId: 'user-1',
        skills: [],
        projects,
        experience,
        certifications,
        preferences: {},
        createdAt: new Date(),
        updatedAt: new Date(),
      } as any);

      const res = await service.updateProfile('user-1', { projects, experience, certifications } as any, {});

      expect(profilesRepo.updateProfile).toHaveBeenCalledWith(
        'user-1',
        expect.objectContaining({ projects, experience, certifications }),
      );
      expect(res.projects).toEqual(projects);
      expect(res.experience).toEqual(experience);
      expect(res.certifications).toEqual(certifications);
    });
  });

  describe('getPublicProfile', () => {
    it('should sanitize public view and omit email and preferences', async () => {
      profilesRepo.findById.mockResolvedValue({
        id: 'prof-1',
        userId: 'user-1',
        fullName: 'Public Jane',
        headline: 'Engineer',
        location: 'Remote',
        yearsExperience: 5,
        skills: ['Node.js', 'PostgreSQL'],
        preferences: { minSalary: 120000 },
        createdAt: new Date(),
        updatedAt: new Date(),
      } as any);

      const publicProfile = await service.getPublicProfile('prof-1');

      expect(publicProfile.id).toBe('prof-1');
      expect(publicProfile.fullName).toBe('Public Jane');
      expect((publicProfile as any).email).toBeUndefined();
      expect((publicProfile as any).preferences).toBeUndefined();
    });
  });
});

describe('Profile preference persistence', () => {
  it('toggles bookmarks for the owner without replacing skills or other preferences', async () => {
    const manualSkills = [{ name: 'SQL', proficiency: 'Advanced' }];
    const rows: Record<string, any> = {
      alice: { preferences: { manualSkills, education: 'BSc' } },
      bob: { preferences: {} },
    };
    const tx = {
      $queryRaw: jest.fn(),
      profile: {
        findUniqueOrThrow: jest.fn(({ where }) => rows[where.userId]),
        update: jest.fn(({ where, data }) => Object.assign(rows[where.userId], data)),
      },
    };
    const repo = new ProfilesRepository({ $transaction: (run: (transaction: typeof tx) => unknown) => run(tx) } as any);
    await repo.updateProfile('alice', { toggleSavedJobId: 'job-1' });
    await repo.updateProfile('alice', { preferences: { interests: ['Data'] } });
    expect(rows.alice.preferences).toEqual({
      manualSkills, education: 'BSc', interests: ['Data'], savedJobIds: ['job-1'],
    });
    expect(rows.bob.preferences).toEqual({});
    await repo.updateProfile('alice', { toggleSavedJobId: 'job-1' });
    expect(rows.alice.preferences.savedJobIds).toEqual([]);
    expect(rows.alice).not.toHaveProperty('toggleSavedJobId');
  });
});
