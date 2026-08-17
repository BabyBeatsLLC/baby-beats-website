namespace BabyBeats.Web.Booking;

public sealed class SendGridOptions
{
    public const string SectionName = "SendGrid";

    /// <summary>SendGrid API key. Supply via environment variable or user-secrets, never source control.</summary>
    public string ApiKey { get; set; } = "";

    /// <summary>Must be a verified sender identity in your SendGrid account.</summary>
    public string FromEmail { get; set; } = "";

    public string FromName { get; set; } = "Baby Beats Website";

    /// <summary>Studio inbox that receives the booking request.</summary>
    public string ToEmail { get; set; } = "";

    public string ToName { get; set; } = "Baby Beats";

    /// <summary>When true, the expectant mother also receives a confirmation copy.</summary>
    public bool SendConfirmationToVisitor { get; set; } = true;

    public bool IsConfigured =>
        !string.IsNullOrWhiteSpace(ApiKey) &&
        !string.IsNullOrWhiteSpace(FromEmail) &&
        !string.IsNullOrWhiteSpace(ToEmail);
}
