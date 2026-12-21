"""The booth's script. Edit here, then run tools/build_voices.py (only changed lines are voiced again).

    == pack            core | bag | range | course | play | banter | pebble | gillespie
    pebble.* and gillespie.* pools are for that course only; everything in core, bag, course and banter must be true on every course (no sea, no hole counts)
    Other course welcomes live in the small course pack. any.*, hole.N and tee.parN are shared fallbacks.
    The bigger play pack holds shots, putts and scoring, so introductions can start while it downloads.
    [pool]             js/commentary.js decides when each pool fits; a line must be true whenever its pool is picked
    A text | B text    one unit: a line, or an exchange played whole. A = Rupert, B = Walt
    @A text            Matt only. For welcomes, | @B keeps the standalone course introduction for other players.
    ~A text            hushed, for greens and nerves
    x3 A text          weight (default 1)
    A shown {spoken}   the voice reads only the braces, the caption shows only the rest

Aim for one to five seconds per clip. Keep the captions understated and use the spoken version for extra emphasis.
Matt gets teased about golf and his age. Let him be the hero too. Give common situations at least ten different reactions.
Jokes about arrests, jail or handcuffs only in the range and pebble packs: Gillespie tells the Greensboro Six, and nothing like that may play there.
The word Greensboro only in gillespie.* and national.* pools; "beach" outside pebble only as "beach music" or "Myrtle Beach" (the tests check both).

Matt started on patrol in Greensboro, served as chief in Smithfield and then Reidsville, and returned to Greensboro before retiring.
Keep his birth date out of the script.
"""

# The one place to change how names are said: the voices read the right-hand spelling, the captions keep the left.
# Rene sounds like reh-NAY. Both voices already read unmodified "bogey" as BOH-gee (hard g).
SAY = {"Lojko": "Loyko", "Reidsville": "Reedsville", "Rene": "Renée"}

NAMES = {"A": "Rupert Ainslie", "B": "Walt Pickering"}

