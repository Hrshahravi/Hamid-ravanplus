# Clinic performance measurement summary

Measured: 2027-01-01T21:14:43.629Z
Environment: GitHub Actions Chromium, headless, software WebGL (SwiftShader) unless a row reports another renderer
Physical device: no (SwiftShader/headless is not physical mobile GPU certification)

| Viewport | Scenario | FPS | 1% low FPS | Avg ms | p50 ms | p95 ms | p99 ms | Max ms | Std dev ms | <=16.7ms % | <=33.3ms % | Frames | Calls | Triangles | Textures | Profile | Seat phase | Errors |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| mobile-390x844 | lobby | 3 | 0.7 | 368.5 | 66.7 | 1483.3 | 1483.3 | 1483.3 | 467 | 33.3 | 44.4 | 10 | 523 | 44408 | 26 | balanced | standing | 0 |
| mobile-390x844 | lobby:rotate-look | 2.7 | 0.8 | 390 | 33.4 | 1283.3 | 1283.3 | 1283.3 | 495.8 | 20 | 40 | 6 | 520 | 43508 | 26 | low | standing | 0 |
| mobile-390x844 | corridor:north | 3.9 | 0.6 | 275.7 | 133.3 | 1650 | 1650 | 1650 | 448.7 | 9.1 | 36.4 | 12 | 483 | 39394 | 29 | low | standing | 0 |
| mobile-390x844 | corridor:middle | 5.2 | 1.9 | 206.4 | 183.3 | 533.3 | 533.3 | 533.3 | 168.8 | 7.7 | 23.1 | 14 | 262 | 19120 | 29 | low | standing | 0 |
| mobile-390x844 | corridor:south | 8.4 | 3 | 124.4 | 116.6 | 333.3 | 333.3 | 333.3 | 56.4 | 0 | 0 | 16 | 119 | 9168 | 37 | low | standing | 0 |
| mobile-390x844 | corridor:move-look | 2.3 | 0.6 | 526.7 | 300.1 | 1716.6 | 1716.6 | 1716.6 | 613.2 | 0 | 0 | 6 | 422 | 32202 | 60 | low | standing | 0 |
| mobile-390x844 | door:open-animation | 2 | 0.4 | 572.2 | 383.3 | 2516.6 | 2516.6 | 2516.6 | 882.3 | 0 | 0 | 7 | 206 | 99542 | 90 | low | standing | 0 |
| mobile-390x844 | door:close-animation | 3.8 | 1.8 | 344.4 | 466.7 | 549.9 | 549.9 | 549.9 | 234.3 | 33.3 | 33.3 | 4 | 206 | 99542 | 90 | low | standing | 0 |
| mobile-390x844 | controls:left-hand | 4 | 2.9 | 269.5 | 316.6 | 350 | 350 | 350 | 106.9 | 0 | 0 | 7 | 523 | 44408 | 72 | low | standing | 0 |
| mobile-390x844 | controls:right-hand | 3.7 | 3 | 213.9 | 299.9 | 333.4 | 333.4 | 333.4 | 114.4 | 0 | 16.7 | 7 | 523 | 44408 | 72 | low | standing | 0 |
| mobile-390x844 | enter:child-adolescent | 0.9 | 0.5 | 1999.9 | 1999.9 | 1999.9 | 1999.9 | 1999.9 | 0 | 0 | 0 | 2 | 468 | 104318 | 92 | low | standing | 0 |
| mobile-390x844 | room:child-adolescent | 4.1 | 1.5 | 262.1 | 49.9 | 683.4 | 683.4 | 683.4 | 300.8 | 18.2 | 27.3 | 12 | 250 | 107766 | 92 | low | standing | 0 |
| mobile-390x844 | seated:child-adolescent | 2.4 | 1 | 460 | 300 | 966.6 | 966.6 | 966.6 | 369.2 | 0 | 0 | 6 | 93 | 73664 | 92 | low | seated | 0 |
| mobile-390x844 | leave:child-adolescent | 2.5 | 2.2 | 441.7 | 449.9 | 449.9 | 449.9 | 449.9 | 8.3 | 0 | 0 | 3 | 383 | 27914 | 83 | low | standing | 0 |
| mobile-390x844 | enter:clinical-psychology | 1.1 | 0.6 | 1816.5 | 1816.5 | 1816.5 | 1816.5 | 1816.5 | 0 | 0 | 0 | 2 | 154 | 67646 | 94 | low | standing | 0 |
| mobile-390x844 | room:clinical-psychology | 3.2 | 2.1 | 319 | 399.9 | 483.2 | 483.2 | 483.2 | 169.8 | 0 | 0 | 8 | 154 | 67646 | 94 | low | standing | 0 |
| mobile-390x844 | seated:clinical-psychology | 2.5 | 2.4 | 410 | 416.6 | 416.7 | 416.7 | 416.7 | 8.1 | 0 | 0 | 6 | 96 | 60040 | 94 | low | seated | 0 |
| mobile-390x844 | leave:clinical-psychology | 3.3 | 2.4 | 388.9 | 383.3 | 416.7 | 416.7 | 416.7 | 20.8 | 0 | 0 | 4 | 262 | 19120 | 85 | low | standing | 0 |
| mobile-390x844 | enter:individual-therapy | 1.1 | 0.7 | 1449.8 | 1449.8 | 1449.8 | 1449.8 | 1449.8 | 0 | 0 | 0 | 2 | 159 | 71328 | 98 | low | standing | 0 |
| mobile-390x844 | room:individual-therapy | 3 | 2.4 | 309.5 | 416.6 | 416.7 | 416.7 | 416.7 | 150.1 | 0 | 0 | 8 | 159 | 71328 | 98 | low | standing | 0 |
| mobile-390x844 | seated:individual-therapy | 2.5 | 1.5 | 463.3 | 416.6 | 683.4 | 683.4 | 683.4 | 111.3 | 0 | 0 | 6 | 86 | 59480 | 98 | low | seated | 0 |
| mobile-390x844 | leave:individual-therapy | 2.6 | 2.4 | 400 | 416.7 | 416.7 | 416.7 | 416.7 | 16.7 | 0 | 0 | 3 | 152 | 10744 | 89 | low | standing | 0 |
| mobile-390x844 | enter:couples-family | 1.2 | 0.7 | 1533.3 | 1533.3 | 1533.3 | 1533.3 | 1533.3 | 0 | 0 | 0 | 2 | 164 | 72732 | 98 | low | standing | 0 |
| mobile-390x844 | room:couples-family | 4 | 1 | 268 | 83.3 | 1000 | 1000 | 1000 | 309.8 | 33.3 | 33.3 | 13 | 164 | 72732 | 98 | low | standing | 0 |
| mobile-390x844 | seated:couples-family | 2.7 | 2.5 | 363.3 | 350 | 400 | 400 | 400 | 19.5 | 0 | 0 | 6 | 107 | 59626 | 98 | low | seated | 0 |
| mobile-390x844 | leave:couples-family | 2.2 | 1.4 | 558.4 | 733.3 | 733.3 | 733.3 | 733.3 | 174.9 | 0 | 0 | 3 | 38 | 1076 | 89 | low | standing | 0 |
| mobile-390x844 | enter:sex-therapy | 0.8 | 0.5 | 2033.3 | 2033.3 | 2033.3 | 2033.3 | 2033.3 | 0 | 0 | 0 | 2 | 150 | 68680 | 101 | low | standing | 0 |
| mobile-390x844 | room:sex-therapy | 5.1 | 2.3 | 209 | 33.3 | 433.4 | 433.4 | 433.4 | 205.2 | 30.8 | 53.8 | 14 | 150 | 68680 | 101 | low | standing | 0 |
| mobile-390x844 | seated:sex-therapy | 2.2 | 1.1 | 536.6 | 483.3 | 950 | 950 | 950 | 213.3 | 0 | 0 | 6 | 194 | 69104 | 102 | low | seated | 0 |
| mobile-390x844 | leave:sex-therapy | 3.5 | 2.7 | 288.9 | 250 | 366.6 | 366.6 | 366.6 | 55 | 0 | 0 | 4 | 383 | 27914 | 93 | low | standing | 0 |
| mobile-390x844 | enter:anxiety-stress | 0.8 | 0.5 | 2133.2 | 2133.2 | 2133.2 | 2133.2 | 2133.2 | 0 | 0 | 0 | 2 | 135 | 67058 | 103 | low | standing | 0 |
| mobile-390x844 | room:anxiety-stress | 4.5 | 1 | 243.3 | 16.7 | 966.6 | 966.6 | 966.6 | 310.9 | 10 | 60 | 11 | 135 | 67058 | 103 | low | standing | 0 |
| mobile-390x844 | seated:anxiety-stress | 2.7 | 1.6 | 366.6 | 366.8 | 633.2 | 633.2 | 633.2 | 174.1 | 0 | 0 | 6 | 102 | 60788 | 103 | low | seated | 0 |
| mobile-390x844 | leave:anxiety-stress | 3 | 2.6 | 366.6 | 366.6 | 383.4 | 383.4 | 383.4 | 13.7 | 0 | 0 | 4 | 262 | 19120 | 94 | low | standing | 0 |
| mobile-390x844 | enter:trauma-grief | 1.1 | 0.6 | 1766.6 | 1766.6 | 1766.6 | 1766.6 | 1766.6 | 0 | 0 | 0 | 2 | 146 | 69898 | 105 | low | standing | 0 |
| mobile-390x844 | room:trauma-grief | 2.8 | 2 | 283.3 | 433.3 | 500 | 500 | 500 | 217.9 | 14.3 | 28.6 | 8 | 146 | 69898 | 105 | low | standing | 0 |
| mobile-390x844 | seated:trauma-grief | 2.1 | 1.6 | 425 | 366.6 | 633.3 | 633.3 | 633.3 | 120.5 | 0 | 0 | 5 | 113 | 63662 | 107 | low | seated | 0 |
| mobile-390x844 | leave:trauma-grief | 3.9 | 2.6 | 283.3 | 366.6 | 383.3 | 383.3 | 383.3 | 144.8 | 0 | 25 | 5 | 152 | 10744 | 98 | low | standing | 0 |
| mobile-390x844 | enter:addiction | 1.2 | 0.7 | 1533.3 | 1533.3 | 1533.3 | 1533.3 | 1533.3 | 0 | 0 | 0 | 2 | 211 | 63054 | 107 | low | standing | 0 |
| mobile-390x844 | room:addiction | 3 | 2.1 | 383.3 | 433.4 | 466.6 | 466.6 | 466.6 | 143.4 | 0 | 0 | 8 | 128 | 63550 | 107 | low | standing | 0 |
| mobile-390x844 | seated:addiction | 2.7 | 1.8 | 420 | 433.2 | 566.6 | 566.6 | 566.6 | 95.6 | 0 | 0 | 6 | 91 | 60370 | 107 | low | seated | 0 |
| mobile-390x844 | leave:addiction | 3.6 | 2.4 | 341.7 | 400.1 | 416.6 | 416.6 | 416.6 | 101.7 | 0 | 0 | 5 | 38 | 1076 | 98 | low | standing | 0 |
| desktop-1280x800 | lobby | 0.5 | 0.2 | 3091.5 | 6166.4 | 6166.4 | 6166.4 | 6166.4 | 3074.8 | 0 | 50 | 3 | 558 | 47656 | 31 | high | standing | 0 |
| desktop-1280x800 | lobby:rotate-look | 1.4 | 0.2 | 761.9 | 33.3 | 4049.8 | 4049.8 | 4049.8 | 1365 | 14.3 | 57.1 | 8 | 553 | 47804 | 31 | balanced | standing | 0 |
| desktop-1280x800 | corridor:north | 2.4 | 1 | 550 | 433.3 | 966.7 | 966.7 | 966.7 | 304 | 0 | 0 | 4 | 590 | 51176 | 50 | low | standing | 0 |
| desktop-1280x800 | corridor:middle | 0.3 | 0.3 | 3983.2 | 3983.2 | 3983.2 | 3983.2 | 3983.2 | 0 | 0 | 0 | 2 | 369 | 29244 | 50 | low | standing | 0 |
| desktop-1280x800 | corridor:south | 2.9 | 1.1 | 406.7 | 266.7 | 933.3 | 933.3 | 933.3 | 369.1 | 0 | 0 | 6 | 185 | 20260 | 61 | low | standing | 0 |
| desktop-1280x800 | corridor:move-look | 0.3 | 0.2 | 6133.1 | 6133.1 | 6133.1 | 6133.1 | 6133.1 | 0 | 0 | 0 | 2 | 578 | 47440 | 98 | low | standing | 0 |
| desktop-1280x800 | door:open-animation | 2.4 | 0.5 | 512.5 | 66.6 | 1916.6 | 1916.6 | 1916.6 | 810.9 | 0 | 25 | 5 | 325 | 124774 | 97 | low | standing | 0 |
| desktop-1280x800 | door:close-animation | 1.8 | 0.6 | 816.6 | 1616.6 | 1616.6 | 1616.6 | 1616.6 | 799.9 | 0 | 50 | 3 | 325 | 124774 | 97 | low | standing | 0 |
| desktop-1280x800 | enter:child-adolescent | 0.3 | 0.2 | 5199.8 | 5199.8 | 5199.8 | 5199.8 | 5199.8 | 0 | 0 | 0 | 2 | 475 | 131410 | 97 | low | standing | 0 |
| desktop-1280x800 | room:child-adolescent | 3.9 | 1.3 | 281.5 | 66.7 | 766.7 | 766.7 | 766.7 | 332.3 | 11.1 | 11.1 | 10 | 475 | 131410 | 97 | low | standing | 0 |
| desktop-1280x800 | seated:child-adolescent | 1 | 0.2 | 1202.7 | 83.3 | 5833 | 5833 | 5833 | 2110.3 | 0 | 16.7 | 7 | 144 | 77724 | 97 | low | seated | 0 |
| desktop-1280x800 | leave:child-adolescent | 1.1 | 0.9 | 1083.2 | 1083.2 | 1083.2 | 1083.2 | 1083.2 | 0 | 0 | 0 | 2 | 506 | 48418 | 88 | low | standing | 0 |
| desktop-1280x800 | enter:clinical-psychology | 1 | 0.2 | 1270.8 | 83.4 | 4883.2 | 4883.2 | 4883.2 | 2085.7 | 0 | 0 | 5 | 279 | 72562 | 99 | low | standing | 0 |
| desktop-1280x800 | room:clinical-psychology | 0.8 | 1 | 1033.3 | 1033.3 | 1033.3 | 1033.3 | 1033.3 | 0 | 0 | 0 | 2 | 201 | 72800 | 99 | low | standing | 0 |
| desktop-1280x800 | seated:clinical-psychology | 1 | 1 | 1033.3 | 1033.3 | 1033.3 | 1033.3 | 1033.3 | 0 | 0 | 0 | 2 | 138 | 66150 | 99 | low | seated | 0 |
| desktop-1280x800 | leave:clinical-psychology | 0.8 | 0.5 | 2099.9 | 2099.9 | 2099.9 | 2099.9 | 2099.9 | 0 | 0 | 0 | 2 | 369 | 29244 | 90 | low | standing | 0 |
| desktop-1280x800 | enter:individual-therapy | 0.1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 201 | 77482 | 104 | low | standing | 0 |
| desktop-1280x800 | room:individual-therapy | 3.5 | 0.4 | 320.8 | 50.1 | 2249.9 | 2249.9 | 2249.9 | 729.8 | 12.5 | 50 | 9 | 201 | 77482 | 104 | low | standing | 0 |
| desktop-1280x800 | seated:individual-therapy | 0.6 | 0.5 | 2099.9 | 2099.9 | 2099.9 | 2099.9 | 2099.9 | 0 | 0 | 0 | 2 | 126 | 62880 | 104 | low | seated | 0 |
| desktop-1280x800 | leave:individual-therapy | 1 | 0.9 | 1116.6 | 1116.6 | 1116.6 | 1116.6 | 1116.6 | 0 | 0 | 0 | 2 | 257 | 21564 | 95 | low | standing | 0 |
| desktop-1280x800 | enter:couples-family | 0.3 | 0.1 | 7283 | 7283 | 7283 | 7283 | 7283 | 0 | 0 | 0 | 2 | 201 | 74492 | 113 | low | standing | 0 |
| desktop-1280x800 | room:couples-family | 3.3 | 0.8 | 339.6 | 66.6 | 1250.1 | 1250.1 | 1250.1 | 516.6 | 25 | 37.5 | 9 | 201 | 74492 | 104 | low | standing | 0 |
| desktop-1280x800 | seated:couples-family | 0.6 | 0.5 | 2166.6 | 2166.6 | 2166.6 | 2166.6 | 2166.6 | 0 | 0 | 0 | 2 | 166 | 69458 | 104 | low | seated | 0 |
| desktop-1280x800 | leave:couples-family | 1.1 | 0.9 | 1166.6 | 1166.6 | 1166.6 | 1166.6 | 1166.6 | 0 | 0 | 0 | 2 | 141 | 9862 | 95 | low | standing | 0 |
| desktop-1280x800 | enter:sex-therapy | 1 | 0.2 | 1366.6 | 50 | 4033.2 | 4033.2 | 4033.2 | 1885.6 | 33.3 | 33.3 | 4 | 200 | 75782 | 107 | low | standing | 0 |
| desktop-1280x800 | room:sex-therapy | 1.3 | 0.9 | 777.7 | 1149.9 | 1150 | 1150 | 1150 | 526.4 | 0 | 0 | 4 | 200 | 75782 | 107 | low | standing | 0 |
| desktop-1280x800 | seated:sex-therapy | 0.6 | 0.4 | 2383.2 | 2383.2 | 2383.2 | 2383.2 | 2383.2 | 0 | 0 | 0 | 2 | 348 | 86124 | 107 | low | seated | 0 |
| desktop-1280x800 | leave:sex-therapy | 1.4 | 0.8 | 1200 | 1200 | 1200 | 1200 | 1200 | 0 | 0 | 0 | 2 | 537 | 44910 | 98 | low | standing | 0 |
| desktop-1280x800 | enter:anxiety-stress | 0.3 | 0.2 | 5199.8 | 5199.8 | 5199.8 | 5199.8 | 5199.8 | 0 | 0 | 0 | 2 | 193 | 74752 | 108 | low | standing | 0 |
| desktop-1280x800 | room:anxiety-stress | 3.3 | 0.8 | 341.7 | 50 | 1283.3 | 1283.3 | 1283.3 | 529.6 | 12.5 | 50 | 9 | 193 | 74752 | 108 | low | standing | 0 |
| desktop-1280x800 | seated:anxiety-stress | 0.9 | 0.5 | 1650 | 2216.6 | 2216.6 | 2216.6 | 2216.6 | 566.7 | 0 | 0 | 3 | 138 | 68412 | 108 | low | seated | 0 |
| desktop-1280x800 | leave:anxiety-stress | 1.6 | 0.9 | 583.3 | 1133.3 | 1133.3 | 1133.3 | 1133.3 | 550.1 | 0 | 50 | 3 | 369 | 29244 | 99 | low | standing | 0 |
| desktop-1280x800 | enter:trauma-grief | 0.2 | 0.1 | 7683.1 | 7683.1 | 7683.1 | 7683.1 | 7683.1 | 0 | 0 | 0 | 2 | 210 | 80354 | 112 | low | standing | 0 |
| desktop-1280x800 | room:trauma-grief | 3.3 | 0.8 | 337.5 | 66.6 | 1250 | 1250 | 1250 | 503.5 | 12.5 | 25 | 9 | 210 | 80354 | 112 | low | standing | 0 |
| desktop-1280x800 | seated:trauma-grief | 0.7 | 0.5 | 2083.3 | 2083.3 | 2083.3 | 2083.3 | 2083.3 | 0 | 0 | 0 | 2 | 162 | 71804 | 112 | low | seated | 0 |
| desktop-1280x800 | leave:trauma-grief | 0.8 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 237 | 21180 | 112 | low | standing | 0 |
| desktop-1280x800 | enter:addiction | 0.2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 207 | 82096 | 113 | low | standing | 0 |
| desktop-1280x800 | room:addiction | 3.4 | 0.9 | 325 | 83.3 | 1166.6 | 1166.6 | 1166.6 | 477.1 | 25 | 25 | 9 | 207 | 82096 | 113 | low | standing | 0 |
| desktop-1280x800 | seated:addiction | 0.9 | 0.9 | 1149.9 | 1149.9 | 1149.9 | 1149.9 | 1149.9 | 0 | 0 | 0 | 2 | 150 | 73736 | 113 | low | seated | 0 |
| desktop-1280x800 | leave:addiction | 1.1 | 0.9 | 1166.6 | 1166.6 | 1166.6 | 1166.6 | 1166.6 | 0 | 0 | 0 | 2 | 141 | 9862 | 104 | low | standing | 0 |

## Initial loading
- mobile-390x844: 6827 ms
- desktop-1280x800: 8729 ms
