"""The booth's script. Edit here, then run tools/build_voices.py (only changed lines are voiced again).

    == pack            core | bag | range | course | pebble | gillespie
    pebble.* and gillespie.* pools are for that course only; everything in core, bag and course must be true on both (no sea, no hole counts)
    [pool]             js/commentary.js decides when each pool fits; a line must be true whenever its pool is picked
    A text | B text    one unit: a line, or an exchange played whole. A = Rupert, B = Walt
    ~A text            hushed, for greens and nerves
    x3 A text          weight (default 1)
    A shown {spoken}   the voice reads only the braces, the caption shows only the rest

Rules: 1 to 5 seconds a clip, dry, specific, kind to Matt, never about his age, no exclamation marks, no real broadcasters.
"""

# The one place to change how the surname is said: phonemes for (British, American) voices. Y is the "oy" of boy.
LOJKO = ("lˈYkQ", "lˈYkO")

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
A Oh, that is lovely.
B Well, hello there.
A Now that's a proper golf shot.
B You could frame that one.
A Beautifully struck.
B I'd like to say I saw that coming.
A That is as good as he has. | B That's as good as most people have.
B He's going to mention that one at dinner.
A Oh, Matt. That's super.
[res.great.D]
A That has been absolutely launched.
B He got all of that. There was none left over.
A What a drive. Long, and exactly where he was looking.
[went.230]
A That went about two hundred and thirty yards.
[went.240]
A Two hundred and forty yards, near enough.
[went.250]
A Two fifty. He's hit that two hundred and fifty yards.
[went.260]
A Two hundred and sixty. Good heavens.
[went.270]
A About two hundred and seventy yards. I'll need a moment.
[went.280]
A Two hundred and eighty yards, or close to it. Extraordinary.
[res.close]
A That's finished right beside the flag.
A Inside ten feet. Wonderful.
B He was aiming at the flag, and he very nearly broke it.
[res.answer]
A What a way to answer the last one.
B Golf. It always gives you one to come back for.
[res.good]
A That'll do very nicely.
B He'd sign for that every time.
B That's just sensible golf. I'm a little shaken.
A Nicely done, Matt.
B Nothing wrong with that at all.
B Textbook. Not my textbook, but somebody's.
[res.ok]
A That's all right.
B Not his best, not his worst. A very honest golf shot.
A Perfectly serviceable.
B It went forward. Most of golf is going forward.
A He'll take that and say no more.
[res.poor]
A Oh dear.
B Well. That's one way to do it.
A Not quite what he had in mind.
B We've all hit that one. I hit it on Tuesday.
B The next one's always better. That's why we're all still here.
A I think we'll just move along.
B The swing was lovely. The ball wasn't told.
[res.left]
A That's leaked out to the left.
B Left of where he was looking.
[res.right]
A That's drifted away to the right.
B It's gone right. The ball had its own plans.
[res.short]
A Short. It never quite had the legs.
B One more club, and we're all clapping.
[res.long]
A That's gone long.
B Too much on it. He'll take that as a compliment.
[res.sand]
A That's in the bunker.
B Found the sand. He did bring a club for that.
A Into the bunker, and it stayed there.
B At least he'll get his money's worth out of the wedge.
[res.stillsand]
A Still in there.
B The bunker is enjoying the company.
[res.water]
A That's wet.
B And that one belongs to the water now.
A Splash. | B He always carries plenty. He's a realist.
[res.trees]
A That's found the trees.
B The trees were there first, to be fair.
[res.ob]
A That's out of bounds, I'm afraid.
B Over the line. It had a good look round first.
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
[club.5W]
A It's the five wood.
[club.21H]
B He likes this hybrid.
[club.24H]
B The higher hybrid. This one lands softly.
[club.5i]
B Nobody takes a five iron out for fun.
[club.6i]
B Six iron for this.
[club.7i]
A It's the seven iron.
[club.8i]
B Smooth eight iron, I'd say.
[club.9i]
A Nine iron in his hands.
[club.PW]
A Just the pitching wedge.
[club.50]
A It's the fifty degree wedge.
B He's gone with the fifty degree.
[club.54]
B Lots of loft. It'll go up as much as it goes forward.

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
A It's raining. Matt seems not to have noticed.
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
A Matt's having a think.

