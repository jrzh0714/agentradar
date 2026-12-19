import 'server-only'

// Accept only a public creator page. Never propagate query strings, payment
// details or a URL supplied by a visitor to an outbound payment link.
export function koFiPage(raw: string | undefined = process.env.KOFI_PAGE_URL): string | null {
  const handle = raw?.trim().match(/^https:\/\/(?:www\.)?ko-fi\.com\/([a-z0-9_-]+)\/?$/i)?.[1]
  return handle ? `https://ko-fi.com/${handle}` : null
}
