# Baby Beats Ultrasound &amp; Boutique

Marketing site for Baby Beats Ultrasound &amp; Boutique, Alamogordo, New Mexico.

The site is overwhelmingly static HTML. The single dynamic feature is the booking form on
`/contact`, which posts to a minimal API endpoint that emails the studio one message with the
request and the expectant mother one confirmation copy. Mail goes out over SMTP (Gmail by
default). Every submission is also appended to `App_Data/bookings.jsonl` the moment it arrives,
so a mail failure never loses a booking.

## Layout

```
BabyBeats.slnx
src/BabyBeats.Web/
  Program.cs                    static files, clean URLs, rate limiting, POST /api/booking
  Booking/
    BookingRequest.cs           form payload and validation rules
    SmtpOptions.cs              SMTP configuration binding
    BookingLog.cs               appends every request to App_Data/bookings.jsonl
    BookingNotifier.cs          SMTP send, plus both email bodies
  web.config                    IIS compression, MIME types, request limits
  appsettings.json              SMTP settings (app password intentionally blank)
  wwwroot/
    index.html services.html pricing.html about.html faq.html contact.html 404.html
    css/site.css                the whole design system
    js/site.js                  nav, scroll reveals, BPM ticker, form submission
    img/                        logo, favicon, studio and boutique photography
```

No build step, no Node toolchain, and no third-party NuGet packages — mail goes out through
`System.Net.Mail.SmtpClient` in the BCL, so `dotnet publish` is the entire pipeline.

## Running locally

```powershell
dotnet run --project src\BabyBeats.Web
```

Then open the URL printed in the console (`http://localhost:5137` by default).

Without an SMTP app password the form returns HTTP 502 and the page shows the "please call the
studio" message — but the submission is still written to `App_Data/bookings.jsonl`. Everything
else works offline.

### From VS Code

Open the `BabyBeatsWebsite` folder (not `src`) so the `.vscode` config is picked up.

- **F5** — builds, starts on <http://localhost:5137>, opens a browser, and attaches the
  debugger. Breakpoints in `Program.cs` and `BookingNotifier.cs` are hit.
- **Ctrl+Shift+B** — build only.
- **Ctrl+Shift+P → Tasks: Run Task → `watch`** — `dotnet watch`, which rebuilds and restarts
  when you change C# code.

**Editing content does not need any of that.** The pages, CSS and JS are plain files read from
disk on every request, and caching is disabled in Development, so save the file and press
refresh in the browser. No rebuild, no restart. Only C# changes require a restart.

`dotnet watch` does not trigger a browser reload for changes to files under `wwwroot` — it only
watches compiled sources — so a manual refresh is the loop for content work.

To exercise the API, open `src/BabyBeats.Web/BabyBeats.Web.http` and use the **Send Request**
links (needs the REST Client extension, which `.vscode/extensions.json` recommends). It covers
the success path, validation failures, the honeypot and the rate limit.

## Configuring email

Mail is sent over SMTP. The defaults in `appsettings.json` target Gmail for
`babybeatsllc@gmail.com`; only the app password is missing.

1. On the sending Google account, turn on **2-Step Verification**.
2. Create an **app password** (Google Account → Security → App passwords). It is sixteen
   characters, shown once.
3. Give it to the app — never in `appsettings.json`:

```powershell
# local development
dotnet user-secrets set "Smtp:Password" "the sixteen char app password" --project src\BabyBeats.Web

# production — set on the IIS site, then recycle the app pool
setx Smtp__Password "the sixteen char app password" /M
```

Double underscore is the separator for nested keys in environment variables.

| Setting | Meaning |
| --- | --- |
| `Smtp:Host` / `Smtp:Port` | SMTP server (default `smtp.gmail.com` / `587`, STARTTLS) |
| `Smtp:User` | Mailbox that authenticates to SMTP |
| `Smtp:Password` | App password for that mailbox — **set via secret/env var only** |
| `Smtp:FromEmail` | From address; for Gmail this must equal `Smtp:User` |
| `Smtp:ToEmail` | Inbox that receives booking requests |
| `Smtp:SendConfirmationToVisitor` | Send the courtesy copy to the mother (default `true`) |
| `Smtp:SmsToAddress` | Optional carrier e-mail-to-SMS gateway (e.g. `5551234567@txt.att.net`) for a short text alert on each booking — blank disables it |

### Text alerts

Set `Smtp:SmsToAddress` to your phone's carrier gateway address and every booking also sends a
short text:

| Carrier | Gateway address |
| --- | --- |
| AT&T | `<10-digit-number>@txt.att.net` |
| T-Mobile | `<10-digit-number>@tmomail.net` |
| Verizon | `<10-digit-number>@vtext.com` (Verizon has been retiring this — may not deliver) |
| Google Fi | `<10-digit-number>@msg.fi.google.com` |

This rides the same SMTP connection, costs nothing, and is best-effort: a gateway failure is
logged and never affects the booking. For guaranteed delivery, use an SMS provider (Twilio)
instead — that needs an account, a number, and US A2P 10DLC registration.

