# How Bone Deep measures a set

Bone Deep answers one question about each set in a Hevy log: how hard did it load the lower spine, the hips and the shins? The answer is given next to walking,
because walking is the load these bones meet all day. At 1×, a repetition does what a step does. Bone answers to loads beyond its daily ones[^5], and the study gives no number for it. So 2× is a line that Bone Deep draws, well clear of a step, and a set from there on is called strong.

Today's picture covers the last 28 days. The bars of the months cover the months of the calendar, from the first day to the last, on one scale for the three bones.

## From a set to a force

Each repetition puts a peak force on a bone. The force grows with body weight and with the weight on the bar:

`force = a × body weight + b × external weight`

The coefficients of 28 kinds of exercise are in [`data/model.json`](../data/model.json), each with its source and with how it is known:

| Mark | Meaning | Example |
|---|---|---|
| `studied` | A study gives the force of this lift | The hips in a leg press, a leg extension and a leg curl, from force sensors inside seven people's artificial hips[^1] |
| `near` | Taken from the closest activity that was studied | The shins in a lunge, from walking down stairs with a sensor in the knee[^2] |
| `lever` | Calculated from the levers of the body | The spine in a deadlift |

The figures for the shins come from the knee, where the shin bone begins: sensors inside an artificial knee for walking, stairs and lunges, and models of the knee for squats, leg presses and running. Arms, shoulders and wrists are left out, because no study gives
the force of gym lifts there.

Hevy's 452 built-in exercises are mapped to these kinds by their ID, so the app works in every language of Hevy. Exercises a lifter made themselves are recognised by
their name in English, French, Spanish, Portuguese, Italian or German, or else guessed from their muscle and equipment, and the page marks a guess. Two dumbbells count twice, and help from an assisted machine doesn't count as load. Warm-up sets count, because a bone feels the weight whatever the set is called.

Each repetition is read at its peak, so a set of five and a set of fifteen at one weight give the same number.

## What to say first, and what to propose

When several bones have gone two weeks without a strong set, the hips come first, then the spine, because a broken hip costs the most. Lifting seldom takes the shins to 2×, so they only come up for someone who used to run or jump. The
lift proposed is the one, among the lifter's own of the last four months, that loads that bone hardest. Its weight is 95% of what the best recent set says for five repetitions, and never above the heaviest weight already
lifted. Then come the lifts of the past year at 80% of their weight, a lift that needs at most a quarter more weight, a run, a big lift to build up over months, and last a jump. After six weeks without training, every weight starts again at 80%.

When no bone is quiet, the page opens on two lifts of the last 28 days where the lighter one loads a bone more than the heavier one. They have to differ by a quarter in weight and by 15% in force, and a guessed exercise never counts. At the hip, a force from the lever model may be the larger of the two next to a measured one, and never the smaller, because the lever model comes out low there.

## The levers

When a lifter leans forward, the weight sits in front of the spine and the back muscles hold it from about 6 cm behind. The muscles win by pulling many times harder
than the weight, and the spine takes the sum. The same reasoning gives the force at the hip. [`scripts/build_model.ts`](../scripts/build_model.ts) holds the angles and
distances.

The model is checked against lifts that were studied, in [`tests/unit/model.test.ts`](../tests/unit/model.test.ts):

- A half-squat with 0.8 to 1.6 body weights on the bar puts 6 to 10 body weights on the lower spine[^3].
- A swing with a 16 kg kettlebell puts about 3,200 N on the lower back[^4], and the lever model finds it within 10%.
- A leg press at full body weight loads the hip 14 to 25% less than walking[^1].

At the hip, the lever model comes out low: a detailed model of 29 elite powerlifters found 15.5 body weights in squats at 90% of their best[^6], and the lever model would need a bar of nearly five times body weight to get that far.

[^1]: Haffer H. et al., 2022, [PubMed](https://pubmed.ncbi.nlm.nih.gov/35402408/).
[^2]: Kutzner I. et al., 2010, [PubMed](https://pubmed.ncbi.nlm.nih.gov/20537336/).
[^3]: Cappozzo A. et al., 1985, [PubMed](https://pubmed.ncbi.nlm.nih.gov/4068969/).
[^4]: McGill S. M., Marshall L. W., 2012, [PubMed](https://pubmed.ncbi.nlm.nih.gov/21997449/).
[^6]: Pürzel A. et al., 2025, [PubMed](https://pubmed.ncbi.nlm.nih.gov/40705768/).
[^5]: Turner C. H., 1998, the third of his rules for bone adaptation, [PubMed](https://pubmed.ncbi.nlm.nih.gov/9823445/).
