# Clinic performance measurement summary

Measured: 2026-12-29T11:40:56.352Z
Environment: GitHub Actions Chromium, headless, software WebGL (SwiftShader) unless a row reports another renderer
Physical device: no (SwiftShader/headless is not physical mobile GPU certification)

| Viewport | Scenario | FPS | 1% low FPS | Avg ms | p50 ms | p95 ms | p99 ms | Max ms | Std dev ms | <=16.7ms % | <=33.3ms % | Frames | Calls | Triangles | Textures | Profile | Seat phase | Errors |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| mobile-390x844 | lobby | 4.3 | 1 | 244.4 | 16.8 | 1016.7 | 1016.7 | 1016.7 | 340.8 | 33.3 | 60 | 16 | 523 | 44408 | 26 | balanced | standing | 0 |
| mobile-390x844 | lobby:rotate-look | 5.7 | 1.4 | 190.3 | 150 | 716.6 | 716.6 | 716.6 | 208.7 | 25 | 41.7 | 13 | 520 | 44108 | 26 | low | standing | 0 |
| mobile-390x844 | corridor:north | 3.7 | 1.1 | 300 | 216.7 | 933.3 | 933.3 | 933.3 | 314.1 | 16.7 | 33.3 | 7 | 483 | 39394 | 29 | low | standing | 0 |
| mobile-390x844 | corridor:middle | 10.9 | 2 | 95.5 | 83.4 | 216.7 | 499.9 | 499.9 | 95.6 | 15.4 | 30.8 | 27 | 262 | 19120 | 29 | low | standing | 0 |
| mobile-390x844 | corridor:south | 16.9 | 8.6 | 59.9 | 66.6 | 116.7 | 116.7 | 116.7 | 30.5 | 7.4 | 22.2 | 28 | 119 | 9168 | 37 | low | standing | 0 |
| mobile-390x844 | corridor:move-look | 3.7 | 0.7 | 293.7 | 183.3 | 1516.6 | 1516.6 | 1516.6 | 468.4 | 12.5 | 12.5 | 9 | 392 | 29618 | 60 | low | standing | 0 |
| mobile-390x844 | door:open-animation | 6.2 | 1.4 | 186.1 | 83.4 | 699.9 | 699.9 | 699.9 | 239.3 | 16.7 | 33.3 | 7 | 197 | 61246 | 81 | low | standing | 0 |
| mobile-390x844 | door:close-animation | 2.9 | 1.9 | 391.7 | 516.6 | 516.6 | 516.6 | 516.6 | 124.9 | 0 | 0 | 3 | 196 | 61030 | 81 | low | standing | 0 |
| mobile-390x844 | controls:left-hand | 5.9 | 2.5 | 187 | 249.9 | 400 | 400 | 400 | 148.2 | 22.2 | 22.2 | 10 | 523 | 44408 | 72 | low | standing | 0 |
| mobile-390x844 | controls:right-hand | 5.6 | 2.6 | 190 | 200 | 383.3 | 383.3 | 383.3 | 85 | 0 | 10 | 11 | 523 | 44408 | 72 | low | standing | 0 |
| mobile-390x844 | enter:child-adolescent | 1.7 | 1 | 1050 | 1050 | 1050 | 1050 | 1050 | 0 | 0 | 0 | 2 | 241 | 69470 | 83 | low | standing | 0 |
| mobile-390x844 | room:child-adolescent | 3.1 | 1.4 | 221.4 | 16.7 | 733.4 | 733.4 | 733.4 | 261.1 | 42.9 | 57.1 | 8 | 241 | 69470 | 83 | low | standing | 0 |
| mobile-390x844 | seated:child-adolescent | 4.4 | 3.8 | 227.1 | 216.8 | 266.6 | 266.6 | 266.6 | 20.3 | 0 | 0 | 9 | 84 | 35368 | 83 | low | seated | 0 |
| mobile-390x844 | leave:child-adolescent | 3.8 | 2.2 | 241.6 | 266.6 | 450 | 450 | 450 | 153.9 | 25 | 25 | 5 | 383 | 27914 | 80 | low | standing | 0 |
| mobile-390x844 | enter:clinical-psychology | 1.6 | 0.9 | 1100 | 1100 | 1100 | 1100 | 1100 | 0 | 0 | 0 | 2 | 145 | 29350 | 85 | low | standing | 0 |
| mobile-390x844 | room:clinical-psychology | 5 | 2.2 | 213.9 | 233.3 | 450 | 450 | 450 | 104.7 | 0 | 16.7 | 13 | 145 | 29350 | 85 | low | standing | 0 |
| mobile-390x844 | seated:clinical-psychology | 4.7 | 1.8 | 214.8 | 200 | 550 | 550 | 550 | 163.6 | 11.1 | 11.1 | 10 | 87 | 21744 | 85 | low | seated | 0 |
| mobile-390x844 | leave:clinical-psychology | 5.8 | 4.3 | 177.8 | 200.1 | 233.4 | 233.4 | 233.4 | 74.4 | 16.7 | 16.7 | 7 | 262 | 19120 | 82 | low | standing | 0 |
| mobile-390x844 | enter:individual-therapy | 1.8 | 1.2 | 338.9 | 166.6 | 833.3 | 833.3 | 833.3 | 354.9 | 33.3 | 33.3 | 4 | 150 | 33032 | 89 | low | standing | 0 |
| mobile-390x844 | room:individual-therapy | 4.5 | 2.2 | 231.8 | 233.3 | 449.9 | 449.9 | 449.9 | 92.8 | 9.1 | 9.1 | 12 | 150 | 33032 | 89 | low | standing | 0 |
| mobile-390x844 | seated:individual-therapy | 4.8 | 2.5 | 209.3 | 216.6 | 400 | 400 | 400 | 91.3 | 11.1 | 11.1 | 10 | 77 | 21184 | 89 | low | seated | 0 |
| mobile-390x844 | leave:individual-therapy | 4.8 | 2.5 | 213.3 | 216.6 | 400 | 400 | 400 | 121.3 | 20 | 20 | 6 | 152 | 10744 | 86 | low | standing | 0 |
| mobile-390x844 | enter:couples-family | 2.6 | 1.3 | 516.6 | 600 | 783.3 | 783.3 | 783.3 | 258.6 | 0 | 0 | 4 | 155 | 34436 | 89 | low | standing | 0 |
| mobile-390x844 | room:couples-family | 3.9 | 3.3 | 253.7 | 283.4 | 300 | 300 | 300 | 63.7 | 0 | 0 | 10 | 155 | 34436 | 89 | low | standing | 0 |
| mobile-390x844 | seated:couples-family | 5 | 2.7 | 210 | 199.9 | 366.7 | 366.7 | 366.7 | 53.3 | 0 | 0 | 11 | 98 | 21330 | 89 | low | seated | 0 |
| mobile-390x844 | leave:couples-family | 5.1 | 2.6 | 206.7 | 216.7 | 383.3 | 383.3 | 383.3 | 106.8 | 0 | 0 | 6 | 38 | 1076 | 86 | low | standing | 0 |
| mobile-390x844 | enter:sex-therapy | 1.7 | 1 | 1033.3 | 1033.3 | 1033.3 | 1033.3 | 1033.3 | 0 | 0 | 0 | 2 | 141 | 30384 | 92 | low | standing | 0 |
| mobile-390x844 | room:sex-therapy | 4.4 | 1.1 | 242.4 | 233.3 | 916.6 | 916.6 | 916.6 | 233.2 | 9.1 | 9.1 | 12 | 141 | 30384 | 92 | low | standing | 0 |
| mobile-390x844 | seated:sex-therapy | 4.2 | 2.1 | 247.9 | 266.6 | 466.7 | 466.7 | 466.7 | 124.3 | 12.5 | 12.5 | 9 | 185 | 30808 | 93 | low | seated | 0 |
| mobile-390x844 | leave:sex-therapy | 6.8 | 3.5 | 157.1 | 166.7 | 283.4 | 283.4 | 283.4 | 93.8 | 0 | 14.3 | 8 | 383 | 27914 | 90 | low | standing | 0 |
| mobile-390x844 | enter:anxiety-stress | 2 | 1.1 | 949.9 | 949.9 | 949.9 | 949.9 | 949.9 | 0 | 0 | 0 | 2 | 126 | 28762 | 94 | low | standing | 0 |
| mobile-390x844 | room:anxiety-stress | 4.6 | 1.8 | 197 | 166.6 | 566.7 | 566.7 | 566.7 | 183 | 27.3 | 27.3 | 12 | 126 | 28762 | 94 | low | standing | 0 |
| mobile-390x844 | seated:anxiety-stress | 5 | 2.5 | 198.5 | 199.9 | 399.9 | 399.9 | 399.9 | 71.9 | 0 | 0 | 12 | 93 | 22492 | 94 | low | seated | 0 |
| mobile-390x844 | leave:anxiety-stress | 4.8 | 2.5 | 245.8 | 216.6 | 399.9 | 399.9 | 399.9 | 90 | 0 | 0 | 5 | 262 | 19120 | 91 | low | standing | 0 |
| mobile-390x844 | enter:trauma-grief | 1.6 | 0.9 | 1166.7 | 1166.7 | 1166.7 | 1166.7 | 1166.7 | 0 | 0 | 0 | 2 | 137 | 31602 | 96 | low | standing | 0 |
| mobile-390x844 | room:trauma-grief | 5 | 1.9 | 200 | 250 | 516.6 | 516.6 | 516.6 | 143.4 | 16.7 | 25 | 13 | 137 | 31602 | 96 | low | standing | 0 |
| mobile-390x844 | seated:trauma-grief | 5.4 | 2.7 | 186.7 | 183.3 | 366.7 | 366.7 | 366.7 | 79.5 | 0 | 10 | 11 | 104 | 25366 | 98 | low | seated | 0 |
| mobile-390x844 | leave:trauma-grief | 5.6 | 4.6 | 203.3 | 200 | 216.7 | 216.7 | 216.7 | 12.5 | 0 | 0 | 6 | 152 | 10744 | 95 | low | standing | 0 |
| mobile-390x844 | enter:addiction | 2.5 | 0.9 | 487.5 | 666.7 | 1066.6 | 1066.6 | 1066.6 | 409.8 | 25 | 25 | 5 | 119 | 25254 | 98 | low | standing | 0 |
| mobile-390x844 | room:addiction | 4.1 | 2.1 | 263 | 233.3 | 466.7 | 466.7 | 466.7 | 72.4 | 0 | 0 | 10 | 119 | 25254 | 98 | low | standing | 0 |
| mobile-390x844 | seated:addiction | 4.4 | 4.3 | 229.2 | 233.3 | 233.4 | 233.4 | 233.4 | 7.2 | 0 | 0 | 9 | 82 | 22074 | 98 | low | seated | 0 |
| mobile-390x844 | leave:addiction | 4.8 | 2.1 | 229.2 | 216.7 | 483.3 | 483.3 | 483.3 | 166.4 | 25 | 25 | 5 | 38 | 1076 | 95 | low | standing | 0 |
| desktop-1280x800 | lobby | 0.7 | 0.2 | 2066.6 | 4116.6 | 4116.6 | 4116.6 | 4116.6 | 2050 | 50 | 50 | 3 | 558 | 47656 | 31 | high | standing | 0 |
| desktop-1280x800 | lobby:rotate-look | 1.5 | 0.5 | 516.7 | 33.3 | 1999.9 | 1999.9 | 1999.9 | 756.5 | 33.3 | 50 | 7 | 550 | 47212 | 31 | balanced | standing | 0 |
| desktop-1280x800 | corridor:north | 3.5 | 1.4 | 330.5 | 300 | 733.3 | 733.3 | 733.3 | 273.9 | 0 | 0 | 7 | 538 | 55414 | 50 | low | standing | 0 |
| desktop-1280x800 | corridor:middle | 4.5 | 1.7 | 234.8 | 300 | 583.3 | 583.3 | 583.3 | 163.8 | 9.1 | 9.1 | 12 | 369 | 29244 | 50 | low | standing | 0 |
| desktop-1280x800 | corridor:south | 3.5 | 0.9 | 343.3 | 33.3 | 1116.6 | 1116.6 | 1116.6 | 434.4 | 40 | 40 | 6 | 185 | 20260 | 61 | low | standing | 0 |
| desktop-1280x800 | corridor:move-look | 0.4 | 0.2 | 4433.1 | 4433.1 | 4433.1 | 4433.1 | 4433.1 | 0 | 0 | 0 | 2 | 798 | 117112 | 83 | low | standing | 0 |
| desktop-1280x800 | door:open-animation | 0.8 | 0.5 | 1966.5 | 1966.5 | 1966.5 | 1966.5 | 1966.5 | 0 | 0 | 0 | 2 | 550 | 84134 | 88 | low | standing | 0 |
| desktop-1280x800 | door:close-animation | 3.4 | 1 | 366.6 | 66.7 | 1016.5 | 1016.5 | 1016.5 | 460 | 33.3 | 33.3 | 4 | 550 | 84134 | 88 | low | standing | 0 |
| desktop-1280x800 | enter:child-adolescent | 0.2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 466 | 93114 | 88 | low | standing | 0 |
| desktop-1280x800 | room:child-adolescent | 4.2 | 1.2 | 256.9 | 216.7 | 866.7 | 866.7 | 866.7 | 250.5 | 8.3 | 25 | 13 | 466 | 93114 | 88 | low | standing | 0 |
| desktop-1280x800 | seated:child-adolescent | 0.7 | 0.2 | 1794.3 | 649.9 | 4116.5 | 4116.5 | 4116.5 | 1642.1 | 0 | 0 | 4 | 135 | 39428 | 88 | low | seated | 0 |
| desktop-1280x800 | leave:child-adolescent | 2.5 | 1.5 | 433.3 | 633.3 | 650 | 650 | 650 | 294.7 | 33.3 | 33.3 | 4 | 506 | 48418 | 85 | low | standing | 0 |
| desktop-1280x800 | enter:clinical-psychology | 0.5 | 0.3 | 3833.2 | 3833.2 | 3833.2 | 3833.2 | 3833.2 | 0 | 0 | 0 | 2 | 192 | 34504 | 93 | low | standing | 0 |
| desktop-1280x800 | room:clinical-psychology | 2.7 | 1 | 400 | 583.3 | 983.2 | 983.2 | 983.2 | 362.6 | 16.7 | 16.7 | 7 | 192 | 34504 | 90 | low | standing | 0 |
| desktop-1280x800 | seated:clinical-psychology | 1.6 | 0.8 | 633.3 | 600 | 1283.3 | 1283.3 | 1283.3 | 517.6 | 33.3 | 33.3 | 4 | 129 | 27854 | 90 | low | seated | 0 |
| desktop-1280x800 | leave:clinical-psychology | 1.6 | 0.9 | 875 | 1133.3 | 1133.3 | 1133.3 | 1133.3 | 258.3 | 0 | 0 | 3 | 369 | 29244 | 87 | low | standing | 0 |
| desktop-1280x800 | enter:individual-therapy | 0.4 | 0.2 | 4033 | 4033 | 4033 | 4033 | 4033 | 0 | 0 | 0 | 2 | 192 | 39186 | 95 | low | standing | 0 |
| desktop-1280x800 | room:individual-therapy | 2.8 | 1.1 | 383.3 | 233.4 | 900 | 900 | 900 | 326.7 | 0 | 14.3 | 8 | 192 | 39186 | 95 | low | standing | 0 |
| desktop-1280x800 | seated:individual-therapy | 1.3 | 0.9 | 794.4 | 633.3 | 1166.6 | 1166.6 | 1166.6 | 264 | 0 | 0 | 4 | 117 | 24584 | 95 | low | seated | 0 |
| desktop-1280x800 | leave:individual-therapy | 1.5 | 0.8 | 1183.3 | 1183.3 | 1183.3 | 1183.3 | 1183.3 | 0 | 0 | 0 | 2 | 257 | 21564 | 92 | low | standing | 0 |
| desktop-1280x800 | enter:couples-family | 0.8 | 0.3 | 1808.3 | 2983.3 | 2983.3 | 2983.3 | 2983.3 | 1175.1 | 0 | 0 | 3 | 192 | 36196 | 95 | low | standing | 0 |
| desktop-1280x800 | room:couples-family | 2.5 | 1.4 | 436.6 | 633.2 | 733.4 | 733.4 | 733.4 | 317.7 | 0 | 0 | 6 | 192 | 36196 | 95 | low | standing | 0 |
| desktop-1280x800 | seated:couples-family | 1.7 | 1.6 | 605.5 | 599.9 | 633.3 | 633.3 | 633.3 | 20.8 | 0 | 0 | 4 | 157 | 31162 | 95 | low | seated | 0 |
| desktop-1280x800 | leave:couples-family | 1.5 | 0.9 | 899.9 | 1149.9 | 1149.9 | 1149.9 | 1149.9 | 249.9 | 0 | 0 | 3 | 141 | 9862 | 92 | low | standing | 0 |
| desktop-1280x800 | enter:sex-therapy | 0.6 | 0.3 | 3383.2 | 3383.2 | 3383.2 | 3383.2 | 3383.2 | 0 | 0 | 0 | 2 | 191 | 37486 | 98 | low | standing | 0 |
| desktop-1280x800 | room:sex-therapy | 3.7 | 1.1 | 291.7 | 166.7 | 933.3 | 933.3 | 933.3 | 321.8 | 0 | 20 | 11 | 191 | 37486 | 98 | low | standing | 0 |
| desktop-1280x800 | seated:sex-therapy | 2 | 1.3 | 500 | 716.7 | 749.9 | 749.9 | 749.9 | 330.3 | 0 | 33.3 | 4 | 339 | 47828 | 98 | low | seated | 0 |
| desktop-1280x800 | leave:sex-therapy | 1.9 | 1.3 | 783.4 | 783.4 | 783.4 | 783.4 | 783.4 | 0 | 0 | 0 | 2 | 537 | 44910 | 95 | low | standing | 0 |
| desktop-1280x800 | enter:anxiety-stress | 0.5 | 0.3 | 3566.5 | 3566.5 | 3566.5 | 3566.5 | 3566.5 | 0 | 0 | 0 | 2 | 184 | 36456 | 99 | low | standing | 0 |
| desktop-1280x800 | room:anxiety-stress | 3.3 | 0.9 | 347.6 | 166.7 | 1116.6 | 1116.6 | 1116.6 | 376.6 | 14.3 | 14.3 | 8 | 184 | 36456 | 99 | low | standing | 0 |
| desktop-1280x800 | seated:anxiety-stress | 1.3 | 0.9 | 583.3 | 1099.9 | 1099.9 | 1099.9 | 1099.9 | 516.6 | 0 | 0 | 3 | 129 | 30116 | 99 | low | seated | 0 |
| desktop-1280x800 | leave:anxiety-stress | 1.9 | 1.5 | 674.9 | 683.3 | 683.3 | 683.3 | 683.3 | 8.3 | 0 | 0 | 3 | 369 | 29244 | 96 | low | standing | 0 |
| desktop-1280x800 | enter:trauma-grief | 0.4 | 0.3 | 3849.9 | 3849.9 | 3849.9 | 3849.9 | 3849.9 | 0 | 0 | 0 | 2 | 201 | 42058 | 103 | low | standing | 0 |
| desktop-1280x800 | room:trauma-grief | 2 | 0.8 | 587.5 | 716.6 | 1183.3 | 1183.3 | 1183.3 | 398.3 | 0 | 0 | 5 | 201 | 42058 | 103 | low | standing | 0 |
| desktop-1280x800 | seated:trauma-grief | 1.2 | 0.8 | 683.3 | 1333.2 | 1333.2 | 1333.2 | 1333.2 | 649.9 | 0 | 0 | 3 | 153 | 33508 | 103 | low | seated | 0 |
| desktop-1280x800 | leave:trauma-grief | 1.8 | 1.5 | 666.7 | 666.7 | 666.7 | 666.7 | 666.7 | 0 | 0 | 0 | 2 | 279 | 21588 | 100 | low | standing | 0 |
| desktop-1280x800 | enter:addiction | 0.6 | 0.3 | 3049.8 | 3049.8 | 3049.8 | 3049.8 | 3049.8 | 0 | 0 | 0 | 2 | 198 | 43800 | 104 | low | standing | 0 |
| desktop-1280x800 | room:addiction | 3.6 | 1.5 | 305 | 200 | 683.3 | 683.3 | 683.3 | 275.9 | 10 | 20 | 11 | 198 | 43800 | 104 | low | standing | 0 |
| desktop-1280x800 | seated:addiction | 1.6 | 1.6 | 622.2 | 633.2 | 633.4 | 633.4 | 633.4 | 15.7 | 0 | 0 | 4 | 141 | 35440 | 104 | low | seated | 0 |
| desktop-1280x800 | leave:addiction | 1.4 | 0.7 | 1350 | 1350 | 1350 | 1350 | 1350 | 0 | 0 | 0 | 2 | 141 | 9862 | 101 | low | standing | 0 |

## Initial loading
- mobile-390x844: 6751 ms
- desktop-1280x800: 6793 ms
