// What the people of Tallow County are called and what they say. Shown as small subtitles above whoever speaks nearby.
import { V3, clamp, camera, time } from './core.js';
const pickBy = (l, r) => l[Math.floor(r * l.length) % l.length];
const M1 = ['Earl', 'Walt', 'Roy', 'Dale', 'Hank', 'Clyde', 'Vernon', 'Leroy', 'Gus', 'Wayne', 'Duane', 'Otis', 'Merle', 'Harlan', 'Boyd', 'Curtis', 'Lonnie', 'Travis', 'Cody', 'Randy', 'Darrell', 'Floyd', 'Elmer', 'Russ', 'Virgil', 'Ned', 'Luther', 'Emmett', 'Buck', 'Jesse'];
const F1 = ['Martha', 'Loretta', 'June', 'Darlene', 'Peggy', 'Wanda', 'Ruth', 'Norma', 'Dolores', 'Tammy', 'Becky', 'Crystal', 'Rhonda', 'Arlene', 'Edna', 'Faye', 'Sheila', 'Glenda', 'Bonnie', 'Marlene', 'Opal', 'Carol', 'Donna', 'Vera', 'Lorna', 'Hazel'];
const LAST = ['Miller', 'Kessler', 'Boone', 'Tanner', 'Hollis', 'Whitaker', 'Lindqvist', 'Grady', 'Pruitt', 'Vance', 'Cole', 'Sawyer', 'Hatcher', 'Sutter', 'Pickett', 'Dutton', 'Marsh', 'Crewe', 'Tolliver', 'Beckett', 'Haskell', 'Rudd', 'Stokes', 'Ames', 'Weller', 'Coates', 'Garvey', 'Loomis', 'Nance', 'Yoder'];
export const nameOf = (woman, r1, r2) => pickBy(woman ? F1 : M1, r1) + ' ' + pickBy(LAST, r2);
export const L = {
  chief: ["Get a line on that roof!", "Everybody back! Give us room!", 'Knock it down, boys, knock it down!', "Watch that wall! She's coming down!", 'Hit it at the base!', 'Wet down the next one over!', 'Anybody inside? Anybody?'],
  water: ["Water's coming!", 'Charge the line!', "I got it, I got it!", 'More pressure!'],
  done: ["That's got it. Good work, boys.", "She's out. Roll it up.", 'All right. Pack it up.'],
  weird: ['It just... went out.', "Fire don't do that.", 'Never seen anything like it.'],
  wet: ['Hey! Get out of the way!', "Son, you're on fire!", 'Hold still!'],
  morning: ["Mornin'.", "Mornin'. Coffee's on at the diner.", 'Good morning to you.', "Up with the chickens, huh?", "Mornin', stranger."],
  day: ['Howdy.', 'Afternoon.', "How're you keepin'?", "Hey there.", "Nice jacket.", "Hot one for October.", "Headin' to the square?"],
  evening: ["Evenin'.", 'Pretty sunset tonight.', "Evenin'. Get home safe.", "Getting dark earlier, ain't it?"],
  night: ["You're out late.", 'Everything alright out here?', "Watch yourself. There's been trouble at night.", "Evenin'."],
  hero: ["It's you! You're the one who's been helping folks.", 'We owe you one, friend.', "Heard what you did. Thank you.", 'My cousin says you saved her neighbor. God bless you.'],
  bad: ['Stay away from me.', "I know what you did.", "You've got some nerve showing up here.", "The sheriff's looking for you."],
  work: ["Can't stop, this won't do itself.", 'Busy day.', 'Almost done here.', "If you're lookin' for work, grab a rake."],
  clerk: ['Afternoon. Holler if you need anything.', 'Come on in, look around.', 'What can I get you?', 'We just restocked. Take your time.', 'Cash only, hon. Machine is broke.'],
  sold: ['There you go.', 'Thank you kindly.', 'That be all for you?', 'Good choice. We sell a lot of those.', 'Come back and see us.', 'Need a bag for that?'],
  waitress: ['Sit anywhere you like, hon.', "Pie's fresh. Apple today.", 'Coffee? Just made a pot.', 'Be right with you, sugar.'],
  bar: ['What are you having?', 'No trouble in here, alright?', 'First one is on the house if you fix that jukebox.'],
  bump: ['Hey, watch it!', 'Easy there!', 'Whoa now.', "Where's the fire?"],
  what: ['What was that?', 'Did you hear that?', 'What on earth...', "Was that a gunshot?"],
  fire: ['Fire! Fire!', 'Somebody call the fire department!', "Oh Lord, it's burning!", 'Get back! Get away from it!', "It's spreading!", 'Get some water!'],
  gawk: ['Lord have mercy...', "That's gonna take the whole place.", 'Would you look at that...', 'I never seen a fire like it.', "Somebody do something!"],
  power: ["He's on fire! That man's on fire!", "What in God's name is he?", 'His hands... did you see his hands?', 'That ain\'t natural.', "He's crazy!"],
  run: ['Run!', 'Get out of here!', 'Oh God, oh God!', 'Go, go, go!', 'Help!', 'Everybody get back!', 'Somebody get the sheriff!'],
  freeze: ["Please... please don't.", "Oh no. Oh no, no, no.", "I can't... I can't move.", 'This is not happening.'],
  cower: ["Don't hurt me!", 'Please, I got a family!', 'Make it stop!', 'Just take what you want!'],
  hands: ["Don't! Don't do it!", "Okay, okay! Easy!", "I didn't see nothing, I swear!"],
  bold: ['You picked the wrong town, pal!', "Alright, that's it!", "Somebody's gotta stop you!", "Come on then!"],
  hurt: ['Argh!', 'What did I do to you?!', "You're out of your mind!", 'Help! Somebody help!'],
  body: ["Oh my God... is he breathing?", 'Somebody get Doc Hollis!', "They're dead. Oh, Lord."],
  after: ['Is it over?', "I'm shaking like a leaf.", 'I need to sit down.', "I ain't going back there."],
  absorb: ['He... he pulled the fire right out of it!', 'Did you see that? It just went into him!', 'Bless you, whatever you are!', "He put it out! He put it out with his bare hands!"],
  law: ['Sheriff\'s office! Hands where I can see them!', 'Drop to your knees, now!', "Don't make me shoot, son!", 'You are under arrest!'],
  thanks: ['Thank you! Thank you so much!', "I thought I was done for.", "You saved my life, mister.", "Here, please. It's not much."],
  rob: ['Hand it over! Now!', "Empty the register, old timer!", "Don't look at me! Give me the money!", 'Wallet. Watch. Everything!'],
  flee: ['Forget this, I\'m out!', 'What the hell are you?!', "He's burning! Run for it!"],
  car: ['Watch the road, you maniac!', 'Learn to drive!', "You could've killed me!"],
};
/** small talk: lines go back and forth between the speakers */
export const CHAT = [
  ["Harvest's near done over at Whitaker's.", "'Bout time. Frost'll be here before the pumpkins are in."],
  ['No World Series this year. Can you believe that?', "Strike. Millionaires fightin' millionaires.", 'My dad would roll over in his grave.'],
  ['You hear about the lights out at the Sawyer place?', "Nobody's lived there in three years.", "That's what I'm sayin'."],
  ["Another barn went up last week, out past the river.", 'Third one since August.', "That's no accident, Hal."],
  ["Sheriff says it's kids.", 'Kids my foot.'],
  ['How much you want for that old pickup?', 'It ain\'t for sale.', 'Everything is for sale.', 'Not that truck.'],
  ["They want to put a superstore out by the highway.", "That'd be the end of Main Street.", "Folks said the same about the grocery."],
  ["My boy got one of them computers.", "What's he do with it?", 'Beats me. Makes a noise like a dying goose and ties up the phone.'],
  ['You coming to the Harvest Supper?', "Depends. Is Edna bringing the casserole?", "'Fraid so.", "Then I'll eat before."],
  ['Pastor went forty minutes on Sunday.', 'Forty-three. I had a roast in the oven.'],
  ["Water tower's leaking again.", "Paint's the only thing holding it up."],
  ['Did you lock your door last night?', 'Never have.', "Maybe start."],
  ["Doc says I gotta quit the cigarettes.", "He say that before or after he lit one?"],
  ['Corn is down to two dollars.', "Two-oh-five.", "Oh, well then. Drinks are on me."],
  ["That dog of the Tuckers' still missing?", "Biscuit? Posters all over town.", "Poor thing. Those kids are heartbroken."],
  ["Drive-in's showing that dinosaur picture again.", 'Third week running.', "I'd still go."],
  ["Smell that? Somebody's burning leaves.", 'I hope that\'s all it is.'],
  ["You see somebody up on the feed mill roof?", 'What, a man?', "I swear he jumped off. And he didn't fall."],
  ["Power went out again on Route 9.", "It's them old lines. One good wind..."],
  ['Rain by Thursday, the almanac says.', "Almanac said that last Thursday."],
  ["You still got that generator?", "Lent it to Dale.", 'So, no.', 'So, no.'],
  ["My sister moved to the city.", 'She like it?', "She says nobody waves."],
];
export const FARM = [["Combine's throwing belts again.", 'You oil it?', "Did I oil it."], ["Fence is down by the creek.", "I'll get to it after lunch.", 'You said that yesterday.'], ["Coyotes got two hens last night.", "Heard 'em. Sounded like a choir."], ["Dry as a bone out there.", "One spark, that's all it'd take."]];
/** who says what right now: {e, txt, t, life} */
export const lines = []; let hush = 0;
/** a person says something. rank 0 small talk, 1 greeting, 2 fear (goes over the others) */
export function speak(e, txt, rank = 1, life) {
  if (!txt || e.dead || e.disposed) return false; const d = camera.position.distanceTo(e.p); if (d > (rank > 1 ? 32 : 13)) return false; if (rank < 2 && hush > time.t) return false; for (let i = lines.length; i--;) if (lines[i].e === e) { if (lines[i].rank > rank && lines[i].t < 1) return false; lines.splice(i, 1); }
  if (lines.length > 3) { const i = lines.findIndex(q => q.rank <= rank); if (i < 0) return false; lines.splice(i, 1); } life ||= 1.3 + txt.length * .055; lines.push({ e, txt, t: 0, life, rank }); e.sayT = life; if (rank > 1) hush = time.t + 2.5; return true;
}
const said = new Map(); // nobody repeats what somebody else has just said
export const tell = (e, kind, rank = 1) => { const l = L[kind]; if (!l) return false; const i0 = Math.random() * l.length | 0; for (let i = 0; i < l.length; i++) { const x = l[(i0 + i) % l.length]; if (time.t - (said.get(x) ?? -99) < 14) continue; if (speak(e, x, rank)) { said.set(x, time.t); return true; } return false; } return false; };
const v = new V3();
// ---------- words at the bottom of the picture: the radio, a scene, a thought ----------
const caps = [];
/** who may be empty. A new line takes the place of the old one */
export function caption(who, txt, life = 1.6 + txt.length * .06) { caps.length = 0; caps.push({ who, txt, t: 0, life }); }
export const hushCaption = () => { caps.length = 0; }, captioned = () => caps[0] || null;
export function drawCaption(g, dt, S, font, W, H) {
  const l = caps[0]; if (!l) return; l.t += dt; if (l.t > l.life) { caps.length = 0; return; } const s = clamp(21 * S, 16, 27), top = l.who ? l.who.toUpperCase() : ''; g.save(); g.globalAlpha = clamp(l.t * 5) * clamp((l.life - l.t) * 3); g.textAlign = 'center'; g.lineJoin = 'round'; g.font = `500 ${s}px ${font}`; const max = Math.min(W * .62, 760 * S), rows = ['']; for (const w of l.txt.split(' ')) { const t = rows[rows.length - 1]; if (t && g.measureText(t + ' ' + w).width > max) rows.push(w); else rows[rows.length - 1] = t ? t + ' ' + w : w; }
  const y0 = H - 58 * S - (rows.length - 1) * s * 1.16; g.strokeStyle = 'rgba(10,6,4,.86)'; g.lineWidth = s * .26; if (top) { g.font = `700 ${s * .66}px ${font}`; g.strokeText(top, W / 2, y0 - s * 1.12); g.fillStyle = '#f0a04a'; g.fillText(top, W / 2, y0 - s * 1.12); } g.font = `500 ${s}px ${font}`; g.fillStyle = '#f4e9d2'; rows.forEach((r, i) => { g.strokeText(r, W / 2, y0 + i * s * 1.16); g.fillText(r, W / 2, y0 + i * s * 1.16); }); g.restore();
}
/** the subtitles; proj(world place) gives screen place or null */
export function drawLines(g, dt, proj, S, font, W, H) {
  for (let i = lines.length; i--;) { const l = lines[i]; l.t += dt; if (l.t > l.life || l.e.dead || l.e.disposed) lines.splice(i, 1); }
  const boxes = []; for (const l of lines) { const e = l.e, d = camera.position.distanceTo(e.p); const q = proj(v.copy(e.p).setY(e.p.y + e.h * (e.low ? .75 : 1) + .22)); if (!q || d > 36) continue; const s = clamp(20 - d * .28, 12.5, 18) * S; g.font = `600 ${s}px ${font}`; g.textAlign = 'center';
    const words = l.txt.split(' '), rows = ['']; for (const w of words) { const t = rows[rows.length - 1]; if (t && g.measureText(t + ' ' + w).width > 260 * S) rows.push(w); else rows[rows.length - 1] = t ? t + ' ' + w : w; }
    let y = q.y - (rows.length - 1) * s * 1.12, x = clamp(q.x, 140 * S, W - 140 * S); y = clamp(y, 40 * S, H - 120 * S); for (const b of boxes) if (Math.abs(b[0] - x) < 210 * S && Math.abs(b[1] - y) < s * 2.2) y = b[1] - s * 2.4; boxes.push([x, y]);
    g.globalAlpha = clamp(l.t * 6) * clamp((l.life - l.t) * 3) * clamp((36 - d) / 6); g.lineJoin = 'round'; g.lineWidth = s * .28; g.strokeStyle = 'rgba(14,8,5,.82)'; g.fillStyle = l.rank > 1 ? '#ffd9a6' : '#f3e6cc'; rows.forEach((r, i) => { g.strokeText(r, x, y + i * s * 1.12); g.fillText(r, x, y + i * s * 1.12); }); g.globalAlpha = 1; }
}
