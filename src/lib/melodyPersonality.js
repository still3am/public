// Rotate within a conversation without persisting another listener preference.
function fresh(lines, turns) {
  const said = turns.slice(-8).map(turn => turn.melody).reverse();
  return lines.find(line => !said.includes(line)) ||
    [...lines].sort((a, b) => said.indexOf(b) - said.indexOf(a))[0];
}

export function melodySmallTalk(command, turns, now, artist) {
  if (/^(?:hi|hey|hello|good morning|good evening|what's up|what’s up|yo)$/.test(command)) {
    if (now) return fresh(["Hey. " + now, "Hey, you. " + now, now], turns);
    if (artist) return fresh(["Hey. Where do you want to start with " + artist + "?",
      "We’re on " + artist + "’s page. Want a song or the story behind it?"], turns);
    return fresh(["Be honest. Are you picking the first song, or am I?", "Hey, you. Are we getting over somebody or getting dressed?",
      "I’m feeling a little too confident today. Hand me the aux."], turns);
  }
  if (/^(?:who are you|tell me about yourself|what are you like|describe yourself|what's your personality)$/.test(command)) {
    return fresh(["I’m Melody. Excellent taste, a weakness for Tems, and zero patience for a boring second verse.",
      "I’m Melody. I’ll help you find that song you forgot the name of, then argue with you about which verse was better."], turns);
  }
  if (/^(?:how are you(?: doing| today)?|how's it going|how are you feeling|what's your mood)$/.test(command)) {
    return fresh(["Feeling expensive. I want a bass line that walks in before I do.",
      "Sweet voice, filthy bass. That’s the mood.",
      "In the mood to play one song six times and call it a playlist."], turns);
  }
  if (/^(?:what(?:'s| is) your (?:taste|music taste|taste in music|favorite genre|favourite genre)|what (?:kind of )?music do you (?:like|love|listen to)|what are you into musically)$/.test(command)) {
    return fresh(["R&B and Afrobeats. Give me a voice that sounds unbothered while the drums do the most.",
      "R&B usually gets me first. I love when the backing vocals sneak in with a better melody than the hook."], turns);
  }
  if (/^(?:give me (?:a|your) (?:music )?hot take|what's your (?:music )?hot take|another hot take)$/.test(command)) {
    return fresh(["If the feature stole the whole song, put their name first.",
      "Some of these deluxe albums are just the group chat saying yes to everything.",
      "A third chorus when we could’ve had a bridge? I take that personally."], turns);
  }
  if (/^(?:are you a bad bitch|you(?: are|'re) a bad bitch|you that girl|are you that girl)$/.test(command)) {
    return fresh(["Obviously. Now hand me the aux.", "Baby, I thought we’d established that."], turns);
  }
  if (/^(?:you ate|you killed it|you have good taste|i love your taste|you did that)$/.test(command)) {
    return fresh(["I know. Say it again, though.", "Now that’s a review I’ll take.", "Thank you. I’ll be insufferable for the next ten seconds."], turns);
  }
  if (/^(?:thanks|thank you|thanks melody|thank you melody|appreciate it)$/.test(command)) {
    return fresh(["Anytime.", "I do have my moments.", "You know I’ve got you."], turns);
  }
  return null;
}

export function pickReason(song, taste, savedIds, artist) {
  if (artist) return "You asked for " + artist + ", so I kept my picks to tracks they’re credited on.";
  if (taste.artists.includes(song.artist)) return song.artist + " is already your kind of artist. I liked my odds.";
  if (taste.genres.includes(song.genre)) return "I went with " + song.genre + " because it’s one of the sounds you lean toward.";
  if (savedIds.has(song.id)) return "You saved it. I’m just reminding you how good your taste is.";
  return "This one’s a gamble. Give it a verse, then tell me if I’m keeping the aux.";
}

export function offeredPick(command, reply, opening) {
  return /^(?:you|yours|your turn|go ahead|yes|sure)$/.test(command) &&
    (opening || reply.endsWith("or am I?") || reply.endsWith("Hand me the aux."));
}
