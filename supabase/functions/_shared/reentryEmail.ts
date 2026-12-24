// The email a participant gets when they come back to a multi-day study from
// SONA on a browser we have not seen before (sonaReentry.ts). It carries their
// current session link, so it goes only to the address on their enrollment.
// Same visual shell as exclusionWithdrawEmail.ts.

import { LAB_TIMEZONE } from './labDate.ts'

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** "Thursday, December 24 at 3:00 p.m.", lab time; null when there is no usable date. */
export function expiryText(iso: string | null | undefined): string | null {
  const d = iso ? new Date(iso) : null
  if (!d || Number.isNaN(d.getTime())) return null
  const day  = new Intl.DateTimeFormat('en-CA', { timeZone: LAB_TIMEZONE, weekday: 'long', month: 'long', day: 'numeric' }).format(d)
  const time = new Intl.DateTimeFormat('en-CA', { timeZone: LAB_TIMEZONE, hour: 'numeric', minute: '2-digit' }).format(d)
  return `${day} at ${time}`
}

export function renderReentryEmail(vars: {
  study_title: string | null
  link_url: string
  expires_at: string | null
  contact_email: string
}): { subject: string; html: string; text: string } {
  const study   = vars.study_title ? vars.study_title.replace(/[\r\n]+/g, ' ').trim() : 'your RADlab study'
  const subject = vars.study_title ? `Your link to ${study}` : 'Your RADlab study link'
  const until   = expiryText(vars.expires_at)
  const works   = until ? `It works until ${until} (Toronto time).` : ''

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>RADlab</title>
</head>
<body style="margin:0;padding:0;background-color:#FCF0F5;font-family:Arial,Helvetica,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#FCF0F5;padding:40px 20px;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;">
          <tr>
            <td style="padding:0 0 24px 0;">
              <p style="margin:0;font-family:Georgia,'Times New Roman',serif;font-size:22px;color:#1c1c1e;font-weight:normal;">RADlab</p>
              <p style="margin:4px 0 0 0;font-size:12px;color:#6b6c70;font-family:Arial,Helvetica,sans-serif;">Regulatory &amp; Affective Dynamics Lab · University of Toronto</p>
            </td>
          </tr>
          <tr>
            <td style="background-color:#ffffff;border-radius:12px;padding:40px;box-shadow:0 1px 4px rgba(0,0,0,0.06);">
              <p style="margin:0 0 16px 0;font-size:16px;color:#1c1c1e;line-height:1.6;">You opened ${vars.study_title ? `<strong>${esc(study)}</strong>` : esc(study)} from SONA on a new device or browser. Here is your link to continue.${works ? ` ${esc(works)}` : ''}</p>
              <table cellpadding="0" cellspacing="0" style="margin:24px 0 0 0;"><tr>
                <td style="background-color:#f068a4;border-radius:8px;">
                  <a href="${esc(vars.link_url)}" style="display:inline-block;padding:14px 32px;color:#ffffff;font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:600;text-decoration:none;">Continue the study →</a>
                </td>
              </tr></table>
              <p style="margin:16px 0 0 0;font-size:12px;color:#6b6c70;">Or copy this link: <a href="${esc(vars.link_url)}" style="color:#f068a4;word-break:break-all;">${esc(vars.link_url)}</a></p>
              <p style="margin:24px 0 0 0;font-size:12px;color:#6b6c70;border-top:1px solid #f5f5f5;padding-top:16px;">This link is personal to you, so please don't share it. Questions: <a href="mailto:${esc(vars.contact_email)}" style="color:#f068a4;">${esc(vars.contact_email)}</a>.</p>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 0 0 0;">
              <p style="margin:0;font-size:12px;color:#6b6c70;line-height:1.6;">You are receiving this because someone opened the study with your SONA ID. If that wasn't you, ignore this message. They were not shown your link or your answers.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`

  const text = `You opened ${study} from SONA on a new device or browser. Here is your link to continue.${works ? ` ${works}` : ''}

${vars.link_url}

This link is personal to you, so please don't share it. Questions: ${vars.contact_email}

You are receiving this because someone opened the study with your SONA ID. If that wasn't you, ignore this message. They were not shown your link or your answers.`

  return { subject, html, text }
}
