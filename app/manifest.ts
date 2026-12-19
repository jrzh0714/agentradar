import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'AgentRadar',
    short_name: 'AgentRadar',
    description: 'AI-curated discovery for emerging agent tools and developer workflows.',
    start_url: '/',
    icons: [
      { src: '/radar.svg', sizes: 'any', type: 'image/svg+xml' },
      { src: '/radar-512.png', sizes: '512x512', type: 'image/png' },
    ],
    display: 'standalone',
    background_color: '#09090b',
    theme_color: '#09090b',
  }
}
