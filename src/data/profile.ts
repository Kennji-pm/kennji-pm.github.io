import rawRepos from './github-repos.json';

export interface GitHubRepo {
  name: string;
  description: string | null;
  language: string | null;
  stargazers_count: number;
  forks_count: number;
  html_url: string;
  homepage: string | null;
  pushed_at: string;
  fork: boolean;
}

export interface ProjectItem {
  slug: string;
  index: string;
  title: string;
  subtitle: string;
  year: string;
  role: string;
  stack: string[];
  repoName: string;
  repoUrl: string;
  summary: string;
  challenge: string;
  architecture: string;
  accent: string;
  motif: string;
  timeline: { step: string; title: string; detail: string }[];
}

export const GITHUB_REPOS: GitHubRepo[] = rawRepos as GitHubRepo[];

export const LANG_COLORS: Record<string, string> = {
  Java: '#F59E0B',
  PowerShell: '#38BDF8',
  Python: '#14B8A6',
  JavaScript: '#FBBF24',
  PHP: '#FB7185',
  Lua: '#60A5FA',
  CSS: '#F472B6',
  Other: '#9CA3AF',
};

export const PROFILE = {
  handle: 'Kennji-pm',
  name: 'Hayakawa Kennji',
  company: 'Vastellic Interactive',
  location: 'VietNam',
  timezone: 'Asia/Ho_Chi_Minh',
  status: 'AVAILABLE FOR WORK',
  githubUrl: 'https://github.com/Kennji-pm',
  facebookUrl: 'https://m.facebook.com/KennjiPM',
  email: 'contact@kennji.dev',
  avatarUrl: 'https://avatars.githubusercontent.com/u/66234381?v=4',
  bio: 'Building NightfallPaymentCenter, NightfallAutoQuest, and 14+ open-source systems at Vastellic Interactive since 2020.',
};

export const JOURNEY_MILESTONES = [
  {
    year: '2020',
    title: 'PocketMine & PHP Foundations',
    project: 'AutoSellGUI · HoiPhuc',
    detail: 'Started shipping multiplayer server plugins in PHP, learning event loops and player economy state.',
    accent: '#f59e0b',
  },
  {
    year: '2022',
    title: 'Discord Automation & Desktop HUDs',
    project: 'StarlightAbsolute-Bot · PearlUI_Rainmeter',
    detail: 'Expanded into Node.js modular bot architectures and Lua desktop telemetry widgets.',
    accent: '#ea580c',
  },
  {
    year: '2024',
    title: 'Vastellic Interactive & System Tooling',
    project: 'TranslateFileTools · PlayerJoinAddress',
    detail: 'Built Python localization pipelines, network address utilities, and full-stack web tooling.',
    accent: '#f59e0b',
  },
  {
    year: '2026',
    title: 'NightfallCore Infrastructure',
    project: 'NightfallPaymentCenter · NightfallAutoQuest · PCHealthCheck',
    detail: 'Architecting async payment ledgers, quest engines, and Windows SMART diagnostics.',
    accent: '#f59e0b',
  },
];

export const SKILLS = [
  { name: 'Java / JVM', category: 'Backend & Plugins', level: 94, note: 'NightfallCore · Paper · Async SQL', color: '#f59e0b', ease: 'steps(12)' },
  { name: 'TypeScript / JS', category: 'Web & Bots', level: 92, note: 'Astro · Bun · WebGL · Discord API', color: '#ea580c', ease: 'steps(12)' },
  { name: 'GSAP / Barba / Lenis', category: 'Motion Systems', level: 90, note: 'Shaders · Flip · ScrollTrigger', color: '#f59e0b', ease: 'steps(10)' },
  { name: 'Python', category: 'Automation', level: 88, note: 'TranslateFileTools · CLI Pipelines', color: '#d97706', ease: 'steps(10)' },
  { name: 'PHP / PocketMine', category: 'Game Servers', level: 85, note: 'Economy · PlayerJoinAddress', color: '#ea580c', ease: 'steps(10)' },
  { name: 'PowerShell / Win32', category: 'Diagnostics', level: 84, note: 'PCHealthCheck · CIM / SMART', color: '#f59e0b', ease: 'steps(10)' },
  { name: 'CSS / Swiss Grid', category: 'Interface', level: 93, note: 'Layout Systems · Typography', color: '#d97706', ease: 'steps(12)' },
  { name: 'Lua / Rainmeter', category: 'Desktop', level: 80, note: 'PearlUI_Rainmeter HUD', color: '#f59e0b', ease: 'steps(8)' },
];

