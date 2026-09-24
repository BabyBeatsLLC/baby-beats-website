using System.Net;
using System.Net.Mail;
using System.Net.Mime;
using System.Text.Encodings.Web;
using Microsoft.Extensions.Options;

namespace BabyBeats.Web.Booking;

public interface IBookingNotifier
{
    Task<bool> SendAsync(BookingRequest request, CancellationToken cancellationToken);
}

/// <summary>
/// Delivers booking requests by e-mail over SMTP. Configured for Gmail
/// (smtp.gmail.com, STARTTLS on port 587) with an app password, so the studio
/// inbox receives every request straight from Google with no third party in the
/// path. Carries no NuGet dependency &mdash; <see cref="SmtpClient"/> is in the BCL.
/// </summary>
public sealed class SmtpBookingNotifier(
    IOptions<SmtpOptions> options,
    ILogger<SmtpBookingNotifier> logger) : IBookingNotifier
{
    private readonly SmtpOptions _options = options.Value;

    public async Task<bool> SendAsync(BookingRequest request, CancellationToken cancellationToken)
    {
        if (!_options.IsConfigured)
        {
            logger.LogError("SMTP is not configured; booking from {Email} was not e-mailed.", request.Email);
            return false;
        }

        using var client = new SmtpClient(_options.Host, _options.Port)
        {
            EnableSsl = true,
            DeliveryMethod = SmtpDeliveryMethod.Network,
            Credentials = new NetworkCredential(_options.User, _options.Password),
            Timeout = 20_000
        };

        // The request itself. If this does not go, the visitor is told to telephone.
        try
        {
            using var toStudio = BuildStudioMessage(request);
            await client.SendMailAsync(toStudio, cancellationToken);
        }
        catch (Exception ex) when (ex is SmtpException or InvalidOperationException or IOException or FormatException)
        {
            logger.LogError(ex, "SMTP refused the booking notification for {Email}.", request.Email);
            return false;
        }

        // A short text alert via the carrier e-mail-to-SMS gateway. Best effort: a failure here
        // does not change the outcome the visitor sees — the studio e-mail already went.
        if (!string.IsNullOrWhiteSpace(_options.SmsToAddress))
        {
            try
            {
                using var text = new MailMessage
                {
                    From = new MailAddress(_options.FromEmail, _options.FromName),
                    Subject = "Baby Beats booking",
                    Body = BuildSmsText(request),
                    IsBodyHtml = false
                };
                // One or more gateway addresses, comma-separated (e.g. both @txt.att.net and @mms.att.net).
                foreach (var address in _options.SmsToAddress.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
                {
                    text.To.Add(new MailAddress(address));
                }
                await client.SendMailAsync(text, cancellationToken);
            }
            catch (Exception ex) when (ex is SmtpException or InvalidOperationException or IOException or FormatException)
            {
                logger.LogWarning(ex, "Could not send the SMS alert for {Email}; the studio e-mail was delivered.", request.Email);
            }
        }

        // A courtesy copy to the expectant mother. A failure here must not claim the request was lost.
        if (_options.SendConfirmationToVisitor)
        {
            try
            {
                using var toVisitor = BuildVisitorMessage(request);
                await client.SendMailAsync(toVisitor, cancellationToken);
            }
            catch (Exception ex) when (ex is SmtpException or InvalidOperationException or IOException or FormatException)
            {
                logger.LogWarning(ex, "Could not send the confirmation copy to {Email}; the studio copy was delivered.", request.Email);
            }
        }

        return true;
    }

    private MailMessage BuildStudioMessage(BookingRequest r)
    {
        var message = new MailMessage
        {
            From = new MailAddress(_options.FromEmail, _options.FromName),
            Subject = $"New booking request — {r.Name}",
            Body = BuildStudioText(r),
            IsBodyHtml = false
        };
        message.To.Add(new MailAddress(_options.ToEmail, _options.ToName));
        // Replying in the inbox goes straight to the customer.
        message.ReplyToList.Add(new MailAddress(r.Email, r.Name));
        message.AlternateViews.Add(AlternateView.CreateAlternateViewFromString(
            BuildStudioHtml(r), null, MediaTypeNames.Text.Html));
        return message;
    }

    private MailMessage BuildVisitorMessage(BookingRequest r)
    {
        var message = new MailMessage
        {
            From = new MailAddress(_options.FromEmail, "Baby Beats Ultrasound & Boutique"),
            Subject = "We have your request — Baby Beats Ultrasound & Boutique",
            Body = BuildVisitorText(r),
            IsBodyHtml = false
        };
        message.To.Add(new MailAddress(r.Email, r.Name));
        message.ReplyToList.Add(new MailAddress(_options.ToEmail, _options.ToName));
        message.AlternateViews.Add(AlternateView.CreateAlternateViewFromString(
            BuildVisitorHtml(r), null, MediaTypeNames.Text.Html));
        return message;
    }

    private static string Or(string? value, string fallback) =>
        string.IsNullOrWhiteSpace(value) ? fallback : value.Trim();

    private static bool HasBears(BookingRequest r) =>
        !string.IsNullOrWhiteSpace(r.Bears) && r.Bears.Trim() != "0";

    // Kept short: carrier gateways truncate, and some split a long message into several texts.
    private static string BuildSmsText(BookingRequest r) =>
        string.Join('\n', new[]
        {
            "New Baby Beats booking",
            r.Name.Trim(),
            Or(r.Phone, "no phone given"),
            Or(r.Package, "package not chosen"),
            !string.IsNullOrWhiteSpace(r.Bears) && r.Bears != "0" ? $"{r.Bears} heartbeat bear(s)" : "",
            Or(r.Weeks, "")
        }.Where(line => !string.IsNullOrWhiteSpace(line)));

    private static string BuildStudioText(BookingRequest r) =>
        $"""
         New booking request from babybeats.com

         Name:            {r.Name}
         Email:           {r.Email}
         Phone:           {Or(r.Phone, "not given")}
         Package:         {Or(r.Package, "not selected")}
         Heartbeat bears: {Or(r.Bears, "0")}
         How far along:   {Or(r.Weeks, "not given")}
         Preferred time:  {Or(r.PreferredDay, "no preference")}

         Message:
         {Or(r.Message, "(none)")}

         Reply straight to this email to reach her.
         """;

    private static string BuildStudioHtml(BookingRequest r)
    {
        var e = HtmlEncoder.Default;

        return $"""
                <div style="font-family:Segoe UI,Helvetica,Arial,sans-serif;color:#3c3c3e;max-width:560px">
                  <h2 style="color:#5a5a5c;font-weight:600;margin:0 0 4px">New booking request</h2>
                  <p style="color:#8a8a8e;margin:0 0 20px;font-size:14px">from babybeats.com</p>
                  <table cellpadding="0" cellspacing="0" style="width:100%;font-size:15px;border-collapse:collapse">
                    {Row("Name", e.Encode(r.Name))}
                    {Row("Email", $"<a href=\"mailto:{e.Encode(r.Email)}\" style=\"color:#c2637a\">{e.Encode(r.Email)}</a>")}
                    {Row("Phone", e.Encode(Or(r.Phone, "not given")))}
                    {Row("Package", e.Encode(Or(r.Package, "not selected")))}
                    {Row("Heartbeat bears", e.Encode(Or(r.Bears, "0")))}
                    {Row("How far along", e.Encode(Or(r.Weeks, "not given")))}
                    {Row("Preferred time", e.Encode(Or(r.PreferredDay, "no preference")))}
                  </table>
                  <h3 style="color:#5a5a5c;font-weight:600;margin:24px 0 6px;font-size:15px">Message</h3>
                  <p style="margin:0;white-space:pre-wrap;line-height:1.6">{e.Encode(Or(r.Message, "(none)"))}</p>
                </div>
                """;

        static string Row(string label, string value) =>
            $"""
             <tr>
               <td style="padding:7px 16px 7px 0;color:#8a8a8e;white-space:nowrap;vertical-align:top">{label}</td>
               <td style="padding:7px 0;font-weight:500">{value}</td>
             </tr>
             """;
    }

    private static string BuildVisitorText(BookingRequest r) =>
        $"""
         Hi {r.Name.Split(' ')[0]},

         Your request reached us and it is already on my desk. I answer every one
         myself, and I will be in touch soon.

         Here is what you sent:
           Package:        {Or(r.Package, "still deciding — that is completely fine")}{(HasBears(r) ? $"\n  Heartbeat bears: {r.Bears!.Trim()}" : "")}
           How far along:  {Or(r.Weeks, "not given")}
           Preferred time: {Or(r.PreferredDay, "no preference")}

         If anything changes, or if you just have a question you forgot to ask,
         reply straight to this email. It comes to me.

         Talk soon,
         Marta Gibbs, RDMS
         Baby Beats Ultrasound & Boutique
         Alamogordo, New Mexico
         (575) 494-5594
         """;

    private static string BuildVisitorHtml(BookingRequest r)
    {
        var e = HtmlEncoder.Default;
        var first = e.Encode(r.Name.Split(' ')[0]);

        return $"""
                <div style="font-family:Georgia,serif;color:#3c3c3e;max-width:540px;line-height:1.7">
                  <p style="font-size:22px;color:#c2637a;margin:0 0 20px">Hi {first},</p>
                  <p style="margin:0 0 16px">
                    Your request reached us and it is already on my desk. I answer every one myself,
                    and I will be in touch soon.
                  </p>
                  <table cellpadding="0" cellspacing="0" style="margin:24px 0;padding:16px 20px;background:#fdf0f2;border-radius:10px;font-family:Segoe UI,Helvetica,Arial,sans-serif;font-size:14px">
                    <tr><td style="padding:4px 14px 4px 0;color:#8a8a8e">Package</td><td style="padding:4px 0">{e.Encode(Or(r.Package, "still deciding — that is completely fine"))}</td></tr>
                    {(HasBears(r) ? $"""<tr><td style="padding:4px 14px 4px 0;color:#8a8a8e">Heartbeat bears</td><td style="padding:4px 0">{e.Encode(r.Bears!.Trim())}</td></tr>""" : "")}
                    <tr><td style="padding:4px 14px 4px 0;color:#8a8a8e">How far along</td><td style="padding:4px 0">{e.Encode(Or(r.Weeks, "not given"))}</td></tr>
                    <tr><td style="padding:4px 14px 4px 0;color:#8a8a8e">Preferred time</td><td style="padding:4px 0">{e.Encode(Or(r.PreferredDay, "no preference"))}</td></tr>
                  </table>
                  <p style="margin:0 0 16px">
                    If anything changes, or if you just have a question you forgot to ask,
                    reply straight to this email. It comes to me.
                  </p>
                  <p style="margin:28px 0 0">
                    Talk soon,<br>
                    <strong style="color:#5a5a5c">Marta Gibbs, RDMS</strong><br>
                    <span style="font-family:Segoe UI,Helvetica,Arial,sans-serif;font-size:13px;color:#8a8a8e">
                      Baby Beats Ultrasound &amp; Boutique &middot; Alamogordo, New Mexico &middot; (575) 494-5594
                    </span>
                  </p>
                </div>
                """;
    }
}
