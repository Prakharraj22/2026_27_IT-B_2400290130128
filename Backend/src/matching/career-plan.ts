const roles = [
  {
    id: 'backend-developer',
    title: 'Backend Developer',
    description: 'Design and build the server-side logic, APIs and databases that power applications.',
    requiredSkills: ['Java', 'Spring Boot', 'SQL', 'REST APIs', 'Docker', 'System Design'],
    recommendedProjects: [
      'Build a REST API with authentication',
      'Containerize an existing project with Docker',
      'Design a rate-limited API gateway',
    ],
    learningSuggestions: [
      'Spring Boot fundamentals course',
      'Docker for backend developers',
      'System design primer',
    ],
    potentialRoles: ['Backend Engineer', 'API Developer', 'Platform Engineer'],
    medianSalary: '₹8–14 LPA',
    demand: 'High',
  },
  {
    id: 'software-engineer',
    title: 'Software Engineer',
    description: 'A generalist engineering role spanning frontend, backend and systems work.',
    requiredSkills: ['DSA', 'Java', 'React', 'SQL', 'System Design', 'Git'],
    recommendedProjects: ['Full-stack app with CI/CD', 'Distributed URL shortener'],
    learningSuggestions: ['Grokking the System Design Interview', 'Advanced DSA patterns'],
    potentialRoles: ['Software Engineer', 'Full-Stack Developer', 'Product Engineer'],
    medianSalary: '₹7–13 LPA',
    demand: 'High',
  },
  {
    id: 'data-analyst',
    title: 'Data Analyst',
    description: 'Turn raw data into dashboards, reports and decisions using SQL and visualization tools.',
    requiredSkills: ['SQL', 'Python', 'Excel', 'Power BI', 'Statistics'],
    recommendedProjects: ['Sales dashboard in Power BI', 'Exploratory data analysis on a public dataset'],
    learningSuggestions: ['Statistics for data analysis', 'Power BI fundamentals'],
    potentialRoles: ['Data Analyst', 'Business Analyst', 'Reporting Analyst'],
    medianSalary: '₹5–9 LPA',
    demand: 'Steady',
  },
  {
    id: 'ml-engineer',
    title: 'Machine Learning Engineer',
    description: 'Build, train and deploy models that power intelligent product features.',
    requiredSkills: ['Python', 'Statistics', 'PyTorch', 'SQL', 'System Design', 'MLOps'],
    recommendedProjects: ['End-to-end image classifier with deployment', 'Kaggle competition submission'],
    learningSuggestions: ['Mathematics for machine learning', 'PyTorch fundamentals', 'MLOps basics'],
    potentialRoles: ['ML Engineer', 'Applied Scientist', 'AI Engineer'],
    medianSalary: '₹9–18 LPA',
    demand: 'Growing',
  },
  {
    id: 'cloud-engineer',
    title: 'Cloud Engineer',
    description: 'Design and manage the cloud infrastructure applications run on.',
    requiredSkills: ['Linux', 'AWS', 'Docker', 'Kubernetes', 'Networking', 'Terraform'],
    recommendedProjects: ['Deploy a 3-tier app on AWS', 'Kubernetes cluster from scratch'],
    learningSuggestions: ['AWS Cloud Practitioner', 'Docker & Kubernetes essentials'],
    potentialRoles: ['Cloud Engineer', 'DevOps Engineer', 'Site Reliability Engineer'],
    medianSalary: '₹8–15 LPA',
    demand: 'Growing',
  },
];

const practice: Record<string, string> = {
  Java: 'Implement a typed service and unit-test its failure cases.',
  'Spring Boot': 'Expose a validated endpoint and test it with MockMvc.',
  SQL: 'Join three tables and compare query plans before and after indexing.',
  'REST APIs': 'Design paginated endpoints and test status codes and invalid requests.',
  Docker: 'Build a reproducible image and verify it runs with a clean volume.',
  'System Design': 'Diagram the request path and document two scaling tradeoffs.',
  DSA: 'Compare two search implementations and explain their time complexity.',
  React: 'Build an accessible filterable list with loading and error states.',
  Git: 'Create a feature branch, resolve a conflict and review the resulting diff.',
  Python: 'Clean a CSV and test the transformation on incomplete rows.',
  Excel: 'Build a pivot table and reconcile totals against the source.',
  'Power BI': 'Create a dashboard with a measure and interactive filters.',
  Statistics: 'Estimate a confidence interval and explain the sampling assumptions.',
  PyTorch: 'Train a small classifier and compare validation metrics to a baseline.',
  MLOps: 'Version a model and simulate a rollback after a failed evaluation.',
  Linux: 'Run a service with restricted permissions and inspect its logs.',
  AWS: 'Sketch a least-privilege deployment and estimate its monthly cost.',
  Kubernetes: 'Deploy locally and verify rolling updates and readiness checks.',
  Networking: 'Trace DNS resolution and diagnose a failed HTTP connection.',
  Terraform: 'Review a local plan and verify a second apply is idempotent.',
};

