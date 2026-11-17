# Music

| File | Track | Artist | License | Source |
|---|---|---|---|---|
| `cat-walk-aizero.wav` | Cat Walk | Arulo | Mixkit Stock Music Free License (commercial use, no attribution required) | https://assets.mixkit.co/music/371/371.mp3 (repo copy: `assets/audio/bgm/cat-walk.mp3`) |
| `tonight-aizero.wav` | Tonight | Michael Ramir C. | Mixkit Stock Music Free License (commercial use, no attribution required) | https://assets.mixkit.co/music/841/841.mp3 (repo copy: `assets/audio/bgm/tonight-hiphop.mp3`) |

Excerpt 6.3711 s → 42.6711 s of the original, 0.3 s fade-in, 1.6 s fade-out, and a −6 dB duck at
32.60–33.30 s (under the outro impact, film frames 978–999), 48 kHz PCM.
Made with:

```bash
ffmpeg -ss 6.3711 -t 36.3 -i ../../assets/audio/bgm/cat-walk.mp3 \
  -af "afade=t=in:st=0:d=0.3,afade=t=out:st=34.57:d=1.6,volume=eval=frame:volume='1-0.5*clip((t-32.60)/0.067\\,0\\,1)*clip((33.30-t)/0.267\\,0\\,1)'" -ar 48000 -ac 2 -c:a pcm_s16le cat-walk-aizero.wav
```

`tonight-aizero.wav`: excerpt 18.6707 s → 54.9707 s, same fades, ducks of −5 dB at
4.10–5.00 s (hero rise) and −6 dB at 14.80–15.40 s (click) and 32.60–33.30 s (impact):

```bash
ffmpeg -ss 18.6707 -t 36.3 -i ../../assets/audio/bgm/tonight-hiphop.mp3 \
  -af "afade=t=in:st=0:d=0.3,afade=t=out:st=34.57:d=1.6,volume=eval=frame:volume='1-0.44*clip((t-4.10)/0.10\,0\,1)*clip((5.00-t)/0.27\,0\,1)-0.5*clip((t-14.80)/0.067\,0\,1)*clip((15.40-t)/0.267\,0\,1)-0.5*clip((t-32.60)/0.067\,0\,1)*clip((33.30-t)/0.267\,0\,1)'" -ar 48000 -ac 2 -c:a pcm_s16le tonight-aizero.wav
```

Mixkit's license allows use in commercial videos; it does not allow redistributing the
track on its own. Check https://mixkit.co/license/#musicFree before publishing.
