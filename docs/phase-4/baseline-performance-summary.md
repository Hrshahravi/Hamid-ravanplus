# Clinic performance measurement summary

Measured: 2026-12-29T10:04:37.370Z
Environment: GitHub Actions Chromium, headless, software WebGL (SwiftShader) unless a row reports another renderer
Physical device: no (SwiftShader/headless is not physical mobile GPU certification)

| Viewport | Scenario | FPS | 1% low FPS | Avg ms | p50 ms | p95 ms | p99 ms | Max ms | Std dev ms | <=16.7ms % | <=33.3ms % | Frames | Calls | Triangles | Textures | Profile | Seat phase | Errors |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| mobile-390x844 | lobby | 2.2 | 0.6 | 433.3 | 316.6 | 1716.6 | 1716.6 | 1716.6 | 518 | 0 | 0 | 9 | 729 | 50004 | 26 | balanced | standing | 0 |
| mobile-390x844 | lobby:rotate-look | 4.7 | 1.7 | 231.7 | 283.4 | 583.2 | 583.2 | 583.2 | 200.7 | 40 | 40 | 11 | 728 | 50904 | 26 | low | standing | 0 |
| mobile-390x844 | corridor:north | 6.7 | 2.1 | 163.3 | 183.3 | 483.2 | 483.2 | 483.2 | 147.3 | 10 | 30 | 11 | 665 | 46478 | 28 | low | standing | 0 |
| mobile-390x844 | corridor:middle | 5.3 | 2.9 | 191.7 | 183.3 | 350 | 350 | 350 | 80.6 | 0 | 8.3 | 13 | 358 | 23082 | 28 | low | standing | 0 |
| mobile-390x844 | corridor:south | 8.4 | 4 | 119.2 | 116.7 | 250 | 250 | 250 | 55.4 | 0 | 15.4 | 14 | 155 | 8676 | 34 | low | standing | 0 |
| mobile-390x844 | corridor:move-look | 1.6 | 0.4 | 805.5 | 100 | 2300 | 2300 | 2300 | 1057.3 | 33.3 | 33.3 | 4 | 615 | 41990 | 52 | low | standing | 0 |
| mobile-390x844 | door:open-animation | 5.9 | 2.7 | 160 | 83.3 | 366.7 | 366.7 | 366.7 | 144.8 | 0 | 40 | 6 | 324 | 41290 | 72 | low | standing | 0 |
| mobile-390x844 | door:close-animation | 4.6 | 1.9 | 266.7 | 266.7 | 533.3 | 533.3 | 533.3 | 182.9 | 0 | 25 | 5 | 323 | 41074 | 72 | low | standing | 0 |
| mobile-390x844 | controls:left-hand | 5.4 | 1.6 | 204.2 | 216.6 | 633.3 | 633.3 | 633.3 | 185.5 | 12.5 | 12.5 | 9 | 729 | 50004 | 63 | low | standing | 0 |
| mobile-390x844 | controls:right-hand | 5.4 | 2.4 | 196.7 | 216.6 | 416.7 | 416.7 | 416.7 | 105.1 | 0 | 10 | 11 | 729 | 50004 | 63 | low | standing | 0 |
| mobile-390x844 | enter:child-adolescent | 0.6 | 0.7 | 1466.6 | 1466.6 | 1466.6 | 1466.6 | 1466.6 | 0 | 0 | 0 | 2 | 451 | 59318 | 77 | low | standing | 0 |
| mobile-390x844 | room:child-adolescent | 3 | 2 | 350 | 466.7 | 499.9 | 499.9 | 499.9 | 205.8 | 14.3 | 14.3 | 8 | 451 | 59318 | 74 | low | standing | 0 |
| mobile-390x844 | seated:child-adolescent | 3.8 | 3.2 | 259.5 | 299.9 | 316.7 | 316.7 | 316.7 | 92.9 | 0 | 0 | 8 | 141 | 19508 | 74 | low | seated | 0 |
| mobile-390x844 | leave:child-adolescent | 1.9 | 1.5 | 666.6 | 666.6 | 666.6 | 666.6 | 666.6 | 0 | 0 | 0 | 2 | 551 | 35392 | 74 | low | standing | 0 |
| mobile-390x844 | enter:clinical-psychology | 1.6 | 0.9 | 1150 | 1150 | 1150 | 1150 | 1150 | 0 | 0 | 0 | 2 | 173 | 21104 | 76 | low | standing | 0 |
| mobile-390x844 | room:clinical-psychology | 5.2 | 1.3 | 203.6 | 250 | 750 | 750 | 750 | 222.8 | 35.7 | 42.9 | 15 | 173 | 21104 | 76 | low | standing | 0 |
| mobile-390x844 | seated:clinical-psychology | 4.5 | 2.5 | 238.9 | 250 | 400 | 400 | 400 | 100 | 11.1 | 11.1 | 10 | 110 | 16760 | 76 | low | seated | 0 |
| mobile-390x844 | leave:clinical-psychology | 2.5 | 2 | 391.7 | 500 | 500 | 500 | 500 | 108.3 | 0 | 0 | 3 | 360 | 23106 | 73 | low | standing | 0 |
| mobile-390x844 | enter:individual-therapy | 1.6 | 0.8 | 1199.9 | 1199.9 | 1199.9 | 1199.9 | 1199.9 | 0 | 0 | 0 | 2 | 189 | 23882 | 80 | low | standing | 0 |
| mobile-390x844 | room:individual-therapy | 4.1 | 2.1 | 226.7 | 249.9 | 483.3 | 483.3 | 483.3 | 145.9 | 0 | 10 | 11 | 189 | 23882 | 80 | low | standing | 0 |
| mobile-390x844 | seated:individual-therapy | 4.1 | 2.1 | 252.1 | 233.3 | 483.4 | 483.4 | 483.4 | 155.4 | 12.5 | 12.5 | 9 | 108 | 16736 | 80 | low | seated | 0 |
| mobile-390x844 | leave:individual-therapy | 4.3 | 3.8 | 191.6 | 250 | 266.6 | 266.6 | 266.6 | 69.2 | 0 | 0 | 5 | 197 | 10754 | 77 | low | standing | 0 |
| mobile-390x844 | enter:couples-family | 1.6 | 0.9 | 644.4 | 766.6 | 1150 | 1150 | 1150 | 470.7 | 0 | 33.3 | 4 | 188 | 24570 | 80 | low | standing | 0 |
| mobile-390x844 | room:couples-family | 3.9 | 1.6 | 274.1 | 299.9 | 616.6 | 616.6 | 616.6 | 208.6 | 11.1 | 22.2 | 10 | 188 | 24570 | 80 | low | standing | 0 |
| mobile-390x844 | seated:couples-family | 4.2 | 2.3 | 241.7 | 216.7 | 433.4 | 433.4 | 433.4 | 116.7 | 0 | 0 | 9 | 116 | 17212 | 80 | low | seated | 0 |
| mobile-390x844 | leave:couples-family | 4.4 | 1.8 | 258.3 | 233.3 | 550 | 550 | 550 | 185.8 | 0 | 0 | 5 | 58 | 1146 | 77 | low | standing | 0 |
| mobile-390x844 | enter:sex-therapy | 1.6 | 0.9 | 1066.7 | 1066.7 | 1066.7 | 1066.7 | 1066.7 | 0 | 0 | 0 | 2 | 179 | 19282 | 83 | low | standing | 0 |
| mobile-390x844 | room:sex-therapy | 5.3 | 2.1 | 194.9 | 233.4 | 483.3 | 483.3 | 483.3 | 122.5 | 15.4 | 15.4 | 14 | 179 | 19282 | 83 | low | standing | 0 |
| mobile-390x844 | seated:sex-therapy | 3.9 | 3.2 | 240.5 | 300 | 316.7 | 316.7 | 316.7 | 102.7 | 0 | 14.3 | 8 | 269 | 28144 | 84 | low | seated | 0 |
| mobile-390x844 | leave:sex-therapy | 6.3 | 3.8 | 166.6 | 183.3 | 266.6 | 266.6 | 266.6 | 74.5 | 16.7 | 16.7 | 7 | 554 | 35428 | 81 | low | standing | 0 |
| mobile-390x844 | enter:anxiety-stress | 1.6 | 1 | 1016.7 | 1016.7 | 1016.7 | 1016.7 | 1016.7 | 0 | 0 | 0 | 2 | 226 | 23860 | 85 | low | standing | 0 |
| mobile-390x844 | room:anxiety-stress | 4.5 | 2.1 | 240.9 | 283.3 | 466.6 | 466.6 | 466.6 | 116.4 | 9.1 | 9.1 | 12 | 226 | 23860 | 85 | low | standing | 0 |
| mobile-390x844 | seated:anxiety-stress | 4.4 | 2.3 | 225 | 233.3 | 433.3 | 433.3 | 433.3 | 147.4 | 25 | 25 | 9 | 137 | 16008 | 85 | low | seated | 0 |
| mobile-390x844 | leave:anxiety-stress | 6.4 | 4.3 | 155.5 | 216.7 | 233.3 | 233.3 | 233.3 | 92.6 | 16.7 | 33.3 | 7 | 360 | 23106 | 82 | low | standing | 0 |
| mobile-390x844 | enter:trauma-grief | 1.6 | 1 | 644.4 | 866.6 | 1049.9 | 1049.9 | 1049.9 | 450.1 | 33.3 | 33.3 | 4 | 176 | 22860 | 87 | low | standing | 0 |
| mobile-390x844 | room:trauma-grief | 3.3 | 1.8 | 323.8 | 283.3 | 566.6 | 566.6 | 566.6 | 219.7 | 14.3 | 14.3 | 8 | 176 | 22860 | 87 | low | standing | 0 |
| mobile-390x844 | seated:trauma-grief | 4.7 | 2.4 | 213 | 200 | 416.6 | 416.6 | 416.6 | 91.2 | 0 | 0 | 10 | 138 | 17890 | 88 | low | seated | 0 |
| mobile-390x844 | leave:trauma-grief | 4.6 | 4 | 225 | 233.3 | 250 | 250 | 250 | 18.6 | 0 | 0 | 5 | 197 | 10754 | 85 | low | standing | 0 |
| mobile-390x844 | enter:addiction | 1.4 | 1.2 | 541.7 | 833.3 | 833.3 | 833.3 | 833.3 | 291.7 | 0 | 0 | 3 | 198 | 22218 | 88 | low | standing | 0 |
| mobile-390x844 | room:addiction | 3.8 | 2.6 | 272.2 | 266.7 | 383.3 | 383.3 | 383.3 | 58.8 | 0 | 0 | 10 | 198 | 22218 | 88 | low | standing | 0 |
| mobile-390x844 | seated:addiction | 3.8 | 3.5 | 235.7 | 266.6 | 283.3 | 283.3 | 283.3 | 69.8 | 0 | 0 | 8 | 133 | 17632 | 88 | low | seated | 0 |
| mobile-390x844 | leave:addiction | 3.9 | 2 | 254.1 | 250 | 500 | 500 | 500 | 170.9 | 25 | 25 | 5 | 58 | 1146 | 85 | low | standing | 0 |
| desktop-1280x800 | lobby | 0.5 | 0.6 | 1133.3 | 1516.6 | 1800 | 1800 | 1800 | 751.5 | 0 | 0 | 4 | 774 | 54600 | 29 | high | standing | 0 |
| desktop-1280x800 | lobby:rotate-look | 0.8 | 0.4 | 2616.6 | 2616.6 | 2616.6 | 2616.6 | 2616.6 | 0 | 0 | 0 | 2 | 774 | 54600 | 29 | high | standing | 0 |
| desktop-1280x800 | corridor:north | 0.6 | 0.3 | 3099.9 | 3099.9 | 3099.9 | 3099.9 | 3099.9 | 0 | 0 | 0 | 2 | 788 | 57404 | 44 | balanced | standing | 0 |
| desktop-1280x800 | corridor:middle | 3.1 | 1.1 | 359.2 | 83.4 | 883.3 | 883.3 | 883.3 | 340.2 | 0 | 0 | 10 | 488 | 33026 | 44 | low | standing | 0 |
| desktop-1280x800 | corridor:south | 4.1 | 1.6 | 270.8 | 166.7 | 633.4 | 633.4 | 633.4 | 271.4 | 12.5 | 12.5 | 9 | 276 | 16148 | 53 | low | standing | 0 |
| desktop-1280x800 | corridor:move-look | 0.4 | 0.2 | 5083.3 | 5083.3 | 5083.3 | 5083.3 | 5083.3 | 0 | 0 | 0 | 2 | 768 | 54216 | 73 | low | standing | 0 |
| desktop-1280x800 | door:open-animation | 2.8 | 1.1 | 400 | 316.7 | 916.6 | 916.6 | 916.6 | 314.2 | 0 | 0 | 5 | 559 | 77116 | 77 | low | standing | 0 |
| desktop-1280x800 | door:close-animation | 2.7 | 0.9 | 550 | 1083.3 | 1083.3 | 1083.3 | 1083.3 | 533.4 | 50 | 50 | 3 | 559 | 77116 | 77 | low | standing | 0 |
| desktop-1280x800 | enter:child-adolescent | 0.3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 771 | 87726 | 77 | low | standing | 0 |
| desktop-1280x800 | room:child-adolescent | 3.2 | 0.7 | 346.3 | 49.9 | 1533.3 | 1533.3 | 1533.3 | 570.9 | 11.1 | 22.2 | 10 | 771 | 87726 | 77 | low | standing | 0 |
| desktop-1280x800 | seated:child-adolescent | 0.9 | 1.2 | 866.6 | 866.6 | 866.6 | 866.6 | 866.6 | 0 | 0 | 0 | 2 | 200 | 24682 | 77 | low | seated | 0 |
| desktop-1280x800 | leave:child-adolescent | 0.5 | 0.2 | 2749.9 | 5366.5 | 5366.5 | 5366.5 | 5366.5 | 2616.6 | 0 | 0 | 3 | 726 | 52112 | 74 | low | standing | 0 |
| desktop-1280x800 | enter:clinical-psychology | 0.4 | 0.2 | 4349.9 | 4349.9 | 4349.9 | 4349.9 | 4349.9 | 0 | 0 | 0 | 2 | 234 | 24804 | 79 | low | standing | 0 |
| desktop-1280x800 | room:clinical-psychology | 3.2 | 0.8 | 345.8 | 249.9 | 1300 | 1300 | 1300 | 429.1 | 12.5 | 25 | 9 | 234 | 24804 | 79 | low | standing | 0 |
| desktop-1280x800 | seated:clinical-psychology | 0.8 | 0.8 | 1299.9 | 1299.9 | 1299.9 | 1299.9 | 1299.9 | 0 | 0 | 0 | 2 | 144 | 17506 | 79 | low | seated | 0 |
| desktop-1280x800 | leave:clinical-psychology | 0.9 | 0.5 | 1949.9 | 1949.9 | 1949.9 | 1949.9 | 1949.9 | 0 | 0 | 0 | 2 | 488 | 33026 | 79 | low | standing | 0 |
| desktop-1280x800 | enter:individual-therapy | 0.4 | 0.2 | 4849.8 | 4849.8 | 4849.8 | 4849.8 | 4849.8 | 0 | 0 | 0 | 2 | 252 | 29594 | 84 | low | standing | 0 |
| desktop-1280x800 | room:individual-therapy | 4.2 | 1.2 | 261.7 | 66.7 | 849.9 | 849.9 | 849.9 | 326.6 | 10 | 20 | 11 | 252 | 29594 | 84 | low | standing | 0 |
| desktop-1280x800 | seated:individual-therapy | 1.5 | 0.8 | 674.9 | 1216.5 | 1216.5 | 1216.5 | 1216.5 | 541.6 | 0 | 0 | 3 | 142 | 17722 | 84 | low | seated | 0 |
| desktop-1280x800 | leave:individual-therapy | 2 | 1.5 | 683.3 | 683.4 | 683.4 | 683.4 | 683.4 | 0.1 | 0 | 0 | 3 | 344 | 21358 | 81 | low | standing | 0 |
| desktop-1280x800 | enter:couples-family | 0.2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 240 | 26248 | 84 | low | standing | 0 |
| desktop-1280x800 | room:couples-family | 2.2 | 1.3 | 480 | 766.7 | 799.9 | 799.9 | 799.9 | 365.1 | 20 | 20 | 6 | 240 | 26248 | 84 | low | standing | 0 |
| desktop-1280x800 | seated:couples-family | 1 | 1.4 | 699.9 | 699.9 | 699.9 | 699.9 | 699.9 | 0 | 0 | 0 | 2 | 167 | 20398 | 84 | low | seated | 0 |
| desktop-1280x800 | leave:couples-family | 2 | 1.3 | 708.3 | 766.6 | 766.6 | 766.6 | 766.6 | 58.3 | 0 | 0 | 3 | 201 | 9440 | 81 | low | standing | 0 |
| desktop-1280x800 | enter:sex-therapy | 1.7 | 0.5 | 794.4 | 150 | 2100 | 2100 | 2100 | 923.2 | 0 | 0 | 4 | 253 | 26370 | 87 | low | standing | 0 |
| desktop-1280x800 | room:sex-therapy | 2.2 | 1.4 | 440 | 700 | 733.3 | 733.3 | 733.3 | 339 | 0 | 40 | 6 | 253 | 26370 | 87 | low | standing | 0 |
| desktop-1280x800 | seated:sex-therapy | 1.1 | 1.1 | 891.6 | 900 | 900 | 900 | 900 | 8.4 | 0 | 0 | 3 | 481 | 45088 | 87 | low | seated | 0 |
| desktop-1280x800 | leave:sex-therapy | 0.8 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 665 | 47194 | 87 | low | standing | 0 |
| desktop-1280x800 | enter:anxiety-stress | 0.5 | 0.3 | 3866.5 | 3866.5 | 3866.5 | 3866.5 | 3866.5 | 0 | 0 | 0 | 2 | 279 | 28562 | 88 | low | standing | 0 |
| desktop-1280x800 | room:anxiety-stress | 2.8 | 0.8 | 393.7 | 183.3 | 1250 | 1250 | 1250 | 463.2 | 12.5 | 37.5 | 9 | 279 | 28562 | 88 | low | standing | 0 |
| desktop-1280x800 | seated:anxiety-stress | 1.7 | 1.3 | 533.3 | 766.6 | 800 | 800 | 800 | 353.8 | 0 | 0 | 4 | 198 | 19340 | 88 | low | seated | 0 |
| desktop-1280x800 | leave:anxiety-stress | 2.6 | 2.3 | 416.7 | 433.4 | 433.4 | 433.4 | 433.4 | 16.7 | 0 | 0 | 3 | 488 | 33026 | 85 | low | standing | 0 |
| desktop-1280x800 | enter:trauma-grief | 0.2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 258 | 28544 | 91 | low | standing | 0 |
| desktop-1280x800 | room:trauma-grief | 2.5 | 1.1 | 473.3 | 416.6 | 949.9 | 949.9 | 949.9 | 354.8 | 20 | 20 | 6 | 258 | 28544 | 91 | low | standing | 0 |
| desktop-1280x800 | seated:trauma-grief | 1.2 | 0.7 | 1058.4 | 1366.7 | 1366.7 | 1366.7 | 1366.7 | 308.4 | 0 | 0 | 3 | 182 | 19898 | 91 | low | seated | 0 |
| desktop-1280x800 | leave:trauma-grief | 1.8 | 1.4 | 575 | 716.6 | 716.6 | 716.6 | 716.6 | 141.6 | 0 | 0 | 3 | 344 | 21358 | 88 | low | standing | 0 |
| desktop-1280x800 | enter:addiction | 0.3 | 0.2 | 4433.2 | 4433.2 | 4433.2 | 4433.2 | 4433.2 | 0 | 0 | 0 | 2 | 291 | 33804 | 94 | low | standing | 0 |
| desktop-1280x800 | room:addiction | 1.6 | 0.8 | 766.6 | 800 | 1283.3 | 1283.3 | 1283.3 | 390.3 | 0 | 0 | 5 | 291 | 33804 | 91 | low | standing | 0 |
| desktop-1280x800 | seated:addiction | 1.4 | 1.4 | 699.9 | 716.7 | 716.7 | 716.7 | 716.7 | 16.7 | 0 | 0 | 3 | 219 | 22116 | 91 | low | seated | 0 |
| desktop-1280x800 | leave:addiction | 1.8 | 1.4 | 725 | 733.3 | 733.3 | 733.3 | 733.3 | 8.3 | 0 | 0 | 3 | 201 | 9440 | 88 | low | standing | 0 |

## Initial loading
- mobile-390x844: 2909 ms
- desktop-1280x800: 3209 ms
