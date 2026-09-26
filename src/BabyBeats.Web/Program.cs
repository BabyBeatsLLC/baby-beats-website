using System.ComponentModel.DataAnnotations;
using System.Globalization;
using System.Threading.RateLimiting;
using BabyBeats.Web.Booking;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.Rewrite;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Options;
using Microsoft.Net.Http.Headers;

var builder = WebApplication.CreateBuilder(args);

builder.Services.Configure<SmtpOptions>(builder.Configuration.GetSection(SmtpOptions.SectionName));
builder.Services.AddScoped<IBookingNotifier, SmtpBookingNotifier>();

// Writes every submission to disk before mail is attempted, so a delivery failure never loses one.
builder.Services.AddSingleton<BookingLog>();

// The booking form is the only writable surface on the site, so it gets its own budget.
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy("booking", context => RateLimitPartition.GetFixedWindowLimiter(
        partitionKey: context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        factory: _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = 5,
            Window = TimeSpan.FromMinutes(10),
            QueueLimit = 0
        }));
});

builder.Services.Configure<FormOptions>(options => options.MultipartBodyLengthLimit = 32 * 1024);

var app = builder.Build();

// One public address: send the bare domain to www so search engines and analytics see one site.
app.UseRewriter(new RewriteOptions().AddRedirectToWwwPermanent("babybeatsllc.com"));

if (!app.Environment.IsDevelopment())
{
    app.UseHsts();
}

app.Use(async (context, next) =>
{
    var headers = context.Response.Headers;
    headers["X-Content-Type-Options"] = "nosniff";
    headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
    headers["X-Frame-Options"] = "SAMEORIGIN";
    // `dotnet watch` live reload talks to its refresh server over a WebSocket on a random
    // port, which default-src would otherwise block. Production keeps the strict policy.
    // Google Analytics loads from googletagmanager.com and reports to google-analytics.com.
    const string googleAnalytics = "https://*.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com";
    var connectSrc = app.Environment.IsDevelopment()
        ? $"connect-src 'self' ws: wss: {googleAnalytics}; "
        : $"connect-src 'self' {googleAnalytics}; ";

    headers["Content-Security-Policy"] =
        $"default-src 'self'; img-src 'self' data: {googleAnalytics}; style-src 'self' 'unsafe-inline'; " +
        connectSrc +
        "script-src 'self' https://*.googletagmanager.com; frame-src https://www.google.com; form-action 'self'; base-uri 'self'";
    await next();
});

// Serve /services rather than /services.html, without duplicating every page into a folder.
app.Use(async (context, next) =>
{
    var path = context.Request.Path.Value;
    if (!string.IsNullOrEmpty(path) && path.Length > 1 && !Path.HasExtension(path))
    {
        var candidate = Path.Combine(app.Environment.WebRootPath, path.TrimStart('/').Replace('/', Path.DirectorySeparatorChar) + ".html");
        if (File.Exists(candidate))
        {
            context.Request.Path = path + ".html";
        }
    }

    await next();
});

app.UseDefaultFiles();
app.UseStaticFiles(new StaticFileOptions
{
    OnPrepareResponse = ctx =>
    {
        var headers = ctx.Context.Response.GetTypedHeaders();

        // Caching an edit for five minutes makes local work baffling, so don't.
        if (app.Environment.IsDevelopment())
        {
            headers.CacheControl = new CacheControlHeaderValue { NoCache = true, NoStore = true };
            return;
        }

        // Content pages change with the business; fingerprint-free assets are safe to hold briefly.
        var isHtml = ctx.File.Name.EndsWith(".html", StringComparison.OrdinalIgnoreCase);
        headers.CacheControl = new CacheControlHeaderValue
        {
            Public = true,
            MaxAge = isHtml ? TimeSpan.FromMinutes(5) : TimeSpan.FromDays(7)
        };
    }
});

// Explicit, and deliberately after the static files: routing selects an endpoint eagerly, and
// StaticFileMiddleware stands down whenever one is already selected. Auto-inserted routing would
// therefore let the catch-all fallback swallow every page request.
app.UseRouting();
app.UseRateLimiter();

app.MapPost("/api/booking", async (
    BookingRequest request,
    IBookingNotifier notifier,
    BookingLog log,
    ILogger<Program> logger,
    CancellationToken cancellationToken) =>
{
    // Bots fill hidden inputs. Thank them politely and drop the message.
    if (!string.IsNullOrWhiteSpace(request.Website))
    {
        logger.LogInformation("Discarded a honeypot submission.");
        return Results.Ok(new BookingResponse(true, "Thank you — your request is on its way."));
    }

    var validationResults = new List<ValidationResult>();
    if (!Validator.TryValidateObject(request, new ValidationContext(request), validationResults, validateAllProperties: true))
    {
        var errors = validationResults
            .SelectMany(r => r.MemberNames.DefaultIfEmpty(""), (r, member) => (member, r.ErrorMessage ?? "Invalid value."))
            .GroupBy(x => x.member, StringComparer.OrdinalIgnoreCase)
            .ToDictionary(g => g.Key, g => g.Select(x => x.Item2).ToArray(), StringComparer.OrdinalIgnoreCase);

        return Results.ValidationProblem(errors);
    }

    // Persist first: even if e-mail delivery fails, the request survives on disk.
    await log.SaveAsync(request, cancellationToken);

    var delivered = await notifier.SendAsync(request, cancellationToken);

    return delivered
        ? Results.Ok(new BookingResponse(true, "Thank you — your request is on its way."))
        : Results.Json(
            new BookingResponse(false, "We could not send that just now. Please call the studio at (575) 494-5594 and we will take care of you."),
            statusCode: StatusCodes.Status502BadGateway);
})
.RequireRateLimiting("booking");

app.MapGet("/api/health", (IOptions<SmtpOptions> smtp) => Results.Ok(new
{
    status = "ok",
    emailConfigured = smtp.Value.IsConfigured,
    utc = DateTime.UtcNow.ToString("O", CultureInfo.InvariantCulture)
}));

app.MapFallback(async context =>
{
    var notFound = Path.Combine(app.Environment.WebRootPath, "404.html");
    context.Response.StatusCode = StatusCodes.Status404NotFound;
    context.Response.ContentType = "text/html; charset=utf-8";
    await context.Response.SendFileAsync(notFound);
});

app.Run();

internal sealed record BookingResponse(bool Ok, string Message);
