# How Bone Deep scores a workout

Bone Deep estimates the mechanical signal that each training session sends to three places in the skeleton: the lumbar spine, the hips and the shins. The score follows the osteogenic index of Turner and Robling[^1], which came from loading experiments on living bone.

## The score

For one site and one session:

1. **Load.** Each repetition puts a peak force on the site. The force grows with body weight and with the weight on the bar:
   `F = a × body weight + b × external weight`. The coefficients `a` and `b` of each exercise are in
   [`data/model.json`](../data/model.json), built by [`scripts/build_model.ts`](../scripts/build_model.ts): measured where a study measured the lift, and otherwise
   from a lever model of the body that is checked against the measured lifts.
2. **Only what is new to the bone counts.** Bone adapts to what it meets every day, so a repetition counts for what it adds to a walking step:
   `E = max(0, F / F_walking − 1)`.
3. **Bone stops listening.** Its response grows with the logarithm of the number of repetitions, `ln(N + 1)`. Repetitions at one site are pooled over the session,
   heaviest first, and each one adds `E × (ln(n + 1) − ln(n))`. With a single weight this is exactly `E × ln(N + 1)`.
4. **Then it recovers.** The session is multiplied by `1 − e^(−t/6)`, where `t` is the number of hours since the last session that loaded the same site.

A week's signal is the sum of its sessions.

## The test it has to pass

The rule above and the coefficients are committed before any trial is scored. The programmes of published trials that measured bone density are then run through it.

- **Within a trial:** where a study compared two programmes and found one better at a site, the score ranks that one higher in at least three cases out of four.
- **Across trials:** the weekly signal and the change in bone density against the control group agree in rank, with a Spearman correlation of at least 0.5, at the
  spine and at the hip.
- **Against tonnage:** the score agrees with the trials better than weight × repetitions does.

Trials describe weights as a share of the one-repetition maximum. They are converted to a multiple of body weight with one table of typical strength by sex and age,
the same for every trial.

[^1]: Turner CH, Robling AG. Designing exercise regimens to increase bone strength. *Exerc Sport Sci Rev* 2003;31(1):45-50.
    [PubMed](https://pubmed.ncbi.nlm.nih.gov/12562170/). Equation as given in Rantalainen and Kłodowski,
    [Estimating lower limb skeletal loading](https://cdn.intechopen.com/pdfs/22194/InTech-Estimating_lower_limb_skeletal_loading.pdf), 2011.
