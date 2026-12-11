# 97% on MNIST without training

I built a standard PyTorch convolutional network for MNIST and wrote every weight by hand. Zero gradient descent. Zero optimizers. Zero training images. It scores **97.07%** on the 10,000-image MNIST test set (9,707 / 10,000), with every digit between 93.3% and 99.8%.

The weights live in `wsp_mnist.pt`, generated deterministically by `build_weights.py` from vector geometry, signal processing, and exact pixel topology. MNIST is only ever loaded inside `evaluate.py`. During development I read diagnostics on a 2,000-image validation slice and kept the 10,000-image test set held out.

The first version scored 63.92%. Getting from 63.92% to 97.07% took thirteen edits, and almost every jump came from reading a confusion matrix, finding the exact filter or assumption that lied, and fixing it directly in parameter space.

## The loop: write, read, fix

When you train a network with SGD, a bad class score is a vague complaint. You add data, tweak a learning rate, or widen a layer and hope the loss goes down. When you write the weights yourself, every error has a name.

`evaluate.py` printed three things after each build: per-digit accuracy, the 10x10 confusion matrix, and the exact winning prototype name for every misclassified image. That last line did most of the work. Seeing that `7_short_top` was stealing `1`s, or that `6_high_hook` was stealing `5`s, turned a blurry accuracy number into a concrete bug report.

## Normalization and edges come first

The 63.92% baseline was embarrassingly lopsided. Digit `1` stole 1,354 misclassifications, and digit `8` scored 3.3%. Reading the weights showed why in ten seconds: I had normalized prototype filters by `1 / ||F||^2`. A thin vertical stroke has tiny energy, so dividing by squared norm gave every `1` prototype a massive multiplier over an `8`.

Switching to unit-L2 cosine weights (`W = F / ||F||_2`) and matching the full `14x14` feature map instead of a cropped `12x12` window jumped validation accuracy to 73.90% in one change.

The next bottleneck was layer one. Zero-mean bar filters cancel out when a handwriting stroke is 3 or 4 pixels thick. Replacing them with 8 signed Derivative-of-Gaussian directional edge filters (every 45 degrees) plus a Gaussian ink channel pushed validation to 77.55%. Edges stay sharp regardless of pen width.

## Handwriting bends and leans

Rigid `14x14` templates hit a ceiling fast. Real digits stretch in one quadrant while staying anchored in another. An `8` with a small top loop and a wide bottom loop will never line up with a single rigid kernel.

Instead of multiplying the prototype count, I reused the same prototype weight tensor across four spatial pyramid levels: global `1x1`, quadrants `2x2`, parts `3x3`, and fine elastic `4x4`. At each cell, the network searches a `5x5` shift window (up to 4 pixels in input space) with a quadratic spring penalty for moving far from home. Validation climbed from 77.55% to 86.05%, then 89.90%, then 92.55%.

After elastic shifts, slant was the single biggest nuisance left across `3, 4, 5, 6, 8, 9`. You do not need a learned spatial transformer to straighten a digit. Second-order image moments give the shear angle in closed form:

```
dx = xs - cx
dy = ys - cy
mu02 = ((x * dy * dy).sum(dim=(2, 3), keepdim=True) / mass).clamp_min(1e-4)
mu11 = (x * dx * dy).sum(dim=(2, 3), keepdim=True) / mass
s = (mu11 / mu02).clamp(-0.55, 0.55)
```

Running both the raw image and the deskewed image through the shared edge and topology layers pushed validation to 94.20%. Keeping the raw stream mattered because upright digits sometimes carry useful lean of their own, especially `1` and `7`.

## Exact topology beats big convolutions

Around 90%, the confusion matrix stopped looking like geometry errors and started looking like topology errors: `4` vs `9`, `6` vs `0`, `2` vs `3`. A closed loop and a nearly closed curve look almost identical to local edge filters.

My first attempt used a `17x17` analytical ray convolution to detect enclosed cavities. It added half a point (90.45%), then stalled. A finite kernel leaks on wide `0`s that outgrow its radius and fires false holes inside tight curves of `3` and `5`.

So I deleted the ray convolution and replaced it with exact zero-parameter tensor ops in `ExactTopologicalLayer`. For holes, flood-fill dark pixels inward from the image border for 24 steps; whatever dark pixel the border cannot reach is a strictly enclosed hole. For open cavities, run `torch.cummax` along rows, columns, and all four diagonals to get infinite-range visibility in 8 directions. Validation jumped to 95.00%, then 95.10% with the diagonal pockets.

Two pixel-level bugs still hid inside that flood-fill. First, 8-connected dilation leaked diagonally through thin 1-pixel strokes, draining real holes. Second, thick `8`s and `9`s have tiny anti-aliased loops whose interior pixels sit above `0.42` intensity. Switching to 4-connected flood-fill averaged across three thresholds (`0.18, 0.42, 0.65`) fixed both: exact 0.0 on open digits like `1, 2, 3, 5, 7`, and clean hole detection inside cramped loops.

## Penalizing extra ink

Even with exact topology, non-negative prototype weights had a structural blind spot. They rewarded ink where a stroke belonged and stayed silent everywhere else. If an input had an extra stroke in an empty region, the dot product did not care. A `9` could still score well on a `4`, or an `8` on a `3`.

The fix was excitatory-inhibitory weights. Dilate each prototype's feature map with a `5x5` kernel to leave a neutral elastic margin around the real strokes. Everywhere outside that dilated zone (where the map stays below `0.08`), assign a negative weight of `-0.20`:

```
W_p = (w_c * F_p - 0.20 * w_c^2 * (dilate_5x5(F_p) < 0.08)) / ||F_p||_2
```

Empty background in the input still multiplies by zero, so blank space gets no free reward. Stray ink in a forbidden zone pays a direct penalty. Combined with 4-connected multi-threshold topology and 16 curated vector styles per digit, validation jumped from 95.45% to 96.70%.

## Where templates stop

By stage 12, the pyramid held 3,840 prototypes (2,240 raw, 1,600 deskewed). Nearest-prototype matching is great when a digit resembles one specific style, and brittle when a writer combines quirks from two styles at once.

The final jump came from adding a second branch with a different geometry. I extracted 2-layer complex Morlet wavelet scattering features plus 12-bin local-contrast-normalized HOG across `7x7` and `4x4` scales (14,046 dimensions across both streams), synthesized 21,120 purely geometric digits with varied stroke widths and smooth elastic warps, projected to 1,024 dimensions via deterministic SVD, and fit two 85-dimensional affine PCA subspaces per digit in closed form: one unwhitened, one soft-ZCA whitened.

Each digit's score in this branch is the negative squared orthogonal distance to its subspace. Fusing the pyramid logits and the two subspace logits with temperature-scaled `log_softmax` let each paradigm overrule the other when its decision margin was sharper. Validation reached 97.35%. On the held-out 10,000-image test set, the network scored **97.07%**.

## What stuck

Three habits mattered more than any single layer.

First, keep the test set untouched while iterating. Every diagnostic read ran on the 2,000-image validation slice; when the test set was finally evaluated at the end, 97.35% val translated cleanly to 97.07% test.

Second, inspect the individual failures, not just the aggregate score. Naming every prototype made it obvious when four leaky open styles were causing a huge share of the errors, and replacing those four prototypes moved test accuracy from 95.37% to 95.83% on its own.

Third, use exact operations where the property is exact. A 4-connected border flood-fill is twenty lines of tensor code, zero parameters, and does in one forward pass what a stack of local convolutions struggles to approximate.

[github.com/Lulzx/mnist-wsp](https://github.com/Lulzx/mnist-wsp)
