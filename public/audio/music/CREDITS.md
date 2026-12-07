# Music credits

All files here were re-encoded to AAC (.m4a, 96 kbps stereo, 44.1 kHz) from
the sources below to keep the download small. Where a track was cut, it says
so. Cue table and per-track volumes: `src/systems/music.ts`.

Licenses were checked on each source page on 2026-12-07.

## CC0 / public domain (no attribution required; credited anyway)

All by **Holizna** (HoliznaCC0), from OpenGameArt.org. Each page states
"This music is public domain Cc0, so use it how you want!" and lists the
license as CC0 (https://creativecommons.org/publicdomain/zero/1.0/).

| File | Title | Collection (source page) | Changes | Used for |
| --- | --- | --- | --- | --- |
| first-snow.m4a | First Snow | Lo-Fi and Chill: https://opengameart.org/content/lo-fi-and-chill-collection | re-encoded | Title, intro, prologue, Day 2 bridge |
| morning-coffee.m4a | Morning Coffee | Lo-Fi and Chill (part 2): https://opengameart.org/content/lo-fi-and-chill-collection | re-encoded | Dorm morning |
| boredom.m4a | Boredom | Relaxing Instrumentals: https://opengameart.org/content/relaxing-instrumentals-collection | re-encoded | Day 1 classroom, Tuesday quiz |
| blue-skies.m4a | Blue Skies | Happy Lo-Fi: https://opengameart.org/content/happy-lo-fi-lofi-collection | re-encoded | Day 2 classroom (practice in class) |
| ramen.m4a | Ramen | Lo-Fi and Chill (part 2): https://opengameart.org/content/lo-fi-and-chill-collection | re-encoded | Café lunch |
| so-broke.m4a | So Broke | Lo-Fi and Chill (part 3): https://opengameart.org/content/lo-fi-and-chill-collection | cut to 2:30 with a 4 s fade, re-encoded | Day 1 work shift |
| poor-but-happy.m4a | Poor, But Happy | Happy Lo-Fi: https://opengameart.org/content/happy-lo-fi-lofi-collection | re-encoded | Day 2 work shift |
| foggy-headed.m4a | Foggy Headed | Lo-Fi and Chill (part 3): https://opengameart.org/content/lo-fi-and-chill-collection | cut to 2:30 with a 4 s fade, re-encoded | Day 1 library night |
| yesterday.m4a | Yesterday | Sad Lo-Fi: https://opengameart.org/content/sad-lo-fi-lofi-collectioni | re-encoded | Day 1 end-of-day slip |
| letting-go-of-the-past.m4a | Letting Go Of The Past | Happy Lo-Fi: https://opengameart.org/content/happy-lo-fi-lofi-collection | re-encoded | Day 2 evening, Day 2 slip, comparison |

## CC BY 4.0 (attribution required)

By **Kevin MacLeod** (incompetech.com). License:
Creative Commons Attribution 4.0, https://creativecommons.org/licenses/by/4.0/

| File | Title | Source page | Changes | Used for |
| --- | --- | --- | --- | --- |
| mining-by-moonlight.m4a | Mining by Moonlight | https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1200089 | first 1:36 only, 4 s fade, re-encoded; played slightly faster in game | Lecture note-taking mini-game |
| bittersweet.m4a | Bittersweet | https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1700004 | re-encoded | Breakdown cutscene, only if `USE_FREE_SCORE` is true in `src/art/aftermath.ts` |

Attribution text (shown in game on the last "How this works" page, after the comparison):

> "Mining by Moonlight" Kevin MacLeod (incompetech.com)
> Licensed under Creative Commons: By Attribution 4.0 License
> https://creativecommons.org/licenses/by/4.0/
> Changes: re-encoded, cut to the first 1:36, sped up by up to 12% during play.

> "Bittersweet" Kevin MacLeod (incompetech.com)
> Licensed under Creative Commons: By Attribution 4.0 License
> https://creativecommons.org/licenses/by/4.0/
> Changes: re-encoded.

## Not covered here

`public/audio/temp/` holds a TEMP commercial score and a TEMP scream for the
breakdown. They are not licensed for release and must be replaced or removed
before shipping (see `TEMP_SCORE` and `USE_FREE_SCORE` in `src/art/aftermath.ts`).
