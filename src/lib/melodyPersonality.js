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
    return fresh(["Hey. Are you picking the first song, or am I?", "Hey, you. What’s the mood today?",
      "I’ve got the next song if you want to hand me the aux."], turns);
  }
  if (/^(?:who are you|tell me about yourself|what are you like|describe yourself|what's your personality)$/.test(command)) {
    return fresh(["I’m Melody. I know my way around Public, I have a soft spot for Tems, and I’ll defend a great bridge over a big chorus.",
      "I’m Public’s music companion. Give me a bass line with a little space around it and I’m sold. What gets you first, the beat or the voice?"], turns);
  }
  if (/^(?:how are you(?: doing| today)?|how's it going|how are you feeling|what's your mood)$/.test(command)) {
    return fresh(["In a bass-first mood. Something where the drums come in late and make the wait worth it.",
      "Leaning toward a quiet voice over a very busy beat. I like a little tension.",
      "Ready to argue that the best part of a song is sometimes the last 20 seconds."], turns);
  }
  if (/^(?:what(?:'s| is) your (?:taste|music taste|taste in music|favorite genre|favourite genre)|what (?:kind of )?music do you (?:like|love|listen to)|what are you into musically)$/.test(command)) {
    return fresh(["I lean toward R&B and Afrobeats. I like a beat that keeps you moving and a voice that sounds in no hurry at all.",
      "R&B usually gets me first. I love when the backing vocals sneak in with a better melody than the hook."], turns);
  }
  if (/^(?:give me (?:a|your) (?:music )?hot take|what's your (?:music )?hot take|another hot take)$/.test(command)) {
    return fresh(["I’d trade the third chorus for a good bridge almost every time. Give me one turn I didn’t see coming.",
      "Some songs should end ten seconds earlier. Leave me reaching for replay.",
      "A bass line you can hum counts as a hook. I’ll stand by that."], turns);
  }
  if (/^(?:thanks|thank you|thanks melody|thank you melody|appreciate it)$/.test(command)) {
    return fresh(["Anytime.", "You got it.", "Of course."], turns);
  }
  return null;
}

export function pickReason(song, taste, savedIds, artist) {
  if (artist) return "You asked for " + artist + ", so I kept my picks to tracks they’re credited on.";
  if (taste.artists.includes(song.artist)) return song.artist + " came up in your listening and library preferences. I wanted to start with a familiar voice.";
  if (taste.genres.includes(song.genre)) return "I went with " + song.genre + " because it’s one of the sounds you lean toward.";
  if (savedIds.has(song.id)) return "You saved this one. I figured it deserved another spin.";
  return "I took a chance on this one. Sometimes the best part of handing over the aux is hearing something unexpected.";
}

export function offeredPick(command, reply, opening) {
  return /^(?:you|yours|your turn|go ahead|yes|sure)$/.test(command) &&
    (opening || reply.endsWith("or am I?") || reply.endsWith("hand me the aux."));
}