== range
[welcome.range]
A Welcome to Matt Lojko's Driving Range. | B His name's on it and everything.
A Hello again. A bucket of balls, and nowhere else to be. | B That's the dream, Rupert.
B Matt Lojko's here. Somebody warn the flags.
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
[setup.ctp]
B Right at the flag. No need to be clever.
A One flag. He knows where it is.
[setup.drive]
B This is where sensible people lose their heads.
B Swing smooth, Matt. Smooth and then some.
[res.practice.good]
B Same again, please.
B That's a keeper. Put it with the others.
[res.practice.great]
B You can go home after one like that. He won't.
[res.practice.ok]
A And the good thing is, there's another ball.
B That's what a range is for.
[res.practice.poor]
A Nobody's writing that one down.
B The range forgets. That's the nice thing about it.
[res.target.good]
A Some points there.
[res.target.great]
A Big points there.
[res.target.ok]
B A little closer next time, and we're talking.
[res.target.poor]
A Nothing much for that, I'm afraid.
B Wrong zip code. Good handwriting, though.
[res.ctp.good]
A That's a decent number.
[res.ctp.great]
A That'll take some beating.
B The envelope's getting nervous.
[res.ctp.ok]
A He can improve on that.
[res.ctp.poor]
B That one won't trouble the envelope.
[res.drive.good]
A That's a good solid drive.
[res.drive.great]
A That is out there.
B They're going to need a longer tape.
[res.drive.ok]
A There's more in him than that.
[res.drive.poor]
A That one won't be the winner.
B The harder you swing, the more things you get to see.
[idle.range]
A There's a chap in a cart out there, I believe. | B Braver man than me.
A A pond on a driving range. | B Keeps you honest.
[end.range]
A And that's the last ball. | B Same time tomorrow, I expect.
B That's the lot. Good session.
[end.range.best]
A That's a new best. Well played, Matt.

== course
[tee1]
~A The first tee. Every heart goes a little quicker here.
~A So. The first shot of the day. | ~B Nobody remembers it. Except the one who hit it.
[setup.par3]
~A One good swing, and he's putting for birdie.
~B Middle of the green. Nobody ever regretted the middle.
[setup.birdie]
~A Find the green from here, and he'll be putting for birdie.
~B Get this close and it's a birdie chance. No pressure.
[setup.updown]
~A Up and down from here for his par.
~B One good chip, one good putt. Nobody needs to know the rest.
[setup.scramble]
~B Let's get this one home in one piece.
[setup.pitch]
~B Soft hands here.
[setup.layup]
A He can't quite reach from here. This is about position.
B Can't get there from here. Nobody's asking him to.
[club.less]
B That's past his usual number. He'll need to find a few extra.
[club.more]
B That's plenty of club. He must know something.
[lie.rough]
B Out of the rough. It'll want to grab the club. Firm hands.
[lie.heavy]
B That's deep in there. First job is getting out.
[lie.sand]
A Feet dug in. Sand shot.
B Hit the sand, not the ball. Easy to say from up here.
[lie.fairway]
B From the fairway. No excuses, which is its own kind of pressure.

