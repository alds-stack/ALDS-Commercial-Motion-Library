# Music

| File | Track | Artist | License | Source |
|---|---|---|---|---|
| `cat-walk-aizero.wav` | Cat Walk | Arulo | Mixkit Stock Music Free License (commercial use, no attribution required) | https://assets.mixkit.co/music/371/371.mp3 (repo copy: `assets/audio/bgm/cat-walk.mp3`) |

Excerpt 6.3711 s → 42.6711 s of the original, 0.3 s fade-in, 1.6 s fade-out, and a −6 dB duck at
32.60–33.30 s (under the outro impact, film frames 978–999), 48 kHz PCM.
Made with:

```bash
ffmpeg -ss 6.3711 -t 36.3 -i ../../assets/audio/bgm/cat-walk.mp3 \
  -af "afade=t=in:st=0:d=0.3,afade=t=out:st=34.57:d=1.6,volume=eval=frame:volume='1-0.5*clip((t-32.60)/0.067\\,0\\,1)*clip((33.30-t)/0.267\\,0\\,1)'" -ar 48000 -ac 2 -c:a pcm_s16le cat-walk-aizero.wav
```

Mixkit's license allows use in commercial videos; it does not allow redistributing the
track on its own. Check https://mixkit.co/license/#musicFree before publishing.
