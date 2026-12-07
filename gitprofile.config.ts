// Personal stack first, followed by additional tools used in this project.
const personalSkills = [
  'JavaScript',
  'TypeScript',
  'React',
  'Next.js',
  'Vue.js',
  'Tailwind CSS',
  'Go',
  'PHP',
  'Node.js',
  'NestJS',
  'Express.js',
  'Laravel',
  'Gin',
  'PostgreSQL',
  'MySQL',
  'Redis',
  'Cassandra',
  'ClickHouse',
  'Elasticsearch',
  'AWS',
  'Firebase',
  'Docker',
  'Kubernetes',
  'Git',
  'GitHub',
  'GitHub Actions',
  'Python',
  'Vite',
  'Docker Compose',
  'DaisyUI',
  'Progressive Web Apps',
  'Playwright',
  'Vitest',
  'ESLint',
  'Prettier',
  'PostCSS',
  'Sentry',
  'E2B Code Interpreter',
  'Axios',
  'Date-fns',
  'DOMPurify',
  'Hotjar',
  'React Icons',
  'React Hooks',
  'React Refresh',
  'TypeScript ESLint',
  'Vite HTML Plugin',
  'Blog Integrations',
  'HTML5',
];

const CONFIG = {
  github: {
    username: 'Francis609', // Your GitHub org/user name. (This is the only required config)
  },
  /**
   * If you are deploying to https://<USERNAME>.github.io/, for example your repository is at https://github.com/arifszn/arifszn.github.io, set base to '/'.
   * If you are deploying to https://<USERNAME>.github.io/<REPO_NAME>/,
   * for example your repository is at https://github.com/arifszn/portfolio, then set base to '/portfolio/'.
   */
  base: '/gitprofile/',
  projects: {
    github: {
      display: true, // Display GitHub projects?
      header: 'Github Projects',
      mode: 'manual', // Mode can be: 'automatic' or 'manual'
      automatic: {
        sortBy: 'stars', // Sort projects by 'stars' or 'updated'
        limit: 8, // How many projects to display.
        exclude: {
          forks: false, // Forked projects will not be displayed if set to true.
          projects: [], // These projects will not be displayed. example: ['arifszn/my-project1', 'arifszn/my-project2']
        },
      },
      manual: {
        // Properties for manually specifying projects
        projects: [], // List of repository names to display.
      },
    },
    external: {
      header: 'Projects',
      projects: [],
    },
  },
  seo: {
    title: 'Developer Portfolio',
    description: 'GitHub portfolio and software projects.',
    imageURL: '',
  },
  social: {
    linkedin: '',
    x: '',
    mastodon: '',
    researchGate: '',
    facebook: '',
    instagram: '',
    reddit: '',
    threads: '',
    youtube: '',
    udemy: '',
    dribbble: '',
    behance: '',
    medium: '',
    dev: '',
    stackoverflow: '',
    discord: '',
    telegram: '',
    website: '',
    phone: '',
    email: '',
  },
  resume: { fileUrl: '' },
  // Edit personalSkills above to list your verified skills; detected tools are appended at build time.
  skills: personalSkills,
  experiences: [],
  certifications: [],
  educations: [
    {
      institution: 'Elitte College of Engineering',
      degree: 'BTech',
      from: '2022',
      to: '2025',
    },
  ],
  publications: [],
  // Blog posts are hidden until a verified username is configured.
  blog: {
    source: 'dev', // medium | dev
    username: '', // to hide blog section, keep it empty
    limit: 2, // How many articles to display. Max is 10.
  },
  googleAnalytics: {
    id: '', // GA3 tracking id/GA4 tag id UA-XXXXXXXXX-X | G-XXXXXXXXXX
  },
  // Track visitor interaction and behavior. https://www.hotjar.com
  hotjar: { id: '', snippetVersion: 6 },
  themeConfig: {
    defaultTheme: 'lofi',

    // Hides the switch in the navbar
    // Useful if you want to support a single color mode
    disableSwitch: false,

    // Should use the prefers-color-scheme media-query,
    // using user system preferences, instead of the hardcoded defaultTheme
    respectPrefersColorScheme: false,

    // Display the ring in Profile picture
    displayAvatarRing: true,

    // Available themes. To remove any theme, exclude from here.
    themes: [
      'light',
      'dark',
      'cupcake',
      'bumblebee',
      'emerald',
      'corporate',
      'synthwave',
      'retro',
      'cyberpunk',
      'valentine',
      'halloween',
      'garden',
      'forest',
      'aqua',
      'lofi',
      'pastel',
      'fantasy',
      'wireframe',
      'black',
      'luxury',
      'dracula',
      'cmyk',
      'autumn',
      'business',
      'acid',
      'lemonade',
      'night',
      'coffee',
      'winter',
      'dim',
      'nord',
      'sunset',
      'caramellatte',
      'abyss',
      'silk',
      'procyon',
    ],
  },

  // Optional Footer. Supports plain text or HTML.
  footer: 'Made with GitProfile',

  enablePWA: false,
};

export default CONFIG;
