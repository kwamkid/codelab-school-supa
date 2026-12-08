import type { MetadataRoute } from 'next'

// PWA manifest — installable app for the office team (aoo-techstack/pwa-push)
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'CodeLab School — ระบบจัดการโรงเรียน',
    short_name: 'CodeLab',
    description: 'ระบบจัดการโรงเรียน CodeLab: แชท ทดลองเรียน คลาสเรียน',
    start_url: '/dashboard',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#ffffff',
    theme_color: '#ffffff',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
