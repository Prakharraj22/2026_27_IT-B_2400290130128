# AI Career Intelligence Platform

Compare career paths, see which skills a role requires, and work through a learning plan built from your profile and PDF resume. The dashboard connects your next learning step with job matches and hiring trends.

## Explore the platform

| Page | What you can do |
| --- | --- |
| Profile and resume | Add skills, interests and a target role. Upload a PDF to extract additional skills. |
| Careers | Compare five paths using skill coverage, semantic similarity and your selected goal. |
| Skill gap | See which requirements you already meet and how often missing skills appear in the job catalog. |
| Roadmap | Complete practice tasks and a portfolio project. Progress is saved per account and career path. |
| Jobs | Review personalized matches, inspect the reasons behind each score and save jobs. |
| Market | Compare skill demand, hiring locations and advertised salary ranges across Indian IT postings sampled from Adzuna. |

The five paths are Backend Developer, Software Engineer, Data Analyst, Machine Learning Engineer and Cloud Engineer. Their requirements and exercises come from a curated catalog. Completing a roadmap step records progress. Update your profile to reflect new skills.

## Run locally

Use Node.js 22.12+ or 24 LTS with npm and Docker Compose v2. The commands below use PowerShell and start from the repository root. If PostgreSQL with pgvector and Redis already run locally, reuse those services and skip the Docker command.

### 1. Configure the environment

~~~powershell
if (!(Test-Path Backend/.env)) { Copy-Item Backend/.env.example Backend/.env }
if (!(Test-Path frontend/.env)) { Copy-Item frontend/.env.example frontend/.env }
~~~

- In [Backend/.env.example](Backend/.env.example), the database and Redis defaults match the [Compose services](Backend/docker-compose.yml). For an existing installation, set `DATABASE_URL`, `DIRECT_URL` and `REDIS_URL` in `Backend/.env` to match your local services.
- Set distinct random values for `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`, each at least 32 characters long. Keep credentials in the backend environment.
- The [frontend configuration](frontend/.env.example) uses `VITE_API_BASE_URL=http://localhost:3000/v1`. If you change the frontend port, include its origin in the backend's `CORS_ORIGINS`.

### 2. Start the API

~~~powershell
Set-Location Backend
npm ci
docker compose up -d --wait postgres redis
npm run prisma:generate
npm run prisma:deploy
npm run prisma:seed
npm run start:dev
~~~

The migrations enable pgvector and pgcrypto. The optional seed supplies synthetic jobs for trying out matching on a fresh database. The first matching request downloads the quantized MiniLM model into `Backend/.models` and may take longer than subsequent requests.

Open [Swagger API documentation](http://localhost:3000/v1/docs) to inspect the routes.

### 3. Start the web app

Open a second terminal at the repository root.

~~~powershell
Set-Location frontend
npm ci
npm run dev
~~~

[Create an account](http://localhost:5173/signup), finish onboarding and open [your dashboard](http://localhost:5173/dashboard). Try changing the target in [Skill Gap](http://localhost:5173/skill-gap), then follow the roadmap link and complete a step. Reload to check that progress persists.

## Enable Adzuna market insights

1. [Register for Adzuna API access](https://developer.adzuna.com/signup) and obtain your application ID and key.
2. Set both entries in `Backend/.env` using your own values.

   ~~~dotenv
   ADZUNA_APP_ID=your_app_id
   ADZUNA_APP_KEY=your_app_key
   ~~~

3. Restart the API. Sign in and open [Market Intelligence](http://localhost:5173/market). Check the latest import time and posting count. Without credentials, imports pause and the rest of the app remains available.

The backend checks for a missing daily sample at startup and schedules an import at **02:00 Asia/Kolkata** while running. Each import requests up to 50 recent Indian IT listings from [The Adzuna API](https://www.adzuna.in/). The market page reports this sample separately from the seeded matching catalog.

| Metric | How to read it |
| --- | --- |
| Demand | Counts distinct posting IDs mentioning each recognized skill in the selected 7, 30 or 90 days. |
| Growth | Compares posting counts with the preceding equal period. A 7-day comparison needs 14 consecutive daily samples and a nonzero prior count for that skill. |
| Salary | Shows the median and middle 50% of disclosed salary midpoints in INR lakh per year. Each role and location needs at least three observations. Predicted salaries are excluded. |

The page uses authenticated `GET /v1/market/live?days=30`. The older market overview, skill-trend and benchmark routes serve illustrative data. If an import fails, the page retains the last successful sample and flags the delay.

## Verify changes

Run these commands from the repository root.

~~~powershell
npm --prefix Backend run lint
npm --prefix Backend test -- --runInBand
npm --prefix Backend run test:e2e
npm --prefix Backend run build
npm --prefix frontend run lint
npm --prefix frontend test
npm --prefix frontend run build
~~~

For integration checks, build the backend first and point it at a migrated local development database. The [live test](Backend/test/live.cjs) creates temporary accounts and records, exercises PostgreSQL and pgvector, and cleans up its test data. It uses controlled Adzuna responses to test imports and outage recovery. Verify external API access separately through the market page.

~~~powershell
npm --prefix Backend run test:live:redis
~~~

Use `npm --prefix Backend run test:live` to run the database checks without Redis.

## Architecture

- [Frontend](frontend) uses React 19, TypeScript, Vite and Tailwind CSS, with GSAP, Lenis and Motion for interactions.
- [Backend](Backend) uses NestJS, Prisma, JWT authentication and Argon2id password hashing.
- PostgreSQL stores profiles, roadmap progress, jobs, embeddings and market samples. Redis supports caching and rate limiting.
- [Local embeddings](Backend/src/shared/local-embeddings.ts) use MiniLM through Transformers.js. [Career scoring](Backend/src/matching/career-plan.ts) combines up to 70 points for skill coverage, 20 for semantic similarity and 10 for the selected goal.

## Team of 4

| Member | Responsibility |
|---|---|
| **Member 1** | AI/ML and Recommendation Engine |
| **Member 2** | Backend, Database and Authentication |
| **Member 3** | Frontend, Dashboard and UX |
| **Member 4** | Data Pipeline, RAG, DevOps and QA |

## Future work

- Career coaching with retrieval-augmented generation
- Mock interviews and skill assessments
- Adaptive learning plans based on assessment results
