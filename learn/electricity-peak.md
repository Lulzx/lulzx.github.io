# Forecasting tomorrow’s electricity peak in 1,023 bytes

I had one byte left.

The Python file was 708 bytes. The weights took another 315. Together they take three weeks of hourly electricity readings from one meter and give me one number in kW. How much capacity should I plan for tomorrow?

I started out trying to predict all 24 hours. I gave myself 1,024 bytes for the code and weights, and a 5% margin on the error of Chronos-3 Base, a 473 million parameter forecasting model. My best hourly model under the limit had 6.32% more error than Chronos.

The [1,023-byte peak model and a script to run it](https://gist.github.com/Lulzx/c43ea2040c76241243aa9e197e60b871) are in this gist. The script includes a synthetic meter. Run it with your own readings and they stay on your machine.

## Where the peak went

Imagine a machine that draws 100 kW for one hour every afternoon. On Monday it runs at two, on Tuesday at three, on Wednesday at four. The rest of the time it’s off.

Take the median of those three days at two o’clock. Zero. At three, zero. At four, zero. The whole forecast is zero and you’ve got 23 of tomorrow’s 24 hours exactly right if the machine runs once again.

Now take the peak of each day first. You get 100, 100, 100.

That was the part of the experiment I wanted to keep. Moving `max()` changes the question. I still have no idea when to turn the machine on. I know how much room to leave for it.

## What a miss costs

I picked a price for being wrong. A kW short costs nine times as much as a spare kW. If tomorrow’s peak is 100, a forecast of 99 costs the same as a forecast of 109. That was my assumption for the experiment. I’d want the operator’s numbers before putting this on a real site.

```
error = actual_peak - forecast
loss = max(0.9 * error, -0.1 * error)
```

The forecast that minimizes that loss is the 90th percentile of tomorrow’s peak. I used the highest hourly mean in the day. A ten-second spike can disappear into an hourly mean.

The first program worth beating was one line.

```
return x[-168:].max()
```

Take the biggest reading from the last seven days. It came up short on 11.9% of days. Copying the peak from the same weekday last week came up short on 46.2%. I could get surprisingly close to the miss rate I wanted with one slice and a maximum. I was still paying for all the capacity I’d set aside and never used.

## What fit

I reshaped the 504 readings into 21 rows of 24. That gave me 21 daily peaks, seven recent ones and three for the weekday I was about to forecast. I used PySR to search for a formula over those numbers, the daily averages and a few other quantities I could compute from the same array.

One detail in the file looks odd. I count how many of the last 72 readings match the same hour a week earlier *exactly*. On some meters whole runs of readings repeated, down to the last decimal place. If more than 36 match, I copy last week’s peak. I only count positive readings. Otherwise a machine that spends most of the day off gets a lot of votes for free.

The formula and the rules took 525 bytes. They still missed the error target.

I had room for a dot product. I put 63 numbers in an array called `f`, including the formula’s estimate `y` and the highest peak for the same weekday `a`. Then I made four more copies with a little arithmetic on each.

```
np.r_[f, T(f), abs(f), abs(f-y), abs(f-a)]
```

`T` is `np.tanh`. It keeps a large value from growing past one in either direction. The last two groups measure how far each number sits from the two estimates. I fit one coefficient per term using the same nine-to-one cost, then rounded the coefficients to signed eight-bit integers. Five groups of 63. That’s where the 315 bytes went.

## The score

I scored 10,166 forecasts across 367 meters in the UCI electricity data, from November 6 to December 3, 2014. I divided each day’s loss by the mean absolute difference between readings a week apart in that meter’s history, averaged the days for each meter, then averaged the meters. Otherwise a handful of large sites could decide the result.

```
Same weekday last week     0.5615
Maximum of the last 7 days 0.2780
Formula and rules          0.2302
Chronos-3 Base, daily q90  0.2255
My 1,023 bytes             0.2144
Chronos-3 Base, hourly q90 0.2108
```

I asked Chronos for the 90th percentile of the daily peak directly. I also asked for the 90th percentile at each hour and took the biggest one. The second version scored better here. Against that one my loss was **1.72% higher**. All three fits of the little model stayed inside the 5% margin when I resampled meters and again when I resampled days.

The miss rates looked almost identical. Mine came up short on 8.7% of days, Chronos on 8.8%. The bills would look different. Counting zero on days with no shortfall, mine averaged 1.62 kW short against 3.21. I paid for that with more spare capacity, 89 kW on average against 72. Those raw averages are sensitive to the biggest sites.

## What I left out

I used the same 28 validation days to compare designs and pick a fit. I haven’t scored this model on the final 28 days. I’d also like to try a meter where the previous week never repeats down to the decimal.

The byte count leaves out Python, NumPy, the runner and the memory needed to do the calculation. I can run it locally with no network and no GPU. I haven’t put it on a microcontroller.

Even the input is bigger than the program. Keep the 504 readings as 32-bit floats and they take 2,016 bytes.
