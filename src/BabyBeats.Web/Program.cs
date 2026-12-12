using System.Globalization;
using Microsoft.AspNetCore.Rewrite;
using Microsoft.Extensions.FileProviders;
using Microsoft.Net.Http.Headers;

var builder = WebApplication.CreateBuilder(args);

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
    // The Square Appointments booking widget on /contact loads its own script and renders
    // the booking flow in an iframe, both served from Square's own domains.
    const string square = "https://square.site https://*.square.site https://*.squareup.com https://*.squarecdn.com";
    var connectSrc = app.Environment.IsDevelopment()
        ? $"connect-src 'self' ws: wss: {googleAnalytics} {square}; "
        : $"connect-src 'self' {googleAnalytics} {square}; ";

    headers["Content-Security-Policy"] =
        $"default-src 'self'; img-src 'self' data: {googleAnalytics} {square}; style-src 'self' 'unsafe-inline' {square}; " +
        connectSrc +
        $"script-src 'self' https://*.googletagmanager.com {square}; frame-src https://www.google.com https://*.googletagmanager.com {square}; form-action 'self'; base-uri 'self'";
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

app.MapGet("/api/health", () => Results.Ok(new
{
    status = "ok",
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
