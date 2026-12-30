# How Bone Deep measures a set

Bone Deep answers one question about each set in a Hevy log: how hard did it load the lower spine, the hips and the shins? The answer is given next to walking,
because walking is the load these bones meet all day. At 1×, a repetition does what a step does. A set counts as strong from 2×.

## From a set to a force

Each repetition puts a peak force on a bone. The force grows with body weight and with the weight on the bar:

`force = a × body weight + b × external weight`

The coefficients of 28 kinds of exercise are in [`data/model.json`](../data/model.json), each with its source and with how it is known:

| Mark | Meaning | Example |
|---|---|---|
| `measured` | A study gives the force of this lift | Leg press, leg extension and leg curl, from force sensors inside seven people's artificial hips[^1] |
| `near` | Taken from the closest activity that was measured | The shins in a lunge, from walking down stairs with a sensor in the knee[^2] |
| `lever` | Calculated from the levers of the body | The spine in a deadlift |

Hevy's 452 built-in exercises are mapped to these kinds by their ID, so the app works in every language of Hevy. Exercises a lifter made themselves are recognised by
name. Two dumbbells count twice, and help from an assisted machine doesn't count as load.

## The levers

When a lifter leans forward, the weight sits in front of the spine and the back muscles hold it from about 6 cm behind. The muscles win by pulling many times harder
than the weight, and the spine takes the sum. The same reasoning gives the force at the hip. [`scripts/build_model.ts`](../scripts/build_model.ts) holds the angles and
distances.

The model is checked against lifts that were measured, in [`tests/unit/model.test.ts`](../tests/unit/model.test.ts):

- A half-squat with 0.8 to 1.6 body weights on the bar puts 6 to 10 body weights on the lower spine[^3].
- A swing with a 16 kg kettlebell puts about 3,200 N on the lower back[^4], and the lever model finds it within 10%.
- A leg press at full body weight loads the hip 14 to 25% less than walking[^1].

[^1]: Haffer H. et al., 2022, [PubMed](https://pubmed.ncbi.nlm.nih.gov/35402408/).
[^2]: Kutzner I. et al., 2010, [PubMed](https://pubmed.ncbi.nlm.nih.gov/20537336/).
[^3]: Cappozzo A. et al., 1985, [PubMed](https://pubmed.ncbi.nlm.nih.gov/4068969/).
[^4]: McGill S. M., Marshall L. W., 2012, [PubMed](https://pubmed.ncbi.nlm.nih.gov/21997449/).
