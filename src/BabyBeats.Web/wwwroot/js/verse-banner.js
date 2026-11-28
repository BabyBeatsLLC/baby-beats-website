/* Baby Beats — rotating Scripture verse (ESV). Advances one verse each time any page loads. */
(function () {
  "use strict";

  var VERSES = [
    {
      ref: "Psalm 139:13–14",
      text: "For you formed my inward parts; you knitted me together in my mother’s womb. " +
        "I praise you, for I am fearfully and wonderfully made."
    },
    {
      ref: "Luke 1:46–49",
      text: "My soul magnifies the Lord, and my spirit rejoices in God my Savior, for he has looked on " +
        "the humble estate of his servant. For behold, from now on all generations will call me blessed."
    },
    {
      ref: "Luke 1:41–44",
      text: "And when Elizabeth heard the greeting of Mary, the baby leaped in her womb… " +
        "‘Blessed are you among women, and blessed is the fruit of your womb!’"
    },
    {
      ref: "Luke 1:58",
      text: "And her neighbors and relatives heard that the Lord had shown great mercy to her, and they " +
        "rejoiced with her."
    },
    {
      ref: "John 16:21",
      text: "When a woman is giving birth, she has sorrow because her hour has come, but when she has " +
        "delivered the baby, she no longer remembers the anguish, for joy that a human being has been " +
        "born into the world."
    },
    {
      ref: "Genesis 21:6",
      text: "And Sarah said, ‘God has made laughter for me; everyone who hears will laugh over me.’"
    },
    {
      ref: "Genesis 30:23",
      text: "She conceived and bore a son and said, ‘God has taken away my reproach.’"
    },
    {
      ref: "1 Samuel 2:1",
      text: "My heart exults in the Lord; my horn is exalted in the Lord."
    },
    {
      ref: "1 Samuel 1:27",
      text: "For this child I prayed, and the Lord has granted me my petition that I made to him."
    },
    {
      ref: "Isaiah 9:6",
      text: "For to us a child is born, to us a son is given… Wonderful Counselor, Mighty God, " +
        "Everlasting Father, Prince of Peace."
    },
    {
      ref: "Psalm 127:3",
      text: "Behold, children are a heritage from the Lord, the fruit of the womb a reward."
    },
    {
      ref: "Psalm 128:3",
      text: "Your wife will be like a fruitful vine within your house; your children will be like olive " +
        "shoots around your table."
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
