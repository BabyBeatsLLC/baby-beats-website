using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Net.Mime;
using System.Text.Encodings.Web;
using Microsoft.Extensions.Options;

namespace BabyBeats.Web.Booking;

public interface IBookingNotifier
{
    Task<bool> SendAsync(BookingRequest request, CancellationToken cancellationToken);
}

/// <summary>
/// Posts booking requests to the SendGrid v3 Mail Send API over plain HTTP so the
/// site carries no third-party package dependency.
/// </summary>
public sealed class SendGridBookingNotifier(
    HttpClient http,
    IOptions<SendGridOptions> options,
    ILogger<SendGridBookingNotifier> logger) : IBookingNotifier
{
    private readonly SendGridOptions _options = options.Value;

    public async Task<bool> SendAsync(BookingRequest request, CancellationToken cancellationToken)
    {
        if (!_options.IsConfigured)
        {
            logger.LogError("SendGrid is not configured; booking from {Email} was not delivered.", request.Email);
            return false;
        }

        http.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", _options.ApiKey);

        var personalizations = new List<object>
        {
            new
            {
                to = new[] { new { email = _options.ToEmail, name = _options.ToName } },
                subject = $"New booking request — {request.Name}"
            }
        };

        var payload = new
        {
            personalizations,
            from = new { email = _options.FromEmail, name = _options.FromName },
            reply_to = new { email = request.Email, name = request.Name },
            content = new object[]
            {
                new { type = MediaTypeNames.Text.Plain, value = BuildStudioText(request) },
                new { type = MediaTypeNames.Text.Html,  value = BuildStudioHtml(request) }
            }
        };

        if (!await PostAsync(payload, request.Email, cancellationToken))
        {
            return false;
        }

        if (_options.SendConfirmationToVisitor)
        {
            var confirmation = new
            {
                personalizations = new[]
                {
                    new
                    {
                        to = new[] { new { email = request.Email, name = request.Name } },
                        subject = "We have your request — Baby Beats Ultrasound & Boutique"
                    }
                },
                from = new { email = _options.FromEmail, name = "Baby Beats Ultrasound & Boutique" },
                reply_to = new { email = _options.ToEmail, name = _options.ToName },
                content = new object[]
                {
                    new { type = MediaTypeNames.Text.Plain, value = BuildVisitorText(request) },
                    new { type = MediaTypeNames.Text.Html,  value = BuildVisitorHtml(request) }
                }
            };

            // A failed courtesy copy must not tell her the request itself did not arrive.
            await PostAsync(confirmation, request.Email, cancellationToken);
        }

        return true;
    }

    private async Task<bool> PostAsync(object payload, string visitorEmail, CancellationToken cancellationToken)
    {
        try
        {
            using var response = await http.PostAsJsonAsync("v3/mail/send", payload, cancellationToken);
            if (response.IsSuccessStatusCode)
            {
                return true;
            }

            var body = await response.Content.ReadAsStringAsync(cancellationToken);
            logger.LogError(
                "SendGrid rejected the message for {Email} with {StatusCode}: {Body}",
                visitorEmail, (int)response.StatusCode, body);
            return false;
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
        {
            logger.LogError(ex, "Could not reach SendGrid to deliver the request from {Email}.", visitorEmail);
            return false;
        }
    }

    private static string Or(string? value, string fallback) =>
        string.IsNullOrWhiteSpace(value) ? fallback : value.Trim();

    private static string BuildStudioText(BookingRequest r) =>
        $"""
         New booking request from babybeats.com

         Name:            {r.Name}
         Email:           {r.Email}
         Phone:           {Or(r.Phone, "not given")}
         Package:         {Or(r.Package, "not selected")}
         How far along:   {Or(r.Weeks, "not given")}
         Preferred time:  {Or(r.PreferredDay, "no preference")}
         Military family: {(r.MilitaryFamily ? "Yes" : "No")}

         Message:
         {Or(r.Message, "(none)")}

         Reply straight to this email to reach her.
         """;

    private static string BuildStudioHtml(BookingRequest r)
    {
        var e = HtmlEncoder.Default;
        var military = r.MilitaryFamily
            ? "<p style=\"margin:16px 0 0;padding:10px 14px;background:#fdf0f2;border-left:3px solid #f0909c;border-radius:4px;color:#5a5a5c\"><strong>Military family.</strong> Apply the 15% service discount.</p>"
            : "";

        return $"""
                <div style="font-family:Segoe UI,Helvetica,Arial,sans-serif;color:#3c3c3e;max-width:560px">
                  <h2 style="color:#5a5a5c;font-weight:600;margin:0 0 4px">New booking request</h2>
                  <p style="color:#8a8a8e;margin:0 0 20px;font-size:14px">from babybeats.com</p>
                  <table cellpadding="0" cellspacing="0" style="width:100%;font-size:15px;border-collapse:collapse">
                    {Row("Name", e.Encode(r.Name))}
                    {Row("Email", $"<a href=\"mailto:{e.Encode(r.Email)}\" style=\"color:#c2637a\">{e.Encode(r.Email)}</a>")}
                    {Row("Phone", e.Encode(Or(r.Phone, "not given")))}
                    {Row("Package", e.Encode(Or(r.Package, "not selected")))}
                    {Row("How far along", e.Encode(Or(r.Weeks, "not given")))}
                    {Row("Preferred time", e.Encode(Or(r.PreferredDay, "no preference")))}
                  </table>
                  <h3 style="color:#5a5a5c;font-weight:600;margin:24px 0 6px;font-size:15px">Message</h3>
                  <p style="margin:0;white-space:pre-wrap;line-height:1.6">{e.Encode(Or(r.Message, "(none)"))}</p>
                  {military}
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
         myself, usually the same day and always within one business day.

         Here is what you sent:
           Package:        {Or(r.Package, "still deciding — that is completely fine")}
           How far along:  {Or(r.Weeks, "not given")}
           Preferred time: {Or(r.PreferredDay, "no preference")}

         If anything changes, or if you just have a question you forgot to ask,
         reply straight to this email. It comes to me.

         Talk soon,
         Marta Gibbs, RDMS
         Baby Beats Ultrasound & Boutique
         Las Cruces, New Mexico
         (575) 555-0142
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
                    usually the same day and always within one business day.
                  </p>
                  <table cellpadding="0" cellspacing="0" style="margin:24px 0;padding:16px 20px;background:#fdf0f2;border-radius:10px;font-family:Segoe UI,Helvetica,Arial,sans-serif;font-size:14px">
                    <tr><td style="padding:4px 14px 4px 0;color:#8a8a8e">Package</td><td style="padding:4px 0">{e.Encode(Or(r.Package, "still deciding — that is completely fine"))}</td></tr>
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
                      Baby Beats Ultrasound &amp; Boutique &middot; Las Cruces, New Mexico &middot; (575) 555-0142
                    </span>
                  </p>
                </div>
                """;
    }
}