export const roleTexts = roles.map((r) => [r.title, r.description, ...r.requiredSkills].join(', '));
const key = (s: string) => s.toLowerCase().replace(/[ ._-]/g, '');
function skillKey(s: string) {
  const aliases = new Map([
    ['restapi', 'restapis'],
    ['reactjs', 'react'],
    ['k8s', 'kubernetes'],
    ['postgresql', 'sql'],
    ['mysql', 'sql'],
    ['amazonwebservices', 'aws'],
    ['datastructuresandalgorithms', 'dsa'],
  ]);
  return aliases.get(key(s)) ?? key(s);
}

export function plan(
  profile: { skills: string[]; preferences: Record<string, unknown> },
  jobs: { skillsRequired: unknown }[],
  similarities: number[],
  target?: string,
) {
  const prefs = profile.preferences;
  const known = new Set(profile.skills.map(skillKey));
  const goal = key(String(prefs.targetCareer ?? ''));
  const selected = roles.find((r) => [r.id, r.title, ...r.potentialRoles].some((s) => key(s) === goal));
  const careers = roles
    .map((role, i) => {
      const matchingSkills = role.requiredSkills.filter((s) => known.has(skillKey(s)));
      const missingSkills = role.requiredSkills.filter((s) => !known.has(skillKey(s)));
      const coverage = matchingSkills.length / role.requiredSkills.length;
      const semantic = Math.max(0, Math.min(1, similarities[i] ?? 0));
      const alignment = Math.round(70 * coverage + 20 * semantic + (role === selected ? 10 : 0));
      const aiExplanation = [
        role === selected ? 'This is your chosen path.' : '',
        'Your profile covers ' +
          matchingSkills.length +
          ' of ' +
          role.requiredSkills.length +
          ' core skills.',
        matchingSkills.length ? 'Matches include ' + matchingSkills.slice(0, 3).join(', ') + '.' : '',
        missingSkills.length
          ? 'Focus next on ' + missingSkills[0] + '.'
          : 'Build a portfolio project to demonstrate your skills.',
      ]
        .filter(Boolean)
        .join(' ');
      return { ...role, alignment, matchingSkills, missingSkills, aiExplanation };
    })
    .sort((a, b) => b.alignment - a.alignment);
  const career = careers.find((c) => c.id === (target || selected?.id)) ?? careers[0];
  const postings = jobs.map(
    (j) =>
      new Set(
        Array.isArray(j.skillsRequired)
          ? j.skillsRequired.filter((s) => typeof s === 'string').map(skillKey)
          : [],
      ),
  );
  const gaps = career.missingSkills.map((name, i) => {
    const count = postings.filter((set) => set.has(skillKey(name))).length;
    const priority = i === 0 || count >= Math.max(1, jobs.length / 4) ? 'High' : count ? 'Medium' : 'Low';
    return {
      name,
      priority,
      reason:
        (i === 0 ? 'First missing foundation. ' : '') +
        (jobs.length ? count + ' of ' + jobs.length + ' catalog jobs list this skill. ' : '') +
        practice[name],
    };
  });
  const sequence = [...career.missingSkills, 'Portfolio project'];
  let unlocked = true;
  const steps = sequence.map((skill, i) => {
    const project = i === sequence.length - 1;
    const id = career.id + '-' + key(skill);
    const done = prefs['completed:' + id] === true;
    const status = done ? 'Completed' : unlocked ? 'In Progress' : 'Locked';
    unlocked = unlocked && done;
    return {
      id,
      skill,
      status,
      progress: done ? 100 : 0,
      description: project
        ? career.recommendedProjects[0] + '. Publish a demo and document your design decisions.'
        : practice[skill],
      estimatedTime: project ? '1–2 weeks' : '3–5 hours',
      prerequisites: sequence.slice(0, i),
      resources: (project
        ? career.recommendedProjects
        : [skill + ' fundamentals', skill + ' worked examples']
      ).map((title) => ({ title, type: project ? 'Project' : 'Study topic' })),
    };
  });
  return { careers, targetId: career.id, gaps, steps };
}