Sending "from" a `gmail.com` address is fine for the studio copy but can land the visitor
confirmation in spam for some recipients. If a domain is available, use a From address at that
domain and add its SPF/DKIM records.

Check configuration at any time with `GET /api/health`, which reports `emailConfigured` without
revealing the password.

Every submission is appended to `App_Data/bookings.jsonl` (one JSON object per line) before mail
is attempted, so requests are never lost to a delivery failure. That folder is gitignored; on
IIS it must be writable by the app pool identity.

## Deploying

`deploy.bat` publishes and pushes the site to the production VM over Web Deploy. It prompts for
the password, which is never stored, echoed, or written to disk.

```powershell
.\deploy.bat -WhatIf    # ask the server what would change, change nothing
.\deploy.bat            # deploy for real
```

Defaults are `datahoney-vm-web-prod-1.northcentralus.cloudapp.azure.com`, site `www.babybeatsllc.com`,
user `deploy.babybeats` (the script asks for the user name with this as the default; press Enter to
keep it); override with `-Server`, `-SiteName`, `-UserName`. The batch file is a
thin wrapper around `deploy.ps1` — call the script directly from CI (passing `-Password` as a
SecureString), or set `BABYBEATS_NOPAUSE=1` so the double-click convenience `pause` cannot hang
an automated run.

The sync deliberately preserves two things on the server so a deploy never destroys
configuration: the `logs\` folder, and `appsettings.Production.json`. Putting the SMTP app
password in that file is therefore the simplest way to configure production — it survives every
deploy. (Consider also excluding `App_Data\` from the sync so the booking log is not
overwritten.)

`-enableRule:AppOffline` drops an `app_offline.htm` during the copy, which is what makes IIS
release the locked `BabyBeats.Web.dll`. Without it the deploy fails with a file-in-use error.

## Setting up IIS on the server

1. Install the **ASP.NET Core Hosting Bundle** for .NET 10 on the server. This registers the
   `AspNetCoreModuleV2` handler that `web.config` expects. Restart IIS afterwards
   (`net stop was /y && net start w3svc`).
2. Publish:

   ```powershell
   dotnet publish src\BabyBeats.Web -c Release -o publish
   ```

3. Copy the contents of `publish\` to the site folder, e.g. `C:\inetpub\BabyBeats`.
4. Point an IIS site at that folder. Set the application pool to **No Managed Code** — the app
   runs in-process under the ASP.NET Core Module, not the .NET Framework CLR.
5. Give the app pool identity read access to the folder, and **write** access to `App_Data\`.
6. Set `Smtp__Password` as a machine environment variable (or in the site's
   Configuration Editor) and recycle the pool. Outbound TCP to `smtp.gmail.com:587` must be
   allowed from the server.

`dotnet publish` rewrites the `aspNetCore` element in `web.config` with the real process path
and leaves the compression, MIME and request-limit settings intact.

### Notes on the hosting setup

- **Clean URLs.** `/services` is rewritten to `/services.html` by middleware, so no IIS URL
  Rewrite module is required.
- **Routing order matters.** `UseRouting()` is called explicitly *after* the static file
  middleware. Auto-inserted routing would select the catch-all fallback endpoint first, and
  `StaticFileMiddleware` stands down whenever an endpoint is already selected — every page
  would 404.
- **Rate limiting.** The booking endpoint allows 5 submissions per IP per 10 minutes and
  returns 429 beyond that. Behind a reverse proxy you would need forwarded-headers handling
  for this to partition on the real client IP.
- **Spam.** A hidden `website` honeypot field silently accepts and discards bot submissions,
  returning the normal success response so the bot does not retry.
- **CSP.** A restrictive Content-Security-Policy is set in middleware. It permits framing from
  `https://www.google.com` for the map embed on the contact page, and Google Analytics
  (`G-TDZ6VSWP28`) scripts, beacons and pixels from `googletagmanager.com` /
  `google-analytics.com`. The GA bootstrap lives in `wwwroot/js/analytics.js` because inline
  scripts are blocked. Adding any other third-party script or font would require amending it.

## Editing content

Every page is hand-written HTML sharing one stylesheet, so the header and footer are duplicated
across the seven pages. When changing navigation, address, phone or hours, update all of them.

Brand colours are sampled from the studio logo and defined once as custom properties at the top
of `css/site.css`: pink `#F0909C`, charcoal `#5A5A5C`.

The teddy bear is inline SVG rather than an image so its heart can beat — a `lubdub` keyframe on
the heart group, a `stroke-dashoffset` sweep on the EKG trace, and staggered opacity on the
probe waves. All of it is disabled under `prefers-reduced-motion`.

## Content disclaimer

The site copy, pricing, credentials, statistics and testimonials were written as prototype
content and are **not factual**. Review and replace everything before going live — in
particular the medical and safety claims, the ARDMS/RDMS credential statements, the
Maternal-Fetal Medicine over-read claim, the address, and the phone number, which is currently
a reserved fictional number.
