import { plan } from './career-plan';

test('normalizes aliases and keeps a capstone when requirements are covered', () => {
  const profile = {
    skills: ['PostgreSQL', 'python', 'Excel', 'PowerBI', 'Statistics'],
    preferences: { targetCareer: 'Data Analyst' },
  };
  const result = plan(profile, [], []);
  expect(result.gaps).toEqual([]);
  expect(result.steps.map((s) => s.skill)).toEqual(['Portfolio project']);
  expect(result.careers[0].matchingSkills).toHaveLength(5);
});

test('semantic fit ranks paths independently of the path being explored', () => {
  const result = plan(
    { skills: [], preferences: {} },
    [{ skillsRequired: ['Docker'] }],
    [0, 0, 1],
    'cloud-engineer',
  );
  expect(result.careers[0].id).toBe('data-analyst');
  expect(result.gaps.find((g) => g.name === 'Docker')?.reason).toContain('1 of 1');
  expect(result.steps[1].status).toBe('Locked');
});
