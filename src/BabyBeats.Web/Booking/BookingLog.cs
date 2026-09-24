using System.Text.Json;

namespace BabyBeats.Web.Booking;

/// <summary>
/// Appends every booking request to a local file the instant it arrives, before any
/// e-mail is attempted. If mail delivery ever fails, the request is still on disk at
/// <c>App_Data/bookings.jsonl</c> (one JSON object per line) and nothing is lost.
/// </summary>
public sealed class BookingLog(IHostEnvironment environment, ILogger<BookingLog> logger)
{
    private readonly string _path = Path.Combine(environment.ContentRootPath, "App_Data", "bookings.jsonl");
    private readonly SemaphoreSlim _gate = new(1, 1);

    public async Task SaveAsync(BookingRequest request, CancellationToken cancellationToken)
    {
        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(_path)!);

            var line = JsonSerializer.Serialize(new
            {
                receivedUtc = DateTime.UtcNow,
                request.Name,
                request.Email,
                request.Phone,
                request.Package,
                request.Weeks,
                request.PreferredDay,
                request.Bears,
                request.Message
            });

            await _gate.WaitAsync(cancellationToken);
            try
            {
                await File.AppendAllTextAsync(_path, line + Environment.NewLine, cancellationToken);
            }
            finally
            {
                _gate.Release();
            }
        }
        catch (Exception ex)
        {
            // E-mail is still the primary channel; a log failure must not break the submission.
            logger.LogError(ex, "Could not append the booking from {Email} to {Path}.", request.Email, _path);
        }
    }
}