export const PROJECTS: ProjectItem[] = [
  {
    slug: 'nightfall-payment-center',
    index: '01',
    title: 'Nightfall Payment Center',
    subtitle: 'Card & bank top-up engine built on NightfallCore',
    year: '2026',
    role: 'Lead Systems Architect',
    stack: ['Java', 'NightfallCore', 'Async HTTP', 'SQL'],
    repoName: 'NightfallPaymentCenter',
    repoUrl: 'https://github.com/Kennji-pm/NightfallPaymentCenter',
    summary:
      'High-reliability payment gateway plugin supporting telco cards and banking webhooks, engineered on NightfallCore with strict transaction idempotency.',
    challenge:
      'Handling concurrent top-up callbacks without race conditions, duplicate balance credits, or main-thread server lag.',
    architecture:
      'Non-blocking async worker queue paired with atomic ledger commits, signed webhook verification, and configurable retry backoff.',
    accent: '#F59E0B',
    motif: 'NET // LEDGER',
    timeline: [
      { step: '01', title: 'Core Contract', detail: 'Defined immutable transaction states and NightfallCore service hooks.' },
      { step: '02', title: 'Async Pipeline', detail: 'Isolated HTTP gateway polling and webhook verification off the tick thread.' },
      { step: '03', title: 'Bank & Card Adapters', detail: 'Unified telco card and bank transfer flows behind one driver interface.' },
      { step: '04', title: 'Production Hardening', detail: 'Added audit logs, anti-replay guards, and instant admin reconciliation.' },
    ],
  },
  {
    slug: 'nightfall-auto-quest',
    index: '02',
    title: 'Nightfall Auto Quest',
    subtitle: 'Dynamic quest orchestration with soft economy integration',
    year: '2026',
    role: 'Gameplay & Backend Dev',
    stack: ['Java', 'Economy API', 'Event Bus', 'YAML'],
    repoName: 'NightfallAutoQuest',
    repoUrl: 'https://github.com/Kennji-pm/NightfallAutoQuest',
    summary:
      'Automatic quest management engine with progressive milestones, soft economy hooks, and zero-restart configuration reloading.',
    challenge:
      'Keeping quest progress tracking lightweight across hundreds of simultaneous player events per second.',
    architecture:
      'Event-filtered listener registry with batched progress flushes and pluggable economy reward adapters.',
    accent: '#ea580c',
    motif: 'QUEST // ENGINE',
    timeline: [
      { step: '01', title: 'Quest Schema', detail: 'Designed declarative quest chains with weighted conditions and cooldowns.' },
      { step: '02', title: 'Event Indexing', detail: 'Indexed active objectives by event type to skip irrelevant listeners.' },
      { step: '03', title: 'Economy Bridge', detail: 'Built soft-dependency bridges for Vault and custom Nightfall currencies.' },
      { step: '04', title: 'Live Telemetry', detail: 'Added completion rate tracking and hot-reloadable reward tables.' },
    ],
  },
  {
    slug: 'pc-health-check',
    index: '03',
    title: 'PC Health Check',
    subtitle: 'Automated Windows system diagnostics & telemetry script',
    year: '2026',
    role: 'Systems Engineer',
    stack: ['PowerShell', 'WMI / CIM', 'SMART', 'CLI'],
    repoName: 'PCHealthCheck',
    repoUrl: 'https://github.com/Kennji-pm/PCHealthCheck',
    summary:
      'Zero-dependency PowerShell diagnostic suite that inspects disk SMART health, thermal headroom, memory pressure, and startup bottlenecks.',
    challenge:
      'Surfacing actionable hardware and OS diagnostics without requiring bloated third-party installers.',
    architecture:
      'Pure CIM/WMI query pipeline formatted into clean terminal tables with threshold-based warning flags.',
    accent: '#d97706',
    motif: 'SYS // DIAG',
    timeline: [
      { step: '01', title: 'Hardware Probes', detail: 'Mapped CPU, RAM, NVMe SMART, and battery wear counters via CIM.' },
      { step: '02', title: 'Bottleneck Audit', detail: 'Added background service and startup impact scoring.' },
      { step: '03', title: 'CLI Report', detail: 'Crafted high-contrast terminal output for instant triage.' },
      { step: '04', title: 'One-Command Run', detail: 'Packaged for zero-dependency execution on clean Windows hosts.' },
    ],
  },
  {
    slug: 'starlight-absolute-bot',
    index: '04',
    title: 'Starlight Absolute Bot',
    subtitle: 'Modular Discord automation & community operations suite',
    year: '2022',
    role: 'Creator & Maintainer',
    stack: ['JavaScript', 'Node.js', 'Discord API', 'Modular'],
    repoName: 'StarlightAbsolute-Bot',
    repoUrl: 'https://github.com/Kennji-pm/StarlightAbsolute-Bot',
    summary:
      'Custom Discord bot built for community engagement, moderation workflows, and interactive slash-command utilities.',
    challenge:
      'Keeping command handlers decoupled while supporting rapid feature iteration for live servers.',
    architecture:
      'Dynamic command/event loader with per-guild configuration state and clean embed builders.',
    accent: '#F59E0B',
    motif: 'BOT // DISCORD',
    timeline: [
      { step: '01', title: 'Command Loader', detail: 'Built hot-discoverable command and event module registration.' },
      { step: '02', title: 'Moderation Suite', detail: 'Implemented role guards, audit logging, and automated filters.' },
      { step: '03', title: 'Interactive Embeds', detail: 'Created rich status cards and reaction-driven workflows.' },
      { step: '04', title: 'Community Deploy', detail: 'Operated continuously for active gaming communities.' },
    ],
  },
];
