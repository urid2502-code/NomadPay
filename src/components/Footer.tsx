/** Credit line at the end of every page (sits above the floating tab bar thanks to <main>'s bottom padding). */
export function Footer() {
  return (
    <footer dir="ltr" className="mt-auto px-4 pt-8 text-center text-[11px] tracking-wide text-faint">
      Developed &amp; designed by{' '}
      <a href="https://www.instagram.com/uri_deutsch5/" target="_blank" rel="noopener noreferrer" className="font-semibold text-aurora underline-offset-2 hover:underline">
        Uri Deutsch
      </a>
    </footer>
  )
}
