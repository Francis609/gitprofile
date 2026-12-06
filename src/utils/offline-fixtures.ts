import type { Article } from '../interfaces/article';
import type { GithubProject } from '../interfaces/github-project';
import type { Profile } from '../interfaces/profile';

export const offlineProfile: Profile = {
  avatar: '/fixtures/avatar.svg',
  name: 'Francis Alex Kandulna',
  bio: 'Software Engineer | MicroServices',
  location: 'Local machine',
  company: 'Local development',
};

export const offlineGithubProjects: GithubProject[] = [
  {
    name: 'offline-demo-app',
    html_url: '#offline-demo-app',
    description: 'Sample repository served entirely from local fixture data.',
    stargazers_count: '42',
    forks_count: '7',
    language: 'TypeScript',
  },
  {
    name: 'offline-toolkit',
    html_url: '#offline-toolkit',
    description: 'A second fixture repository for testing portfolio layouts.',
    stargazers_count: '18',
    forks_count: '3',
    language: 'JavaScript',
  },
];

export const offlineArticles: Article[] = [
  {
    title: 'Working offline with local fixtures',
    thumbnail: '/fixtures/article.svg',
    link: '#offline-article',
    publishedAt: new Date('2025-01-15T12:00:00Z'),
    description: 'A sample article that does not need a remote blog service.',
    categories: ['offline', 'development'],
  },
];