LINES = """
== core
[yd.60]
A About sixty yards.
[yd.70]
A Around seventy yards to the flag.
[yd.80]
A About eighty yards left.
[yd.90]
A Ninety yards, near enough.
[yd.100]
A A hundred yards, give or take a step.
[yd.110]
A He's got about one ten.
[yd.120]
A About one twenty to the flag.
[yd.130]
A Around one thirty from here.
B Call it one thirty.
[yd.140]
A He's got about one forty.
[yd.150]
A One fifty, give or take.
B Call it one fifty.
[yd.160]
A He's got about one sixty.
[yd.170]
A Around one seventy left.
[yd.180]
A About one eighty to the flag.
[yd.190]
A He's got about one ninety. That's a fair way.
[yd.200]
A Around two hundred yards to the flag.
[yd.210]
A About two ten from here.
[yd.220]
A Roughly two twenty. That is a long way home.

[res.great]
A Oh, he flushed that one.
B Well, hello there.
A Now that's a proper golf shot.
B You could frame that one.
A Beautifully struck.
B I'd like to say I saw that coming.
A That is as good as he has. | B That's as good as most people have.
B He's going to mention that one at dinner.
A Have a look at that golf shot.
B That's so good, I'm going to tell people I taught him.
@B That's a retired man's golf shot. | B He's had the time to work on it.
@A Oh, that is pure. | B Old-man strength, Rupert. You can't teach it. You just have to wait.
@B Rene's going to hear about that one. Twice before supper.
@B David says that one was all Matt. No help from the computer.
@B Smooth. That is shag dancer tempo, right there.
@A Struck like a man half his age. | B Careful, Rupert. That's still not young.
@B Somebody show that to his grandson. Graham, that's your granddad.
[res.great.D]
A That has been absolutely launched.
B He got all of that. There was none left over.
A What a drive. Long, and exactly where he was looking.
@B I clocked that one. He used to write tickets for less.
B He'll tell this one at supper. By dessert, it went three hundred.
B That ball has left town. It's not even in the county.
@A A very long way, for a retired gentleman. | B That's a long way for anybody. I've checked.
A That is a rocket.
B That's gone. That is a long-distance call.
B He hit that into a different area code.
[went.230]
A That went about two hundred and thirty yards.
[went.240]
A Two hundred and forty yards, near enough.
[went.250]
A Two fifty. He's hit that two hundred and fifty yards.
[went.260]
A Two hundred and sixty. Where'd that come from?
[went.270]
A About two hundred and seventy yards. I'll need a moment.
[went.280]
A Two hundred and eighty yards, or close to it. Extraordinary.
[res.close]
A That's finished right beside the flag.
A Inside ten feet. Wonderful.
B He was aiming at the flag, and he very nearly broke it.
@B Right at the flag. That's how you close a case.
B The flag flinched. I saw it.
A Oh, that's a beauty. Right at it.
A He nestled that one right up against the flag.
B That's close. He could read the flag from there.
B He's knocked it stiff. Somebody get the man a putter. A small one.
B Any closer, and it would need the flag's permission.
[res.answer]
A What a way to answer the last one.
B Golf. It always gives you one to come back for.
B There he is. I knew he was in there somewhere.
B Bad shot, good shot. That's the whole game, in order.
A That's much more like it.
B And he's back. Nobody panic.
A What a recovery. You'd never know what just happened.
@B Matt, whatever you changed, write it down.
B See, Rupert? The last one was a practice swing with consequences.
A A wonderful reply. | B Somebody show the last ball what it was supposed to do.
[res.good]
A That'll do very nicely.
B He'd sign for that every time.
B That's just sensible golf. I'm a little shaken.
@A Nicely done, Matt.
B Nothing wrong with that at all.
B Textbook. Not my textbook, but somebody's.
@B Smooth as a beach music record.
@B No drama. He's had enough drama. He was a police chief.
B Right where he was looking. That's rare, in my experience.
@A Very tidy. | B Tidy. That's the patrolman in him.
@B One-and-two, three-and-four. That's a shag dancer's tempo.
B I'd take that. I'd take that home to meet my mother.
[res.ok]
A That's all right.
B Not his best, not his worst. A very honest golf shot.
A Perfectly serviceable.
B It went forward. Most of golf is going forward.
A He'll take that and say no more.
B That'll play. It won't make the highlights.
B Not great, not bad. Like a Tuesday.
B It's findable. That's the main thing.
B He's hit better. He'll tell you so himself.
A A little off the pace. | B It's on grass, Rupert. Some days I'd pay for grass.
[res.poor]
A Uh-oh. That's trouble.
B Well. That's one way to do it.
A Not quite what he had in mind.
B We've all hit that one. I hit it on Tuesday.
B The next one's always better. That's why we're all still here.
A I think we'll just move along.
B The swing was lovely. The ball wasn't told.
B I've seen worse. I was holding the club at the time.
B That's my shot. He's stolen my shot.
@B The ball's fine, Matt. It's just disappointed.
B He'll want that one back. The ball doesn't.
B Don't write that one down, Rupert. | A I have to, Walt. | B Then write it small.
@B Nobody saw that. | A I saw it. | B Nobody who'll tell Rene.
B That swing had everything. Mostly at the same time.
@B Well, he's retired. He's got time to go and find it.
@B David. Check the code. That can't be right.
B Yikes. I felt that one from here.
@B Yikes. Graham, look away. Granddad's having a moment.
@B Oof. Ellie could have hit that better. Ellie is a dog.
B That was ugly. I say it with love. But it was ugly.
B Did he hit that, or did it just fall over?
B I've seen better contact in a parking lot.
@B Matt. Buddy. What was that?
@A Oh, Matt. | B Be honest with him, Rupert. | A It was dreadful. | B There it is.
@B That one's going in the report. Under miscellaneous.
@B He retired from the police. He might think about retiring that swing.
B Swing and a prayer. Mostly prayer.
[res.left]
A That's leaked out to the left.
B Left of where he was looking.
B It's gone left. It wasn't listening.
B Left of where he's looking, and left of the plan.
A That's pulled left.
A Left, and going further left.
B That's a hook. You could hang a hat on it.
B It's gone left. It saw something it liked over there.
B He aimed right of that. I'm fairly sure he did.
B Left side. Lot of golf course over there. Not much of it his.
@B Hard left. That one's headed home to Kernersville.
[res.right]
A That's drifted away to the right.
B It's gone right. The ball had its own plans.
B Well. It went right. It did not go well.
@B Right turn, no signal. He's written tickets for that.
A That's pushed out to the right.
A Right, and it is not coming back.
B That's a slice. You could butter it.
B Gone right. It's off to see the neighbours.
B Right side. That's the scenic route.
B That ball took the exit. He didn't.
B It's sliced. I know a slice. I hold the patent.
[res.short]
A Short. It never quite had the legs.
B One more club, and we're all clapping.
B Short. It ran out of ideas.
B That's short. Even the ball looks surprised.
A That's come up short.
A Not enough club, in the end.
B Short. It's the thought that counts.
B Came up short. It happens. Ask my career.
B It's short. The ball pulled over to ask directions.
B Short. That one's still thinking it over.
B That needed another club. And possibly a tailwind.
[res.long]
A That's gone long.
B Too much on it. He'll take that as a compliment.
B Over the back. It had somewhere to be.
B Too much club. Or too much breakfast.
A That's flown the target.
A Through the back. Too much of a good thing.
B Long. He's stronger than he looks. Don't tell him.
B Long. That's the adrenaline. Or the oatmeal.
B That's over. He's hit it into next week.
B That went long. He'll blame the wind. There may not be any.
B Long. I've never had that problem. I'm a little jealous.
[res.sand]
A That's in the bunker.
B Found the sand. He did bring a club for that.
A Into the bunker, and it stayed there.
B At least he'll get his money's worth out of the wedge.
@B Sand. He likes it better with a dance floor next to it.
B Bunker. That's golf's way of saying, sit down and think.
@B He's in the sand. Somebody put on some beach music.
@A In the bunker. | B His feet know what to do in sand, Rupert. | B It's the club that worries me.
A That's caught the bunker.
B In the sand. Bring the rake, and a little patience.
@B Sand. It's only a hazard if you don't like sand. He likes sand.
[res.stillsand]
A Still in there.
B The bunker is enjoying the company.
A He's still in the sand. | B He's not stuck, Rupert. He's nesting.
B Still in the sand. At this point, he's renting.
B He's moved in. He'll be getting his mail there.
B Still in there. Somebody throw him a rope.
A And it stays in the bunker. | B The sand's voting to keep him.
@B Matt, the rake's for when you leave.
B That's a lovely bit of landscaping. Now hit the ball.
A He's done a heck of a job moving the sand. | B Ball's next.
[res.water]
A That's wet.
B And that one belongs to the water now.
A Splash. | B He always carries plenty. He's a realist.
B He's not losing golf balls. He's stocking the pond.
B That ball has a better view than we do now.
@B That's in the water. Out of his jurisdiction.
@B David put that water there. Take it up with him at supper.
A That's found the water. | B It can't swim, Rupert. But it isn't going anywhere.
A Into the water. No coming back from there.
B It's in the water. On the bright side, it's clean now.
@B Water. That ball's retired now, too.
B He's hit the water. In fairness, it's hard to miss. It's very flat.
@B Splash. Graham would have skipped it across.
[res.trees]
A That's found the trees.
B The trees were there first, to be fair.
B Trees are ninety percent air, Rupert. | A So is a screen door, Walt.
@B It's in the woods. They'll want a search party. He's run a few.
@B Send Ellie in for that one. | A Ellie is a dog, Walt. | B Exactly. She'd find it.
@B He's in the trees. David planted every one of them.
A That's rattled around in the trees.
A Into the trees. We heard it, at least.
B Timber.
B He's found the trees. Or they found him.
@B The woods. Take a snack, Matt. It may be a while.
B The squirrels will be talking about that one.
[res.ob]
A That's out of bounds, I'm afraid.
B Over the line. It had a good look round first.
@B Out of bounds. That's outside the city limits, Chief.
@B Over the line. And he knows where the line is. He's enforced it.
A Out of bounds. | B Technically, that's somebody else's ball now.
A Out of bounds. The white stakes have it.
B That one has left the property. It didn't even wave.
B Out of bounds. Somebody's getting a free golf ball.
A And that is out of play. | B It's not lost, Rupert. We know where it is. | B It's just not ours anymore.
@B Out of bounds. Even Ellie wouldn't go in after that one.
@B That's out. The Chief has left his jurisdiction.
B It's off the course. It's filing a change of address.
[again.ob.2]
A Two in a row out of bounds. | B At least the first one's got company.
@B Out again. Matt, the white stakes are a fence, not a goal.
[again.ob.3]
B Three straight out of bounds. Somebody over there can play a round now.
A Three in a row beyond the stakes. | B That's a sleeve, Rupert. He bought those this morning.
[again.ob.4]
A Four straight out of bounds. | B Well, there's your foursome.
@B Four in a row out of bounds. David, make the course wider.
[wind.into]
@B Into the breeze. David, was that necessary.
A It's blowing straight back at him.
B Into the wind. Hit it low. Lower than that.
[wind.helping]
@B Wind's behind him. Finally, some backup.
A It's downwind. This could go a long way.
B Tailwind. Free yards. Take them, and say nothing.
[wind.cross]
B Crosswind. Aim one way, pray the other.
A A crosswind to think about.
B The wind's coming sideways. So will the ball.
[rain]
@B Rain. He's directed traffic in worse than this.
@B It never rains at Fat Harold's. I'm just saying.
@A The rain keeps coming. | B He was a patrolman, Rupert. He's stood in worse for less.
[settle]
@~B He's surveying the scene. Old habit.
@~B Good feet. You don't run a shag club with bad feet.
@~A He's taking his time. | ~B He's retired, Rupert. Time is the one thing he's got.
~A We lower our voices now. | ~B Why. | ~A I have never asked, Walt.
@~B Calm as you like. He's been in tighter spots than this.
~B Quiet, please. That's for you too, Rupert.
~A Not a sound out there.
[fireworks]
@B Fireworks. I hope somebody pulled a permit. | A He'd have signed it himself.
@B Fireworks. Somewhere, Ellie is hiding under a bed.
@B David did the fireworks. He's very proud of them.
A Fireworks for that one. Deservedly.
B Fireworks. For a golf shot. I love this place.
[idle]
@A Matt has a dog called Ellie, I believe. | B She runs that house. | A I thought Rene did. | B Rene's the chief. Ellie's internal affairs.
@B He's not stalling, Rupert. That's a patrolman checking the scene.
@A He's taking a moment. | B At his age, you take every moment they offer.
@B Take your time, Matt. Captain Tom's will keep.
@A He seems lost in thought. | B He's deciding. Captain Tom's, or Sixty Six. | A Seafood or pizza. | B Biggest call he'll make all day.
@B I think he's forgotten whose turn it is. | A It is always his turn, Walt. | B You'd think that would help.
[again.water.2]
B That's two in the water. One more, and it's a reef.
A Another one in the water. | B He's feeding them now.
[again.water.3]
B Three. Somewhere down there, a frog just opened a pro shop.
B Three in the drink. The fish are wearing his logo.
[again.left]
B Left again. That's not a miss anymore. That's a belief.
[again.right]
B Right again. He's consistent. Give him that.
[again.sand]
B Third bunker today. He's doing the full tour.
@B Sand again. I'm starting to think he likes it. | B He does love Myrtle Beach.
[streak.fairway]
@A Three fairways in a row. | B Who is this man? What's he done with Matt?
@B Three straight fairways. Rene will never believe it.
# A shot that goes nowhere near its club's distance (js/commentary.js: duff).
[res.duff]
x4 @B I think Matt's grandson Graham could have hit it further than that one. | B Yikes. {Yikes!}
@B Graham could have thrown it further than that.
B That barely left the neighbourhood.
B I've seen a putter go further than that.
A That hasn't gone very far at all.
A Did it move? I'm going to need the replay.
@B Don't get in the cart, Matt. You're there.
B That went about as far as I could kick it.
B We were all set to follow that one with the blimp. Didn't need to move the camera.
B All that swing, for that. Golf is a cruel game.
B He got his money's worth out of the swing. | B Not out of the ball.
@B Rene hits it further than that, and she isn't even here.
== bag
[num.D]
B On a good day, he carries this two thirty.
[num.5W]
B Five wood. He carries it about two hundred and five.
[num.21H]
A The twenty-one degree hybrid. One ninety-five, when he catches it.
[num.24H]
B The twenty-four degree hybrid. One eighty-five, high and handsome.
[num.5i]
A Five iron. One seventy, struck well.
[num.6i]
A Six iron. That's his one fifty club.
[num.7i]
B Seven iron, one forty. Everybody's favourite club, including his.
[num.8i]
A Eight iron. One thirty in calm air.
[num.9i]
B Nine iron. One fifteen, nice and high.
[num.PW]
A Pitching wedge. A hundred yards on a full swing.
[num.50]
A The fifty degree wedge. Ninety yards in the air.
[num.54]
B The fifty-four degree. Seventy yards, if he's kind to it.

[club.D]
A Out comes the driver.
B The big stick. Stand back, Rupert.
A Driver in hand.
[club.5W]
A It's the five wood.
@B Five wood. They used to make these out of actual wood. He remembers.
A He's taken the five wood.
[club.21H]
B He likes this hybrid.
B The hybrid. Half wood, half iron, all hope.
A The twenty-one degree hybrid.
[club.24H]
B The higher hybrid. This one lands softly.
A It's the twenty-four degree hybrid.
[club.5i]
B Nobody takes a five iron out for fun.
B Five iron. This is where it gets serious.
A Five iron for this one.
[club.6i]
B Six iron for this.
A He's gone with the six iron.
[club.7i]
A It's the seven iron.
B Seven iron. The golfer's comfort blanket.
A Seven iron in his hands.
[club.8i]
B Smooth eight iron, I'd say.
A It's an eight iron.
[club.9i]
A Nine iron in his hands.
B Nine iron. Up, down, and hopefully near something.
A He's taken the nine.
[club.PW]
A Just the pitching wedge.
B Pitching wedge. Nice and easy. Like a slow song.
A Pitching wedge.
[club.50]
A It's the fifty degree wedge.
B He's gone with the fifty degree.
A The gap wedge. Fifty degrees.
[club.54]
B Lots of loft. It'll go up as much as it goes forward.
A The sand wedge. Fifty-four degrees.

[wind.into]
A The wind's against him. It will play longer than it looks.
B Into the wind. Take more club and swing easier. Nobody ever does.
[wind.helping]
A Wind behind him. That will help.
B Helping wind. He'll take full credit for it, mind you.
[wind.cross]
A The wind's coming across him here.
B Crosswind. Pick something you don't want to hit, and aim at that.
[rain]
A Rain's coming down. It's all about the grip now.
B Wet out there. The ball won't go quite as far, and neither will the towel.
@A It's raining. Matt seems not to have noticed.
[settle]
~B Nice and quiet over it.
~A Taking his time. Quite right.
~B One last thought. Hopefully a good one.
~A He looks comfortable.

[fireworks]
A And there go the fireworks. Quite right too.
B Fireworks. I usually just get a nod.
[idle]
B He's thinking. That's allowed.
A No hurry. It's a lovely spot to stand still.
A You do play yourself, Walt? | B I own clubs, Rupert.
@A Matt's having a think.

== range
[welcome.range]
A Welcome to Matt Lojko's Driving Range. | B His name's on it and everything.
A Hello again. A bucket of balls, and nowhere else to be. | B That's the dream, Rupert.
B Matt Lojko's here. Somebody warn the flags.
A Welcome back to Matt Lojko's Driving Range. | B Retired police chief. Former shag club president. | B Current owner of a bucket of balls.
B The Chief's on the range. Everybody look busy.
[mode.practice]
A No score being kept. Just practice.
[mode.target]
A Ten balls. Hit the lit green. | B Closer is worth more. That's golf explained, really.
[mode.ctp]
A Closest to the pin. Five balls, one flag. | B And an envelope. I've asked. It's sealed.
[mode.drive]
A Long drive. Six balls, and only the grid counts. | B It'll look a lot narrower in a minute.
B Long drive. Let the big dog eat, but keep him in the yard.
[setup.target]
B Pick a spot, and believe in it.
A The lit green is the one he wants.
[setup.ctp]
B Right at the flag. No need to be clever.
A One flag. He knows where it is.
[setup.drive]
B This is where sensible people lose their heads.
B Swing smooth, Matt. Smooth and then some.
B Let it go, Chief. There's no speed limit out here.
[res.practice.good]
B Same again, please.
B That's a keeper. Put it with the others.
B Nice. Now do that about seventy more times.
[res.practice.great]
B You can go home after one like that. He won't.
B Put that one in a frame. Hang it up at Sixty Six.
[res.practice.ok]
A And the good thing is, there's another ball.
B That's what a range is for.
B It's a range, Matt. There's no paperwork on that one.
[res.practice.poor]
A Nobody's writing that one down.
B The range forgets. That's the nice thing about it.
B That ball had the right to remain on the range. It waived it.
B He was a chief of police. Somebody arrest that swing.
[res.target.good]
A Some points there.
A That'll score.
B On the green. Points on the board.
[res.target.great]
A Big points there.
A Right in the middle of the green.
B Dead on target. He's been here before.
[res.target.ok]
B A little closer next time, and we're talking.
A A few points, perhaps.
[res.target.poor]
A Nothing much for that, I'm afraid.
B Wrong zip code. Good handwriting, though.
B Missed the green. It's all right. Nobody's filing a report.
[res.ctp.good]
A That's a decent number.
B That's on the board. Come and beat it.
[res.ctp.great]
A That'll take some beating.
B The envelope's getting nervous.
B I held the envelope up to the light, Rupert. It's a coupon.
[res.ctp.ok]
A He can improve on that.
B Closer than me. Not close enough for the envelope.
[res.ctp.poor]
B That one won't trouble the envelope.
A Not his closest.
[res.drive.good]
A That's a good solid drive.
B That's out there. On the grid, too.
[res.drive.great]
A That is out there.
B They're going to need a longer tape.
B Radar says that's well over the limit. Let him off with a warning.
[res.drive.ok]
A There's more in him than that.
B It counts. He's got a bigger one in the bag.
[res.drive.poor]
A That one won't be the winner.
B The harder you swing, the more things you get to see.
B He swung hard enough to win. The ball didn't get the memo.
B Graham wants a turn. I'd give him one.
[idle.range]
A There's a chap in a cart out there, I believe. | B Braver man than me.
A A pond on a driving range. | B Keeps you honest.
A A hush has fallen over the practice ground. | B It's just us, Rupert. It was already quiet.
A In all my years in this chair. | B We got the chairs this morning.
[end.range]
A And that's the last ball. | B Same time tomorrow, I expect.
B That's the lot. Good session.
B That's the bucket. Go home and tell Rene you were magnificent. | A He was perfectly good. | B Magnificent, Rupert. It costs nothing.
[end.range.best]
A That's a new best. Well played, Matt.

== course
[tee1]
~A The first tee. Every heart goes a little quicker here.
~A So. The first shot of the day. | ~B Nobody remembers it. Except the one who hit it.
@~A The first tee. | ~B Butterflies. Even retired police chiefs get them.
== play
[setup.par3]
~A One good swing, and he's putting for birdie.
~B Middle of the green. Nobody ever regretted the middle.
~B One swing. No fairway to miss. They've thought of everything.
~A Just the one shot to find the green.
~B Tee it up, pick a club, and commit. That's the whole speech.
[setup.birdie]
~A Find the green from here, and he'll be putting for birdie.
~B Get this close and it's a birdie chance. No pressure.
~B A birdie chance. He's earned it. Now he has to live with it.
~A A good one here, and it's a birdie putt.
@~B Green light. Go and get it, Chief.
[setup.updown]
~A Up and down from here for his par.
~B One good chip, one good putt. Nobody needs to know the rest.
~B Chip it close, tap it in. I say that like I've done it.
~A He needs to get this up and down.
~B Up and down. Sounds easy. It's two miracles in a row.
[setup.scramble]
~B Let's get this one home in one piece.
@~B He worked his way up to chief. | ~B He can work his way out of this.
@~B Damage control. He was a chief. That was half the job.
[setup.pitch]
~B Soft hands here.
@~B Little one. Soft as a slow dance.
~A A delicate little pitch.
~B Easy does it. Like setting down a wedding cake.
[setup.layup]
A He can't quite reach from here. This is about position.
B Can't get there from here. Nobody's asking him to.
@B He's laying up. That's wisdom. It comes with the birthdays.
B Lay it up. Live to fight another shot.
[club.less]
B That's past his usual number. He'll need to find a few extra.
@B That's a lot to ask of that club. And of that back.
[club.more]
B That's plenty of club. He must know something.
@B More club than he needs. At his age, that's just called planning.
[lie.rough]
B Out of the rough. It'll want to grab the club. Firm hands.
@B In the rough. He's handled rougher. He worked Saturday nights.
B It's sitting down in the rough. It's sulking.
[lie.heavy]
B That's deep in there. First job is getting out.
@B That's jungle. He may need to call for backup.
@B Deep stuff. Take your medicine, Matt.
[lie.sand]
A Feet dug in. Sand shot.
B Hit the sand, not the ball. Easy to say from up here.
@~B Feet in the sand. For Matt, that's usually a holiday.
B Bunker shot. Open the face, and close your eyes.
[lie.fairway]
B From the fairway. No excuses, which is its own kind of pressure.
@B Fairway lie. He's got no alibi from here.
A Sitting up nicely in the fairway.
@B Perfect lie. Now it's all on him. Sorry, Matt.

[res.kick]
A That's stone dead. He could kick it in.
B I've had longer tap-ins than that.
B That's a gimme. I'd give it to him. | B I'd give him the next one too.
A That's a tap-in. What a shot.
B That's inside the leather. I'd pick it up before something happens.
B He nearly holed it. The ball looked in, and changed its mind.
A He could reach out and mark that one with the putter.
B He'll spend longer lining up his feet than the putt.
A It's right there. The tiniest of putts left.
@B Get a picture, David. Ball and cup in the same close-up.
[res.close.c]
B A very short walk, to a very short putt.
A He's given himself a wonderful chance there.
B Stiff. That's the technical term, Rupert. | A I'm aware, Walt.
B Kick-in distance. Well. My kick-in distance.
A That's a real chance, right there.
B He's got a putt at it. A short one. The best kind.
[res.fairway]
A Fairway found.
B In the short grass. That's where they keep the easy ones.
A That's all the hole was asking for.
A Right down the middle. | B So that's what's down there.
@B Fairway. He stayed in his lane. He's told enough people to.
B Centre cut. I've only ever seen that from the side.
B Short grass. He'll be insufferable. Good for him.
A Fairway. Just where he'd want it.
@B Fairway. He can stand the search party down.
B That's in play. I love it when it's in play.
[res.green]
A On the green.
B That's on. Now the sneaky part.
A He's on the green. Putter, please.
@B On the dance floor. And this man can dance.
@A He's on the green. | B On the dance floor, Rupert. His natural habitat.
B On the green. Now, where's that putter hiding?
A That's safely aboard.
A On the green, and he'll have a putt at it.
B He's on. Putter time. The good walk.
B That's on the green. The grass gets nicer from here.
[res.green.far]
B It's on the green. There's a walk left, but it's on.
A On the putting surface, with plenty still to do.
@B On the dance floor. Can't hear the band from there, though.
B It's on. Technically. He'll want a map for the putt.
A On the green, but a long way from home.
B It's on the green. So is the hole. | B That's all they've got in common.
B He's on. Two putts from there is a job of work.
@B He's on the dance floor, way back by the coat check.
A It's found the green. Still quite a journey to the cup.
B From there? I'd pack a lunch for the putt.
[res.rough]
A It's run into the rough.
B Rough. But he'll get a swing at it.
@B Rough. But findable. Nobody call the search team.
@B In the long grass. Ellie would love it in there.
B It's in the rough. The ball's fine. It's just hiding.
A That's trickled into the rough.
A Just off the fairway, in the longer grass.
B Rough. It could be worse. It could be my rough.
B In the cabbage. That's a technical term, Rupert.
B Off the fairway. Not by much. By enough.
[res.splash]
A Out of the bunker and onto the green. Lovely hands.
@B He's out. That is a man who knows his sand.
A Superb touch out of the sand.
@B Look at that. Left the sand and went straight to the dance floor.
A That's how you play a bunker shot.
B Rake in one hand, putter in the other. I love it.
A A wonderful escape. He's got a putt from there.
B Out of the sand, and all he took with him was the ball.
A Oh, beautifully played from the bunker.
B That was so good I'd watch him rake it.

[ft.4]
~A Four feet or so.
[ft.6]
~A About six feet.
[ft.8]
~A Eight feet, near enough.
[ft.10]
~A About ten feet.
[ft.12]
~A Around twelve feet.
[ft.15]
~A Fifteen feet, roughly.
[ft.20]
~A About twenty feet.
[ft.30]
~A Thirty feet. Two putts would be fine.
[ft.40]
~A Forty feet. Just get it close.
[ft.60]
~B Sixty feet. Pack a lunch.
[for.eagle]
~A This is for eagle.
~B An eagle putt. I'm going to stop breathing now.
@~B Eagle putt. If this goes in, Rene hears about it for a month.
[for.birdie]
~A This one is for birdie.
~B Birdie putt. Nobody move.
~B He makes this, he'll be unbearable. I hope he makes it.
~B A birdie chance. I've gone all quiet.
~A This is for birdie. We whisper now. | ~B He can't hear us, Rupert. | ~A It's the tradition, Walt.
@~B For birdie. There's a Captain Tom's supper riding on this.
@~A A birdie chance, for Matt Lojko.
~B For birdie. Don't tell him. He'll get ideas.
~B Birdie putt. I've seen him make these. In the stories.
[for.par]
~A He can still make par here.
~B Par putt. These are the ones that keep you up at night.
~B Make this, and it's a par like any other.
@~B He ran two police departments. A par putt doesn't scare him. | ~B It scares me.
@~B Par putt. Knees, don't fail him now.
@~B For par. This is the paperwork part of the hole.
~A A putt to save his par.
~B For par. Deep breath. His, not mine. I've stopped.
@~B Par putt. This is where the nerves come in. | ~B He hasn't got any. Police chief.
@~B Knock it in, Matt. Rupert's already written it down.
[for.bogey]
~B Bogey putt. Still worth having.
~B For bogey. Take it, and get out of town.
~B Bogey putt. No shame in it. Some shame. Not much.
~A This to save his bogey.
~B Bogey putt. Stop the bleeding.
~B For bogey. It still counts. That's the bad news, too.
[breaks.left]
~A It should move to the left.
~B Give it room on the right. It's coming back.
~B It'll fall left. Everything does, eventually.
[breaks.right]
~A This wants to drift right.
~B Start it left, and let the slope do the work.
~B It'll slide right. Trust it, or don't. It's sliding anyway.
[uphill]
~B Up the hill. Don't leave it short. Everyone leaves it short.
~B Uphill. Hit it. Then hit it a bit more.
[downhill]
~B Downhill. Just start it, and hope it has brakes.
~B Downhill. Breathe on it. That's plenty.
[putt.quick]
~B Tap it in, and don't get fancy.
~B Don't think. Thinking is how I miss these.
[in.long]
A Oh my word. He's holed it. | B From there. From all the way over there.
B That went in. Somebody check on Rupert. | A I'm fine. I'm fine.
A That's gone in from another county.
B From downtown. Somebody call that in.
@A He's holed it. | B Dance, Matt. You know how. We've all heard.
A It's in. It's actually in. | B From out there. I need to sit down. I am sitting down.
B He's holed it from another zip code.
@A What a putt. What a putt, from Matt Lojko.
@B Somebody tell Graham. His granddad just did that.
A That is an extraordinary putt. | B I had him down for three from there.
[in.mid]
A In it goes.
B Never in doubt. Well. Slightly in doubt.
A That's dropped. Beautifully rolled.
B Now that is a putt.
B Dead centre. I never doubted him. Rupert doubted him. | A I did not.
B In. That's a man who can read a room, and a green.
A Right in the middle.
A He's rolled that one in.
B In. He read it like the Sunday paper.
B Bang. Centre of the cup. That's how it's done.
[in.chip]
A It's gone in. From off the green.
@B Put the putter back, Matt. You're done.
A He's holed it from out there. What a shot.
B It went in. The putter's getting a paid holiday.
A Straight into the cup. How about that?
B No putt required. That's my favourite length of putt.
A Oh, it's disappeared. He's holed it.
@B David, save that one. He's going to need proof.
A A hole-out from off the green. Brilliant.
B Somebody tell the putter it can stay in the cart.
[lip]
A Oh, it's lipped out.
B Oh, that's cruel. It went in and came back out.
B The hole had a look at it, and said no.
@B That's a bug. David. Write that down. | A It is not a bug, Walt. It's golf.
@B Robbed. And him a policeman.
A Around the edge, and out.
A It's caught the lip, and stayed above ground.
B It did a lap. A whole lap. And left.
B In and out. Like me at a salad bar.
B That hole spat it out. Rude.
[miss.short]
A Just short.
B Never in if it's short. Somebody stitched that on a pillow.
B Ninety percent of short putts don't go in. I looked it up.
B Short. It got tired. It happens to all of us.
A It's pulled up short.
A On line, and not enough pace.
B Short. Right line, wrong day.
B It died in front of the hole. Very dramatic.
B That putt ran out of gas. He should have filled it up.
@B Short. The hole's still there, Matt. It's not going anywhere.
@B Short. Hit it, Matt. Graham's watching. Probably.
[miss.long]
A That's run on past.
B Well, he's not short.
B Past the hole. It didn't even slow down to look.
@B That one had the sirens on.
A Too firm. It's gone past.
A That had plenty on it. Rather too much.
B It went by like it had somewhere to be.
B Long. At least he gave it a chance. And then some.
B He's got one coming back. It's always the one coming back.
@B That one blew through the stop sign.
[miss.left]
A Slides by on the left.
B Left side. It had a good look.
B Missed left. The hole didn't move. I was watching it.
A It's stayed out on the left.
A Never came back. Left edge.
B Left. It thought about it. It decided against.
B Pulled it. I know that feeling. I know it well.
B Just left. So close, I'm personally upset.
B That's a miss on the left. The hole owes him nothing.
B It leaked left. Like my roof.
[miss.right]
A Just off to the right.
B Missed it right. I had it in from here.
B Right of it. Good speed. Wrong address.
A It's slipped by on the right.
A Held its line, on the wrong side.
B Right. It never looked like turning.
B Pushed it. The putter did that. Not him.
B Just right. As in, to the right. Not as in good.
B It waved at the hole on the way past.
B Right edge. I've stopped looking. Tell me when it's over.
[miss.again]
B He's seen a lot of this green now.
A Another one. | B He's not three-putting, Rupert. He's being thorough.
B He's got the hole surrounded. Now he just has to move in.
A Still not in. | B He's wearing a path, Rupert.
B He's getting his money's worth out of this green.
@B One more, Matt. You've got the read by now.
@B Still putting. I've seen Ellie get to a hole faster.
@B That hole's got a restraining order on this ball.
A Another look at it. | B He could draw this green from memory now.
@B Somebody put a little pizza in the cup. See if that helps.

[out.ace]
@A It's in the hole. Matt Lojko has made a hole in one. | B I've got nothing, Rupert. Absolutely nothing.
@A A hole in one. A hole in one, for Matt Lojko. | B Call Rene. Call David. Call everybody.
@A It's an ace. He has done it. | B Matt, leave it in there. I'm getting witnesses.
@B A hole in one. Graham, your granddad just broke the game.
@A One swing. Straight in. An ace for Matt.
B A hole in one. Forget the scorecard. That's going on the mailbox.
A Oh, my word. A hole in one. | B Rupert, you're standing on my foot.
A From the tee to the bottom of the cup. A hole in one.
B An ace. Cancel the rest of the news.
@A Matt Lojko, take a bow. A hole in one. | B Somebody put on some beach music.
[out.albatross]
A An albatross. I've waited years to say that.
B Three under on one hole. Rupert, check the batteries in that thing.
@A It's an albatross for Matt. Absolutely extraordinary.
B An albatross. Even the scoreboard needs a second.
A Three under par on a single hole. Sensational golf.
@B Matt just made an albatross. I need to call somebody.
A An albatross. You may never see another one.
B Three under. On this hole. I didn't say for the week.
A That's an albatross. | B Good thing you said it. I can't spell it.
@B An albatross. Graham, ask him about this one in ten years.
[out.eagle]
@A An eagle, for Matt Lojko. | B Write it down. Write the date down too.
@B Eagle. Somebody call Fat Harold's. Tell them he's coming.
A It's an eagle. A real one. | B Two under on one hole. I didn't know that was allowed.
B Eagle. Retire the hole. Retire the ball.
A It's an eagle. Two shots back in one go.
@B An eagle. Get that man a second helping at Captain Tom's.
A Two under for the hole. Magnificent.
B Eagle. The birdie was apparently too easy.
@A An eagle for the man from Kernersville.
@B Eagle. Rene, he really did it. We both saw it.
[out.birdie]
A That's a birdie. | B He's pretending to be calm about it.
@A Birdie, for Matt Lojko.
B Birdie. I believe that's called playing golf.
B There's the birdie. Order him something nice.
@B Birdie. Case closed.
@B Birdie. That's a Captain Tom's supper, right there.
@A Birdie. | B Act like you've done it before, Matt. | A He has, Walt. | B Then act like it.
@A That's a birdie. How about Matt Lojko.
B Birdie. Put it on the fridge.
@B Birdie. Somebody tell Ellie. She won't care. Tell her anyway.
@B Birdie. That one's for Graham.
[out.par]
A Par. Thank you very much.
B Par. That's a good score on any hole.
A And he makes his par.
B Nothing to explain on the card. Lovely.
B Par. The most restful word in golf.
@B Par. Nothing to report, Chief.
@B Par. By the book.
@B Par. At his age, that's showing off.
A A solid par.
B Par. He makes it look like work. It is work.
[out.bogey]
A Bogey. No great harm done.
B One dropped. He'll get it back.
B Bogey golf is good golf. I've built a life on it.
@B Bogey. That's par for people with jobs. | A He's retired, Walt. | B Then he's got no excuse.
@B Bogey. He'll let himself off with a warning.
B One over. The hole put up a fight.
A That's a bogey.
A One over on that hole.
B Bogey. Nobody died. I checked.
B Bogey. That's one for the hole. He's still ahead on charm.
[out.double]
A A double bogey there.
A Two over, and we say no more about it.
B Double. I'd have taken that, and a sandwich.
@B A double. He'd have written somebody up for that.
@A A double bogey. | B We'll call it an ongoing investigation.
A That's a double.
B Double. We move on. We do not look back.
B Two over. The hole won that one fair and square.
@B A double. Put it down to experience. He's got plenty.
B Double bogey. That's a good hole for me. I'm just saying.
@B Double. Graham's going to hear about this. From me.
[out.worse]
B Put a number on the card, and keep walking.
A The hole's finished. That's the important part.
A I do have to read out the score. | B You don't, Rupert. | A It's on the card, Walt. | B Cards get lost.
B That hole owes him an apology. He owes it one back.
B We don't talk about that hole. We never talk about that hole.
A Well. It's over.
A We shall draw a veil over that one.
@B That's a big number. Rene doesn't need to know the number.
B He's had better holes. He's had better root canals.
B That hole should come with a warning label.

[par.-3]
A That makes him three under par.
[par.-2]
A He's two under par.
[par.-1]
A He's one under par.
[par.0]
A That's level par.
[par.1]
A He's one over par.
[par.2]
A That's two over par.
[par.3]
A Three over par.
[par.4]
A He's four over par.
[par.5]
A That's five over par.
[par.6]
A Six over par.
[par.7]
A He's seven over par.
[par.8]
A That's eight over.
[par.9]
A Nine over par.
[par.10]
A He's into double figures over par.
[card.good]
B Don't tell him. He'll start thinking about it.
@B He's playing by the book. He's read the book. He's enforced the book.
[card.bad]

[bye]
@B Same again tomorrow, Matt.
@B Go on home, Matt. Tell Rene and Ellie we said hello.
A Thank you for your company. | B He can't hear you, Rupert. He's already thinking about supper.

== course
# Courses without lines of their own use these (js/commentary.js: 'any.' and 'hole.' and 'tee.').
[any.welcome]
A Hello, everyone. Rupert Ainslie here, alongside Walt Pickering. | @B And Matt Lojko on the tee. That's the whole show.
@A Welcome. A golf course, a bag of clubs, and Matt Lojko. | B Retired chief of police. Be nice to him, golf course.
[bryan.welcome]
A Welcome to Bryan Park, and the Players Course. | @B Matt Lojko's playing it. So the name checks out.
[champions.welcome]
A Bryan Park, and the Champions Course. | @B No pressure in the name at all, Matt.
[meadowlands.welcome]
A Welcome to Meadowlands Golf Club. | @B Meadows, lands, and Matt Lojko. Everything you need.
[hole.1]
A The first hole.
[hole.2]
A On to the second.
[hole.3]
A The third.
[hole.4]
A The fourth.
[hole.5]
A Here's the fifth.
[hole.6]
A On to the sixth.
[hole.7]
A The seventh hole.
[hole.8]
A The eighth.
[hole.9]
A The ninth hole.
[hole.10]
A The tenth.
[hole.11]
A The eleventh.
[hole.12]
A This is the twelfth.
[hole.13]
A The thirteenth. Lucky for some.
[hole.14]
A On to the fourteenth.
[hole.15]
A The fifteenth hole.
[hole.16]
A The sixteenth.
[hole.17]
A The seventeenth.
[hole.18]
A The eighteenth hole.
[tee.par3]
B Par three. All the trouble of golf, with none of the walking.
B A par three. One good swing. He's got at least one.
B Short hole. There's no hiding on a short hole.
B Par three. Hit the green, and it's a birdie putt. | B Miss it, and it's a story.
B One shot hole. No pressure. All the pressure.
B A short one. Club selection is everything. So is hitting it.
[tee.par4]
A A par four. | B Driver, iron, two putts. It's so simple from up here.
B Par four. Hit it, find it, hit it again. Golf.
B A par four. Two good shots, or one great story.
B Par four. The meat and potatoes of golf.
@B Par four. Keep it on the mown part, Chief.
B A par four. Fairway, green, two putts. He knows the drill.
B Par four. Nothing fancy. Fancy is how you make six.
B Par four. I've made four on one of these. Once.
[tee.par5]
B Par five. Three shots to get there. More are available.
B A par five. Plenty of room to get into trouble, and back out.
@B Par five. Pace yourself, Matt. It's a long way to the flag.
B Par five. He can reach it in two. In theory. In a truck.
B A par five. Three sensible shots. I dare him.
B Par five. A long walk. Good for the heart, bad for the scorecard.
[any.turn]
A That's the front nine done. | B Halfway. Somebody get the man a hot dog.
[any.end.under]
A And that's the round. Under par. Quite wonderful. | B Under par. He's going to be impossible at supper.
[any.end.level]
A Level par for the round. That is outstanding golf. | B Level par. I'd need a calculator and a lawyer.
[any.end.good]
@A That's the round, and a good one. | B Captain Tom's or Sixty Six, Matt. You've earned either.
[any.end.over]
A And that's the round. Quite a journey. | B Nobody got hurt, and supper's on the way. That's a good day.
[idle.course]
B No rush. The course isn't going anywhere.
@A He's taking in the view. | B He's taking in oxygen, Rupert.
B Somebody check on him. No, he's fine. He's thinking.
[national.welcome]
A Welcome to Greensboro National Golf Club. | @B Matt started on patrol in Greensboro. Today he's looking for birdies.
[oaks.welcome]
@A We're at Forest Oaks Country Club. Matt Lojko is on the tee. | B Let's see if we can keep the forest out of this.
[crooked.welcome]
A Welcome to Crooked Tree Golf Course. | B Finally, a course named after my ball flight.
[pine.welcome]
@A Pine Knolls Golf Club. We're in Matt's hometown of Kernersville. | B Home field advantage. He knows where to eat afterwards.
A Welcome to Pine Knolls, right here in Kernersville. | @B Matt's got the local knowledge. Captain Tom's or Sixty Six.
== pebble
[pebble.h1]
A The first. A par four that bends to the right. | B A gentle opener. Allegedly.
B Short of the corner is fine. You can see the green from there.
[pebble.h2]
A The second is a par five. | B Three good shots. Or two good ones and a confession.
B There's a gully before the green on this one. It collects golf balls.
[pebble.h3]
A The third. A par four, turning left towards the sea. | B First proper look at the water.
B Favour the left side off the tee, and the hole gets shorter.
[pebble.h4]
A The fourth. A short par four, right along the cliff. | B Short isn't the same as easy.
B Everything on the right here is beach, and then Pacific.
[pebble.h5]
A The fifth. A par three, above the cove. | B It's lovely down on the right. Don't hit it there.
B The fifth. Aim at the left half of the green, and admire the rest.
[pebble.h6]
A The sixth. A par five, up and over that big hill. | B It's bigger when you're standing under it.
B That second shot goes straight up the hill. Bring a ladder.
[pebble.h7]
A The seventh. The little one. | B Smallest hole on the course. Biggest postcard.
A Barely a hundred yards, all of it downhill. | B And the Pacific if you miss.
[pebble.h8]
A The eighth. The tee shot is only the introduction. | B The second goes over the cliff. That's the hole.
B There's a chasm coming up on this one. He'll know it when he sees it.
[pebble.h9]
A The ninth. A long par four, along the bluffs. | B Everything slopes to the sea. Including the ball.
B Aim left here. Then aim a bit more left.
[pebble.chasm]
@~A And here it is. Across the chasm. | ~B Don't look down, Matt.
~B Nothing between him and the green but air and seagulls.
[end.best]
A And that's his best score yet.
[idle.course]
B I could get used to this office.
[pebble.idle]
@A A seagull is taking an interest in Matt's bag.
A You can hear the surf from here.
B If he looks at that ocean much longer, they'll charge him rent.
@A Pebble Beach. Glorious. | B It's no North Myrtle. | A Walt, it is Pebble Beach. | B Has it got a Fat Harold's, Rupert?
[pebble.welcome]
A Welcome to Pebble Beach. Nine holes, and a great deal of ocean. | @B Matt's got a tee time. I checked twice.
A Rupert Ainslie here, with Walt Pickering, at Pebble Beach. | B Best seat in the house, Rupert.
@A Pebble Beach. | A And on the tee, a retired chief of police from North Carolina. | B He's a long way off his beat.
[pebble.birdie.h7]
A A birdie at the seventh. He'll want the photograph.
[pebble.par.h8]
B Par on the eighth. That's a birdie wearing a cheap coat.
[pebble.sea]
A That's in the Pacific. | B Lovely spot for it.
B Some seal just got a very nice souvenir.
B That's a big ocean, and he hit it.
@B In the Pacific. That is well out of his jurisdiction.
@B He'd put out a bulletin, but it's the Pacific.
[pebble.across]
A Over the chasm, and safe. What a shot.
B He got across. You can breathe again, Rupert.
[pebble.beach]
B He's playing it off the beach. People pay extra for that.
@B On the beach. Wrong coast, Matt. There's no band on this one.
[pebble.end.under]
A That's the front nine, and he's under par at Pebble Beach. | B I'd frame the card. I'd frame the pencil.
[pebble.end.level]
A Level par for the nine. That is quite outstanding.
[pebble.end.good]
A That's the front nine done, and done very well. | B He can buy his own lunch with his head up.
[pebble.end.over]
A And that's the front nine. What a place to spend the day. | B Nobody ever wished they'd stayed home.
[pebble.bye]
A From Walt Pickering and Rupert Ainslie, goodbye from Pebble Beach.
== gillespie
[gillespie.welcome]
A Welcome to Gillespie Golf Course, in Greensboro, North Carolina. | B City owned, and open to everybody. My kind of place.
A Rupert Ainslie and Walt Pickering, at Gillespie Golf Course in Greensboro. | B Nine greens and a whole lot of history.
# History, checked 2026-12-20 against the NC African American Heritage Commission page "Greensboro Six" and Simkins v. City of Greensboro. Keep it plain; no joke next to it.
[gillespie.six]
A In December 1955, six Black golfers were refused a round here. {In December nineteen fifty-five, six Black golfers were refused a round here.} | A They left their green fees on the counter, and played. That evening they were arrested. | B The Greensboro Six. They helped open the way for everyone who plays here now.
[gillespie.h1]
A The first hole at Gillespie.
[gillespie.h3]
A The third hole.
[gillespie.h4]
A This is the fourth.
[gillespie.h5]
A Here's the fifth hole.
[gillespie.h6]
A The sixth hole.
[gillespie.h7]
A On to the seventh.
[gillespie.h8]
A This is the eighth hole.
[gillespie.h9]
A The ninth. Last of the front nine.
[gillespie.h10]
A The tenth. The first green again, from a different tee.
[gillespie.h11]
A The eleventh. Back to the second green, from another tee.
[gillespie.h12]
A The twelfth. Same green as the third, but a different tee.
[gillespie.h13]
A The thirteenth. The fourth green, second time round.
[gillespie.h14]
A The fourteenth. The fifth green, from a new tee.
[gillespie.h15]
A The fifteenth. The sixth green again.
[gillespie.h16]
A The sixteenth. Back to the seventh green.
[gillespie.h17]
A The seventeenth. Second time at the eighth green.
[gillespie.h18]
A The eighteenth. One last visit to the ninth green.
[gillespie.par3]
B A par three. One swing sorts it out.
B Par three. Pick a club, and stick with it.
[gillespie.par4]
B A par four. Fairway first, opinions later.
B Par four. Nothing clever required.
[gillespie.par5]
B A par five. Plenty of time to make friends with it.
[gillespie.again]
B Second look at this green. He can't say he wasn't shown.
[gillespie.turn]
A That's the front nine. Now the same greens again, from different tees. | B No claiming he's never seen them.
[gillespie.end.under]
A That's all eighteen, and he's finished under par. Wonderful.
[gillespie.end.level]
A Level par for eighteen holes. That is quite outstanding.
[gillespie.end.nine]
A That's the front nine at Gillespie, all signed for. | B We'll save the back nine for another day.
[gillespie.end.good]
A That's all eighteen at Gillespie, and very well played. | B He can buy his own lunch with his head up.
[gillespie.end.over]
A Eighteen holes at Gillespie, and every one of them finished. | B That's a good long walk. He's earned a chair.
[gillespie.bye]
A From Walt Pickering and Rupert Ainslie, goodbye from Greensboro.
[gillespie.idle]
B Nice old trees. They've seen every kind of swing.
@B He patrolled this town. He knows every road to this golf course.
@A Matt started on patrol in Greensboro. | A After two chief's jobs, he came back here before retiring. | B And now he's back on the beat. Looking for a golf ball.

== banter
# Said over the scorecard between holes, where there is time (js/commentary.js: card). Exchanges are played whole.
[banter]
B Why does a golfer bring two pairs of pants, Rupert? | A I'd rather not. | B In case he gets a hole in one. | A And we're back at the golf.
B I shot three under last week. | A Under par. | B One under a tree. One under a bush. One under a Buick.
B My doctor told me to play thirty-six holes a day. | B So I bought a harmonica. | A I walked straight into that.
B You know why they call it golf? | A Go on. | B All the other four-letter words were taken.
B I've got a great short game, Rupert. | A Have you? | B Shame it's off the tee.
B Golf is a lot like taxes. | B You drive hard for the green, and end up in the hole. | A I hate to admit it, Walt. That one got me.
B I told my caddie he was the worst in the world. | A What did he say? | B He said that would be too much of a coincidence.
B I asked my caddie if I could get there with a five iron. | B He said, eventually.
B I found three balls in the woods today. | A Well done. | B I was looking for mine. Still am.
B Rupert. What goes putt, putt, putt, putt? | A I couldn't say. | B Me.
B I've had eleven golf lessons. | A And? | B I'm a much better student.
A They say golf is a good walk spoiled. | B I take a cart, Rupert. I just spoil the golf.
B You know what your handicap is, Rupert? | A I don't play, Walt. | B That's the one.
@B Funny game. The ball lies badly, and the golfers lie well. | A Not this one. He's a policeman. | B Retired. He's allowed one now.
@B I've got a swing tip for Matt. | A Let's hear it. | B Don't.
@B Old golfers never die, Rupert. They just lose their drive. | A He hasn't lost his. | B No. Just the ball.
B I broke ninety once. | A Good for you. | B Then I played the back nine.
B They say golf is ninety percent mental. | B The other ten percent is mental too.
@A Matt Lojko went from patrol officer to chief of police. | B And today he's out here looking for witnesses to a birdie.
@A He was chief of police in Smithfield. Then in Reidsville. | B Man couldn't hold down a job. | A I believe that's called being in demand, Walt.
@A Matt was president of his shag club, you know. | B Carolina shag. Smoothest dance there is. | A He has stepped down now. | B Peaceful transfer of power.
@B You ever been to Fat Harold's, Rupert? | A I have not. | B Matt has. He's worn a groove in the floor.
@A He's fond of a place called the Spanish Galleon. | B It's a club in Myrtle Beach, Rupert. Not a boat. | A I did wonder why he kept going back to a boat.
@B Rene has heard about every great shot he's ever hit. | A Both of them. | B Rupert. | A I'm sorry. I don't know what came over me.
@A He ran two police departments. | B And Rene runs him. | A Chain of command, Walt.
@A This whole course was built by Matt's son, David. | B Then David can explain the bunkers. | A I don't think that's how it works. | B I'm filing a complaint anyway.
@B David built us too, Rupert. | A I prefer to say he cast us. | B He gave you the accent. | A And he gave me a button to mute you, Walt.
@B He lives in Kernersville, you know. | A Lovely. | B Home of Captain Tom's Seafood. He'd want me to mention it.
@B He's thinking about Sixty Six. | A The score? | B The pizza place, Rupert. | A Thank heavens.
@B Captain Tom's, and Sixty Six. Both on Highway Sixty Six. | A Convenient. | B He never even has to turn around.
@A They say the goal is to shoot your age. | B Every birthday, that gets a little easier. | A That's sweet of you, Walt. | B I didn't mean it nicely.
@B He's been playing since golf balls were stuffed with feathers. | A That isn't true, Walt. | B I've seen the photographs. They're paintings.
@B Retired, Rupert. Every day's a Saturday. | A What a life. | B He's just never sure which Saturday.
@A A look at the leaderboard. Matt Lojko leads. | B Second place. Also Matt Lojko. | A It's a strong field.
A This round is brought to you by nobody. | B We asked around. | A We did ask around.
A Stay with us. After the break, more of this. | B There's no break, Rupert. | A Then, more of this.
@B The computer says he's gaining strokes on the field. | A There is no field, Walt. | B Then he's winning by a lot.
A Golf. A game of patience, and quiet dignity. | B You've never seen me play.
@B Ellie's at home, waiting on him. | A His dog. | B She doesn't care what he shoots. Best fan in golf.
@B When he gets home, Ellie will want a walk. | A He's just had a walk. | B Try telling Ellie that.
@B He doesn't hit it as far as he used to. | A Who does. | B He does. In the stories.
@A He's very calm out here. | B Police chief. Shag dancer. Nothing rattles that man. | A What about a three-foot putt? | B Almost nothing.
@B Beach music, Rupert. You'd like it. | A Would I? | B Nobody's in a hurry, and everybody can dance.
@B He learned this game with wooden woods. | A Persimmon. | B Wood, Rupert. From a tree. Ask him. He was there.
@A He has a grandson, I'm told. Graham. | B Then he's got a caddie in training. | A I believe that's called a grandchild, Walt. | B Same thing. Smaller bag.
@B One day he'll teach Graham this game. | A That's a pretty good teacher. | B And Graham will be beating him by the age of nine.
@B Graham asked how far Granddad drives it. | A What did Matt say? | B Depends. Is David in the room?
@A Does Matt still get a senior discount? | B Rupert, when Matt started playing, the back nine was still woods.
@B I asked Matt if he remembered his first round. | A Did he? | B Said it was just him and the fellow who invented it.
@A He used to be president of the shag club. | B Six steps in a phone booth. Three putts from a foot.
@B At Fat Harold's, Matt can lead anybody across the floor. | A And on a green? | B Can't get a ball to follow him three feet.
@A Ellie brings the ball back, does she? | B She's his dog, Rupert. She's not a miracle worker.
@A When Matt says he shot sixty-six, ask to see the card. | B The scorecard? | A The receipt. It's a pizza place.
# Late in the round, Rupert has a go himself.
[banter.late]
A Walt. Why did the golfer change his socks? | B Rupert. Are you telling a joke? | A Because he had a hole in one. | B I've never been prouder.
A I have another. | B He's got another. | A What's a golfer's favorite letter? | B It's gotta be tee. | A Yes. It's tee. | B Sorry, Rupert. I should have let you have it.
B Long day, Rupert. | A He's holding up well. | B I meant me.
@A He's still going strong. | B At his age, I'd be in the cart. | A You are in a chair, Walt. | B And grateful for it.
@B Nearly done. Then it's supper, Ellie, and telling Rene all about it. | A In that order? | B He's not a fool, Rupert. Rene first.
"""
