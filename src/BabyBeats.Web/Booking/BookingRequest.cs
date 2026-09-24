using System.ComponentModel.DataAnnotations;

namespace BabyBeats.Web.Booking;

/// <summary>
/// The payload posted by the booking form on /contact.
/// </summary>
public sealed class BookingRequest
{
    [Required, StringLength(80, MinimumLength = 2)]
    public string Name { get; set; } = "";

    [Required, EmailAddress, StringLength(160)]
    public string Email { get; set; } = "";

    [Required, Phone, StringLength(40)]
    public string? Phone { get; set; }

    [StringLength(80)]
    public string? Package { get; set; }

    /// <summary>How far along she is, free text such as "22 weeks" or "not sure yet".</summary>
    [StringLength(60)]
    public string? Weeks { get; set; }

    [StringLength(60)]
    public string? PreferredDay { get; set; }

    /// <summary>How many heartbeat-bear add-ons she would like, as free text from a number input.</summary>
    [StringLength(4)]
    public string? Bears { get; set; }

    [StringLength(2000)]
    public string? Message { get; set; }

    /// <summary>
    /// Hidden field no human ever sees. Bots fill every input they find, so a
    /// non-empty value here means the submission is automated.
    /// </summary>
    public string? Website { get; set; }
}
