# Forecasting tomorrow’s electricity peak in 1,023 bytes

I used Astra 6.3 to see how much of an electricity forecast could fit in 1 KiB. Astra wrote the code, ran the experiments and checked the results.

The final program takes 504 hourly readings from one meter and returns one number in kW. How much capacity should a scheduler set aside for tomorrow’s busiest hour?

There’s one byte left. The [predictor in the gist](https://gist.github.com/Lulzx/c43ea2040c76241243aa9e197e60b871) takes 708 bytes of Python and 315 bytes of coefficients. Run the example and it prints `44.487171 kW`. The highest reading in the example is 41.47 kW. Where did the extra three kilowatts come from?

## Where the peak went

The original task was to forecast all 24 hours. The program had to fit in 1,024 bytes, beat copying last week and stay within 5% of the error of Chronos-3 Base, a forecasting model with 473 million parameters. The best hourly model that fit had 6.32% more error than Chronos.

There’s another problem with scoring one hour at a time. Imagine a machine that draws 100 kW for an hour every afternoon. On Monday it runs at two, on Tuesday at three, on Wednesday at four. The rest of the time it’s off.

**Try lining up two days.** Move Wednesday’s run to 2 pm by tapping the zero in that column. Then move it back to 4 pm. Watch what happens to the bottom row.

With the runs spread out, each hour has at least two zeros. Its median is zero. Forecast zero all day and you’ll get 23 of tomorrow’s 24 hours exactly right if the machine runs once again. Move Wednesday’s run to 2 pm and suddenly the median at two is 100 kW.

Now take the peak of each day first. You get 100, 100, 100. You can plan for the load even if you have no idea when the machine will start.

## What a miss costs

For the peak experiment, a kW short costs nine times as much as a spare kW. If tomorrow’s peak is 100, a forecast of 99 costs the same as a forecast of 109.

```
error = actual_peak - forecast
loss = max(0.9 * error, -0.1 * error)
```

**Drag the forecast from 99 to 109 kW.** Watch the dot return to the same height. Then give both mistakes the same price by picking 1∶1.

That V-shaped curve is pinball loss. The forecast that minimizes it is the 90th percentile of tomorrow’s peak. In a well-calibrated forecast, demand will exceed that number about one day in ten. An operator with different costs would want a different percentile.

## How the 1,023 bytes work

The gist includes a synthetic meter. It draws more power on weekdays, less on weekends, and a little more each day. The last reading ends at midnight on Sunday. Tomorrow is Monday. **Pick a day** to see its 24 hourly readings. Then turn up the weekday load and watch the Monday forecast. Reset brings back the numbers used below.

The browser runs the same 315 fitted coefficients on synthetic readings. The model always targets the 90th percentile. The cost controls change how the forecasts are scored.

**Measure a typical change.** Compare every reading with the one 168 hours earlier and average the absolute differences. In the example, that’s 1.40 kW. The program divides the readings by this number so the same coefficients can work on sites of different sizes.

**Start with the average peak.** Reshape the readings into 21 rows of 24. Take the largest value in each row. In the original units, the average of those 21 peaks is 32.76 kW. Six quiet weekend days pull it down. The last three Mondays peaked at 37.87, 39.27 and 40.67 kW.

**Estimate how far Monday might depart from that average.** Astra used PySR to search for an equation that combines recent peaks, peaks on the same weekday and daily averages. The equation can use a rising weekday peak without treating a quiet Sunday as a reason to expect a quiet Monday. The equation and a few rules took 525 bytes. They missed the 5% target.

**Learn a correction.** The final version keeps the equation’s estimate as one of 63 numbers in an array called `f`. Others include the 21 daily peak deviations, the 21 daily average deviations and how unusual the last three hours were. These are the five groups of terms in the last line of the program.

```
np.r_[f, T(f), abs(f), abs(f-y), abs(f-a)]
```

`T` is `tanh`, which squeezes values into the range from −1 to 1. The last two groups measure distances from the equation’s estimate `y` and the largest same-weekday peak deviation `a`. Five groups of 63 give 315 terms. Training fits a coefficient to each term using the nine-to-one cost. Each coefficient gets one signed byte.

At forecast time the program multiplies each term by its coefficient, adds the products and restores the scale. On the synthetic meter that correction comes to 11.73 kW.

Open *See the five groups of 63 terms* under the meter. Each bar is a subtotal in kW. Add the five subtotals to 32.76 kW and you get **44.49 kW**.

That’s why the forecast can exceed every value in the input. The program adds a correction to an average. Nothing caps the result at last week’s maximum.

## When it skips the equation

**Tick the repeat box** in the meter above. The five subtotals disappear. With the default readings, the forecast drops to 40.67 kW, exactly last Monday’s peak.

On some meters, whole runs of readings repeated down to the last decimal place. The program checks the last 72 hours. If more than 36 positive readings match the same hour a week earlier exactly, it copies the peak from the same weekday last week. Counting zeros would give a machine that spends most of the day off a lot of votes for free.

It also copies last week when the weekly change is zero, which avoids dividing by zero. If neither rule applies and the first two weeks are all zeros, it uses the last reading.

## The score

Astra evaluated 10,166 forecasts across 367 meters in the UCI electricity data from November 6 to December 3, 2014. The score divides each loss by that meter’s typical weekly change, then averages days within each meter and meters equally. Lower is better.

**Change the cost ratio again.** The bars use real validation results. The forecasts stay fixed, even when you change what a mistake costs. At equal costs, which forecast wins?

Here are the original scores at 9∶1.

```
Same weekday last week     0.5615
Maximum of the last 7 days 0.2780
Formula and rules          0.2302
Chronos-3 Base, daily q90  0.2255
1,023-byte model           0.2144
Chronos-3 Base, hourly q90 0.2108
```

Chronos-3 Base can estimate the 90th percentile of the daily peak directly. Taking its 90th percentile at each hour and choosing the largest one scored better here. At 9∶1 the little model’s loss was **1.72% higher** than that stronger result. All three fits stayed within the 5% margin under resampling by meter and by day.

At 1∶1, copying the same weekday last week wins among these six. A forecast built to leave spare capacity gets expensive when every spare kW costs as much as a missing one.

The little model came up short on 8.7% of days, Chronos on 8.8%. The size of the misses tells a different story. Counting zero on days with no shortfall, the little model averaged 1.62 kW short against 3.21. It also left more capacity unused, 89 kW on average against 72. A few large sites have a lot of influence on those raw averages.

## What the byte count leaves out

These are validation scores. The same 28 days helped choose the design and the fit. The final 28 days remain unscored for this model. The peak is the largest hourly mean, so a ten-second spike can disappear into it.

The [example and runner](https://gist.github.com/Lulzx/c43ea2040c76241243aa9e197e60b871) work locally with Python and NumPy. The byte count leaves out both, along with the runner, working memory and the interactive version on this page. There’s no microcontroller benchmark yet.

Even the input is bigger than the program. Keep 504 readings as 32-bit floats and they take 2,016 bytes.
