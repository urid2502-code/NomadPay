import Link from 'next/link'

export const metadata = { title: 'Privacy · NomadPay' }

export default function PrivacyPage() {
  return (
    <article className="space-y-4 px-5 pb-10 pt-8 text-sm leading-relaxed text-muted">
      <h1 className="text-2xl font-extrabold text-ink">Privacy policy</h1>
      <p>NomadPay is a personal travel-budget app. This page explains what it stores and why.</p>
      <h2 className="pt-2 font-bold text-ink">What we store</h2>
      <ul className="list-disc space-y-1 ps-5">
        <li>Your Google account&apos;s name, email address and profile picture, used only to sign you in and show who you are.</li>
        <li>The trips, destinations, expenses and settlements you enter (including optional notes, receipt photos and locations).</li>
        <li>For friends you invite: their name and the shared expenses that involve them.</li>
      </ul>
      <h2 className="pt-2 font-bold text-ink">Where it lives</h2>
      <p>Data is saved on your device first and synced to a private database hosted by Supabase. It is never sold, shared with advertisers or used for anything other than running the app.</p>
      <p>So nothing is lost if that database fails, an encrypted (AES-256, password-protected) backup copy of the synced data is emailed once a week to the app&apos;s operator only. It is used only to restore data.</p>
      <h2 className="pt-2 font-bold text-ink">Your choices</h2>
      <p>You can sign out at any time (this removes the data from that device). To delete your account and all of its data, email urid2502@gmail.com.</p>
      <p className="pt-4"><Link href="/" className="font-semibold text-aurora">← Back to NomadPay</Link></p>
    </article>
  )
}