[res.kick]
A That's stone dead. He could kick it in.
B I've had longer tap-ins than that.
[res.close.c]
B A very short walk, to a very short putt.
A He's given himself a wonderful chance there.
[res.fairway]
A Fairway found.
B In the short grass. That's where they keep the easy ones.
A That's all the hole was asking for.
[res.green]
A On the green.
B That's on. Now the sneaky part.
A He's on the green. Putter, please.
[res.green.far]
B It's on the green. There's a walk left, but it's on.
A On the putting surface, with plenty still to do.
[res.rough]
A It's run into the rough.
B Rough. But he'll get a swing at it.
[res.splash]
A Out in one, and on the green. Lovely hands.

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
[for.birdie]
~A This one is for birdie.
~B Birdie putt. Nobody move.
~B He makes this, he'll be unbearable. I hope he makes it.
~B A birdie chance. I've gone all quiet.
[for.par]
~A He can still make par here.
~B Par putt. These are the ones that keep you up at night.
~B Make this, and it's a par like any other.
[for.bogey]
~B Bogey putt. Still worth having.
[breaks.left]
~A It should move to the left.
~B Give it room on the right. It's coming back.
[breaks.right]
~A This wants to drift right.
~B Start it left, and let the slope do the work.
[uphill]
~B Up the hill. Don't leave it short. Everyone leaves it short.
[downhill]
~B Downhill. Just start it, and hope it has brakes.
[putt.quick]
~B Tap it in, and don't get fancy.
[in.long]
A Oh my word. He's holed it. | B From there. From all the way over there.
B That went in. Somebody check on Rupert. | A I'm fine. I'm fine.
A That's gone in from another county.
[in.mid]
A In it goes.
B Never in doubt. Well. Slightly in doubt.
A That's dropped. Beautifully rolled.
B Now that is a putt.
[in.chip]
A It's gone in. From off the green.
[lip]
A Oh, it's lipped out.
B That is cruel. That was in.
B The hole had a look at it, and said no.
[miss.short]
A Just short.
B Never in if it's short. Somebody stitched that on a pillow.
[miss.long]
A That's run on past.
B Well, he's not short.
[miss.left]
A Slides by on the left.
B Left side. It had a good look.
[miss.right]
A Just off to the right.
B Missed it right. I had it in from here.
[miss.again]
B He's seen a lot of this green now.

[out.ace]
A It's in the hole. Matt Lojko has made a hole in one. | B I've got nothing, Rupert. Absolutely nothing.
[out.albatross]
A An albatross. I've waited years to say that.
[out.eagle]
A An eagle, for Matt Lojko. | B Write it down. Write the date down too.
[out.birdie]
A That's a birdie. | B He's pretending to be calm about it.
A Birdie, for Matt Lojko.
B Birdie. I believe that's called playing golf.
B There's the birdie. Order him something nice.
[out.par]
A Par. Thank you very much.
B Par. That's a good score on any hole.
A And he makes his par.
B Nothing to explain on the card. Lovely.
B Par. The most restful word in golf.
[out.bogey]
A Bogey. No great harm done.
B One dropped. He'll get it back.
B Bogey golf is good golf. I've built a life on it.
[out.double]
A A double bogey there.
A Two over, and we say no more about it.
[out.worse]
B Put a number on the card, and keep walking.
A The hole's finished. That's the important part.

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
[card.bad]

[bye]
B Same again tomorrow, Matt.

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
~A And here it is. Across the chasm. | ~B Don't look down, Matt.
~B Nothing between him and the green but air and seagulls.
[end.best]
A And that's his best score yet.
[idle.course]
B I could get used to this office.
[pebble.idle]
A A seagull is taking an interest in Matt's bag.
A You can hear the surf from here.
B If he looks at that ocean much longer, they'll charge him rent.
[pebble.welcome]
A Welcome to Pebble Beach. Nine holes, and a great deal of ocean. | B Matt's got a tee time. I checked twice.
A Rupert Ainslie here, with Walt Pickering, at Pebble Beach. | B Best seat in the house, Rupert.
[pebble.birdie.h7]
A A birdie at the seventh. He'll want the photograph.
[pebble.par.h8]
B Par on the eighth. That's a birdie wearing a cheap coat.
[pebble.sea]
A That's in the Pacific. | B Lovely spot for it.
B Some seal just got a very nice souvenir.
B That's a big ocean, and he hit it.
[pebble.across]
A Over the chasm, and safe. What a shot.
B He got across. You can breathe again, Rupert.
[pebble.beach]
B He's playing it off the beach. People pay extra for that.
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
A Rupert Ainslie and Walt Pickering, at Gillespie Golf Course in Greensboro. | B Nine greens, eighteen holes. They get their money's worth out of every one.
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
A That's the front nine at Gillespie, all signed for. | B The other nine will keep.
[gillespie.end.good]
A That's all eighteen at Gillespie, and very well played. | B He can buy his own lunch with his head up.
[gillespie.end.over]
A Eighteen holes at Gillespie, and every one of them finished. | B That's a good long walk. He's earned a chair.
[gillespie.bye]
A From Walt Pickering and Rupert Ainslie, goodbye from Greensboro.
[gillespie.idle]
B Nice old trees. They've seen every kind of swing.
"""
