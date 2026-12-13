/**
 * NomadPay mark — compass rose + ascending trendline + "$". Pure SVG string so it can be inlined in React and served
 * as /icon.svg. With `themed`, every colour reads a CSS variable set by the chosen colour theme (src/lib/accents.ts),
 * falling back to the Electric-lime brand palette.
 */
const LIME = {
  neon: '#E4FF6B', accent: '#C6F432', mid: '#8CC21A', dark: '#4E6E0E', deep: '#1E2A08', ink: '#0C1003', tint: '#F8FFE0', steel: '#B5C98A',
}
type Key = keyof typeof LIME

export function logoSvg({ id = 'np', background = false, size, themed = false }: { id?: string; background?: boolean; size?: number; themed?: boolean } = {}) {
  const c = (k: Key) => (themed ? `var(--lg-${k}, ${LIME[k]})` : LIME[k])
  const stop = (offset: number, k: Key, opacity?: number) =>
    `<stop offset="${offset}" style="stop-color:${c(k)}${opacity === undefined ? '' : `;stop-opacity:${opacity}`}"/>`
  const long = [0, 90, 180, 270]
  const short = [45, 135, 225, 315]
  const point = (angle: number, tip: number, base: number, half: number) =>
    `<g transform="rotate(${angle} 256 256)"><path d="M256 ${tip}L${256 - half} ${base}H256Z" fill="url(#${id}a)"/><path d="M256 ${tip}L${256 + half} ${base}H256Z" fill="url(#${id}b)"/></g>`
  const dims = size ? ` width="${size}" height="${size}"` : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"${dims}>
<defs>
<linearGradient id="${id}a" x1="0" y1="0" x2="1" y2="1">${stop(0, 'neon')}${stop(1, 'mid')}</linearGradient>
<linearGradient id="${id}b" x1="0" y1="0" x2="1" y2="1">${stop(0, 'dark')}${stop(1, 'deep')}</linearGradient>
<linearGradient id="${id}s" x1="0" y1="1" x2="1" y2="0">${stop(0, 'accent')}${stop(1, 'tint')}</linearGradient>
<linearGradient id="${id}bg" x1="0" y1="0" x2="1" y2="1">${stop(0, 'deep')}${stop(1, 'ink')}</linearGradient>
<radialGradient id="${id}g">${stop(0, 'accent', 0.32)}${stop(1, 'accent', 0)}</radialGradient>
</defs>
${background ? `<rect width="512" height="512" rx="112" fill="url(#${id}bg)"/><rect x="5" y="5" width="502" height="502" rx="107" fill="none" style="stroke:${c('steel')}" stroke-opacity=".14" stroke-width="3"/>` : ''}
<g${background ? ' transform="translate(51 51) scale(.8)"' : ''}>
<circle cx="256" cy="256" r="250" fill="url(#${id}g)"/>
${short.map((a) => point(a, 70, 200, 26)).join('')}
${long.map((a) => point(a, 10, 210, 42)).join('')}
<circle cx="256" cy="256" r="146" style="fill:${c('ink')}" stroke="url(#${id}a)" stroke-width="14"/>
<circle cx="256" cy="256" r="124" fill="none" style="stroke:${c('steel')}" stroke-opacity=".28" stroke-width="4" stroke-dasharray="3 12"/>
<rect x="196" y="292" width="28" height="74" rx="5" style="fill:${c('mid')}" fill-opacity=".45"/>
<rect x="238" y="266" width="28" height="100" rx="5" style="fill:${c('mid')}" fill-opacity=".6"/>
<rect x="280" y="240" width="28" height="126" rx="5" style="fill:${c('mid')}" fill-opacity=".75"/>
<path d="M150 334L222 264L262 302L360 198" fill="none" stroke="url(#${id}s)" stroke-width="30" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M408 150L388 232L326 172Z" fill="url(#${id}s)" stroke="url(#${id}s)" stroke-width="8" stroke-linejoin="round"/>
<path d="M284 180c-10-14-46-16-52 4s50 18 48 42-40 22-52 8M257 160v94" fill="none" stroke="url(#${id}s)" stroke-width="13" stroke-linecap="round"/>
</g>
</svg>`
}
