/**
 * NomadPay mark — compass rose + ascending trendline + "$", in the teal brand palette
 * (#031716 · #032F30 · #0A7075 · #0C969C · #6BA3BE) with neon-aqua highlights. Pure SVG string so it can be inlined in React,
 * served as /icon.svg and rasterised by next/og.
 */
export function logoSvg({ id = 'np', background = false, size }: { id?: string; background?: boolean; size?: number } = {}) {
  const long = [0, 90, 180, 270]
  const short = [45, 135, 225, 315]
  const point = (angle: number, tip: number, base: number, half: number) =>
    `<g transform="rotate(${angle} 256 256)"><path d="M256 ${tip}L${256 - half} ${base}H256Z" fill="url(#${id}a)"/><path d="M256 ${tip}L${256 + half} ${base}H256Z" fill="url(#${id}b)"/></g>`
  const dims = size ? ` width="${size}" height="${size}"` : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"${dims}>
<defs>
<linearGradient id="${id}a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2DF5E0"/><stop offset="1" stop-color="#0C969C"/></linearGradient>
<linearGradient id="${id}b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0A7075"/><stop offset="1" stop-color="#032F30"/></linearGradient>
<linearGradient id="${id}s" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#19D3C5"/><stop offset="1" stop-color="#E8FFFC"/></linearGradient>
<linearGradient id="${id}bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#032F30"/><stop offset="1" stop-color="#031716"/></linearGradient>
<radialGradient id="${id}g"><stop offset="0" stop-color="#19D3C5" stop-opacity=".32"/><stop offset="1" stop-color="#19D3C5" stop-opacity="0"/></radialGradient>
</defs>
${background ? `<rect width="512" height="512" rx="112" fill="url(#${id}bg)"/><rect x="5" y="5" width="502" height="502" rx="107" fill="none" stroke="#6BA3BE" stroke-opacity=".14" stroke-width="3"/>` : ''}
<g${background ? ' transform="translate(51 51) scale(.8)"' : ''}>
<circle cx="256" cy="256" r="250" fill="url(#${id}g)"/>
${short.map((a) => point(a, 70, 200, 26)).join('')}
${long.map((a) => point(a, 10, 210, 42)).join('')}
<circle cx="256" cy="256" r="146" fill="#031716" stroke="url(#${id}a)" stroke-width="14"/>
<circle cx="256" cy="256" r="124" fill="none" stroke="#6BA3BE" stroke-opacity=".28" stroke-width="4" stroke-dasharray="3 12"/>
<rect x="196" y="292" width="28" height="74" rx="5" fill="#0C969C" fill-opacity=".45"/>
<rect x="238" y="266" width="28" height="100" rx="5" fill="#0C969C" fill-opacity=".6"/>
<rect x="280" y="240" width="28" height="126" rx="5" fill="#0C969C" fill-opacity=".75"/>
<path d="M150 334L222 264L262 302L360 198" fill="none" stroke="url(#${id}s)" stroke-width="30" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M408 150L388 232L326 172Z" fill="url(#${id}s)" stroke="url(#${id}s)" stroke-width="8" stroke-linejoin="round"/>
<path d="M284 180c-10-14-46-16-52 4s50 18 48 42-40 22-52 8M257 160v94" fill="none" stroke="url(#${id}s)" stroke-width="13" stroke-linecap="round"/>
</g>
</svg>`
}
