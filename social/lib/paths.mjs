import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

export const SOCIAL_DIR = path.resolve(__dirname, '..')
export const ROOT_DIR = path.resolve(SOCIAL_DIR, '..')

export const PATHS = {
  root: ROOT_DIR,
  social: SOCIAL_DIR,
  registry: path.join(SOCIAL_DIR, 'registry', 'channels.json'),
  profileKit: path.join(SOCIAL_DIR, 'brand', 'profile-kit.json'),
  brandAssetsDir: path.join(SOCIAL_DIR, 'brand', 'assets'),
  postsFile: path.join(SOCIAL_DIR, 'content', 'posts.json'),
  localDir: path.join(SOCIAL_DIR, '.local'),
  accountStateFile: path.join(SOCIAL_DIR, '.local', 'accounts-state.json'),
  publishLogFile: path.join(SOCIAL_DIR, '.local', 'publish-log.json'),
  outboxDir: path.join(SOCIAL_DIR, '.local', 'outbox'),
  envExampleFile: path.join(ROOT_DIR, '.env.social.example'),
  envLocalFile: path.join(ROOT_DIR, '.env.social.local'),
  indexHtml: path.join(ROOT_DIR, 'index.html'),
  linksHtml: path.join(ROOT_DIR, 'public', 'links', 'index.html'),
  faviconSvg: path.join(ROOT_DIR, 'public', 'favicon.svg'),
}
