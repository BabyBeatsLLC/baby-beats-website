namespace BabyBeats.Web.Booking;

public sealed class SmtpOptions
{
    public const string SectionName = "Smtp";

    /// <summary>SMTP host. For Gmail this is smtp.gmail.com.</summary>
    public string Host { get; set; } = "smtp.gmail.com";

    /// <summary>SMTP port. 587 is submission with STARTTLS.</summary>
    public int Port { get; set; } = 587;

    /// <summary>The full mailbox address that authenticates to the SMTP server.</summary>
    public string User { get; set; } = "";

    /// <summary>
    /// A Google <em>app password</em> (sixteen characters), not the account password.
    /// Supply via environment variable or user-secrets, never source control.
    /// </summary>
    public string Password { get; set; } = "";

    /// <summary>Address the mail is sent from. For Gmail this must equal <see cref="User"/>.</summary>
    public string FromEmail { get; set; } = "";

    public string FromName { get; set; } = "Baby Beats Website";

    /// <summary>Inbox that receives the booking request.</summary>
    public string ToEmail { get; set; } = "";

    public string ToName { get; set; } = "Baby Beats Studio";

    /// <summary>When true, the expectant mother also receives a confirmation copy.</summary>
    public bool SendConfirmationToVisitor { get; set; } = true;

    public bool IsConfigured =>
        !string.IsNullOrWhiteSpace(Host) &&
        !string.IsNullOrWhiteSpace(User) &&
        !string.IsNullOrWhiteSpace(Password) &&
        !string.IsNullOrWhiteSpace(FromEmail) &&
        !string.IsNullOrWhiteSpace(ToEmail);
}
