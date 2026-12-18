/* Baby Beats — rotating Scripture verse (ESV). Advances one verse each time any page loads.
   Swapped to Christmas/Nativity verses for the holiday season — see git history for the
   year-round pregnancy/birth verse set to restore after Christmas. */
(function () {
  "use strict";

  var VERSES = [
    {
      ref: "Luke 2:10–11",
      text: "And the angel said to them, ‘Fear not, for behold, I bring you good news of great joy " +
        "that will be for all the people. For unto you is born this day in the city of David a " +
        "Savior, who is Christ the Lord.’"
    },
    {
      ref: "Luke 2:6–7",
      text: "And while they were there, the time came for her to give birth. And she gave birth to " +
        "her firstborn son and wrapped him in swaddling cloths and laid him in a manger, because " +
        "there was no place for them in the inn."
    },
    {
      ref: "Luke 2:13–14",
      text: "And suddenly there was with the angel a multitude of the heavenly host praising God and " +
        "saying, ‘Glory to God in the highest, and on earth peace among those with whom he is " +
        "pleased!’"
    },
    {
      ref: "Isaiah 9:6",
      text: "For to us a child is born, to us a son is given… Wonderful Counselor, Mighty God, " +
        "Everlasting Father, Prince of Peace."
    },
    {
      ref: "Matthew 1:23",
      text: "‘Behold, the virgin shall conceive and bear a son, and they shall call his name " +
        "Immanuel’ (which means, God with us)."
    },
    {
      ref: "Luke 1:30–31",
      text: "And the angel said to her, ‘Do not be afraid, Mary, for you have found favor with God. " +
        "And behold, you will conceive in your womb and bear a son, and you shall call his name " +
        "Jesus.’"
    },
    {
      ref: "John 1:14",
      text: "And the Word became flesh and dwelt among us, and we have seen his glory, glory as of " +
        "the only Son from the Father, full of grace and truth."
    },
    {
      ref: "Micah 5:2",
      text: "But you, O Bethlehem Ephrathah, who are too little to be among the clans of Judah, from " +
        "you shall come forth for me one who is to be ruler in Israel, whose origin is from of old, " +
        "from ancient days."
    },
    {
      ref: "Matthew 2:10–11",
      text: "When they saw the star, they rejoiced exceedingly with great joy. And going into the " +
        "house, they saw the child with Mary his mother, and they fell down and worshiped him."
    },
    {
      ref: "Galatians 4:4–5",
      text: "But when the fullness of time had come, God sent forth his Son, born of woman, born " +
        "under the law, to redeem those who were under the law, so that we might receive adoption " +
        "as sons."
    },
    {
      ref: "Titus 2:11",
      text: "For the grace of God has appeared, bringing salvation for all people."
    },
    {
      ref: "1 John 4:9",
      text: "In this the love of God was made manifest among us, that God sent his only Son into the " +
        "world, so that we might live through him."
    },
    {
      ref: "Luke 2:19",
      text: "But Mary treasured up all these things, pondering them in her heart."
    }
  ];

  var banner = document.getElementById("verse-banner");
  if (!banner) return;

  var textEl = banner.querySelector(".verse-banner__text");
  var refEl = banner.querySelector(".verse-banner__ref");
  if (!textEl || !refEl) return;

  var index = 0;
  try {
    var stored = window.localStorage.getItem("bb_verse_index");
    index = (stored === null ? -1 : parseInt(stored, 10)) + 1;
    if (isNaN(index)) index = 0;
    window.localStorage.setItem("bb_verse_index", String(index % VERSES.length));
  } catch (e) {
    index = Math.floor(Math.random() * VERSES.length);
  }
  var verse = VERSES[index % VERSES.length];

  textEl.textContent = "“" + verse.text + "”";
  refEl.textContent = verse.ref + " · ESV";
})();
