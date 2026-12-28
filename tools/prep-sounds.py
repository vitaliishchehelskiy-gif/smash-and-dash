"""Готовит звуки игры: из записей с открытыми лицензиями вырезает куски, выравнивает громкость и сшивает петли.
Нужны ffmpeg и numpy. Запуск: python3 -I tools/prep-sounds.py <папка с исходниками>
В папке лежат распакованные пакеты (авторы и лицензии перечислены в src/config.ts, CREDITS):
  gse/  npm game-sound-effects 0.2.6, package/public/sounds       CC0: OpenGameArt, freesound, Kenney
  wyz/  npm @fastmotion/sfx, package/sounds                       CC0: SFX Kit by Wyzowl
  stk/  Ubuntu supertuxkart-data, data/sfx                        car_accel, skid — CC BY 3.0, nitro — CC0
  trig/ Ubuntu trigger-rally-data, data.zip/sounds                gear, bang — CC0
  mu/   Ubuntu cdogs-sdl-data, music: party.ogg, circle.ogg       CC0: Joth
Петля в файле начинается не с нуля: до и после неё дописан её же кусок, иначе mp3 даёт щелчок на стыке. Границы лежат в src/sounds.ts"""
import json, os, subprocess, sys
import numpy as np
SR = 44100; SRC = sys.argv[1]; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'snd'); PAD = 0.12
os.makedirs(OUT, exist_ok=True); loops = {}

def load(p, a=0.0, b=None, ch=1):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', os.path.join(SRC, p), '-ac', str(ch), '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(r, np.float32).astype(float).reshape(-1, ch); x = x[int(a * SR):None if b is None else int(b * SR)]
    return x[:, 0] if ch == 1 else x
def filt(x, lo=0.0, hi=1e9, order=2):  # плавный срез в спектре
    f = np.fft.rfftfreq(len(x), 1 / SR); h = 1 / np.sqrt(1 + (f / hi) ** (2 * order))
    if lo: h = h / np.sqrt(1 + (lo / np.maximum(f, 1e-3)) ** (2 * order))
    return np.fft.irfft(np.fft.rfft(x) * h, len(x))
def level(x, win):  # ровная громкость по всей длине
    k = np.hanning(int(win * SR)); k /= k.sum(); e = np.sqrt(np.convolve(np.pad(x ** 2, len(k) // 2, mode='reflect'), k, 'same')[len(k) // 2:len(k) // 2 + len(x)]); return x / (e + 1e-4)
def rms(x): return float(np.sqrt((x ** 2).mean()))
def norm(x, r, peak=0.89):  # средняя громкость r, пики мягко прижаты
    x = x * r / rms(x); return peak * np.tanh(x / peak) if np.abs(x).max() > peak else x
def save(name, x, kbps, q=SR):
    st = x.ndim == 2; subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2' if st else '1', '-i', '-', '-ar', str(q), '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', '-map_metadata', '-1', os.path.join(OUT, name + '.mp3')], input=x.astype(np.float32).tobytes(), check=True)
def loop(name, x, r, fade, kbps, tone=False, q=SR):
    """Конец петли переходит в начало; у тональных длина подбирается так, чтобы фазы совпали"""
    n = int(fade * SR); L = len(x) - n
    if tone:
        a = x[:n]; best = max(range(int(L * 0.86), L), key=lambda i: float(a @ x[i:i + n]) / (np.linalg.norm(x[i:i + n]) + 1e-9)); L = best
    w = np.linspace(0, 1, n); up, dn = (w, 1 - w) if tone else (np.sqrt(w), np.sqrt(1 - w))
    if x.ndim == 2: up, dn = up[:, None], dn[:, None]
    y = x[:L].copy(); y[:n] = x[:n] * up + x[L:L + n] * dn; y = norm(y, r); p = int(PAD * SR); i = np.arange(-p, L + p) % L
    save(name, y[i], kbps, q); loops[name] = [PAD, round(L / SR, 6)]
def shot(name, x, r, kbps=64, fade=0.05, peak=0.89):
    """Короткий звук: тишина в начале срезана, конец уведён в ноль, r — громкость самого громкого куска в 50 мс"""
    a = int(np.argmax(np.abs(x) > np.abs(x).max() * 0.03)); x = x[max(0, a - 40):].copy(); n = min(len(x), int(fade * SR)); x[-n:] *= np.linspace(1, 0, n) ** 2; x[:32] *= np.linspace(0, 1, 32)
    m = int(0.05 * SR); e = max(rms(x[i:i + m]) for i in range(0, max(1, len(x) - m // 2), m // 2)); x = x * r / e; save(name, peak * np.tanh(x / peak) if np.abs(x).max() > peak else x, kbps)
def mix(*xs):
    n = max(len(x) for x in xs); return sum(np.pad(x, (0, n - len(x))) for x in xs)

# Мотор: три записи. Холостые, ровный ход и разгон под газом
loop('idle', level(filt(load('gse/freesound/generator-1.mp3', 0.15, 3.0), 22, 2600), 0.25), 0.2, 0.12, 64, True)
loop('mid', level(filt(load('gse/freesound/generator-2.mp3', 1.0, 4.6), 28, 5000), 0.3), 0.2, 0.12, 64, True)
x = load('stk/car_accel.ogg'); n = 8192; ts, fs = [], []  # запись разгона: тон растёт с 220 до 276 Гц, выпрямляем его в ровную петлю
for i in range(int(0.45 * SR), int(2.35 * SR), 1024):
    f = np.abs(np.fft.rfft(x[i:i + n] * np.hanning(n), 8 * n)); fr = np.fft.rfftfreq(8 * n, 1 / SR); k = (fr > 200) & (fr < 300); ts.append(i + n / 2); fs.append(fr[k][np.argmax(f[k])])
pf = np.polyfit(ts, fs, 3); t = np.arange(int(0.5 * SR), int(2.45 * SR)); ph = np.concatenate([[0], np.cumsum(np.polyval(pf, t[:-1]))]) / 240  # сколько отсчётов займёт каждый на тоне 240 Гц
flat = np.interp(np.arange(0, ph[-1]), ph, x[t]); loop('load', level(filt(flat, 28, 6000), 0.2), 0.2, 0.1, 64, True)
# Дорога
loop('rub', level(filt(load('gse/freesound/tire_skid-4.mp3', 0.15, 1.85), 120, 3600), 0.3), 0.18, 0.3, 48)
loop('skid', level(filt(load('stk/skid.ogg'), 200, 5000), 0.5), 0.18, 0.25, 48)
loop('wind', level(filt(load('gse/opengameart/wind-4.mp3', 4.0, 8.2), 60, 4000), 0.8), 0.18, 0.6, 48)
loop('jet', level(filt(load('stk/nitro.ogg', 0.5, 3.6), 50, 5000), 0.5), 0.18, 0.4, 48)
loop('siren', filt(load('gse/opengameart/siren-1.mp3', 3.42, 6.5), 250, 2600), 0.16, 0.05, 48)
# Удары
G = 'gse/opengameart/'; K = 'gse/impact-sounds/'
thud = filt(load(K + 'impactPunch_heavy_000.mp3'), 0, 900)
shot('crash1', mix(load(G + 'car_crash-1.mp3', 0, 1.35), thud * 1.1), 0.42, 80, 0.3)
shot('crash2', mix(load(G + 'car_crash-2.mp3', 0, 1.0), thud * 1.1), 0.42, 80, 0.25)
shot('hit1', mix(filt(load(G + 'clang-1.mp3', 0, 0.55), 0, 5000), load(K + 'impactPlate_heavy_000.mp3')), 0.34, 64, 0.3)
shot('hit2', mix(filt(load(G + 'clang-3.mp3', 0, 0.55), 0, 5000), load(K + 'impactPlate_heavy_002.mp3')), 0.34, 64, 0.3)
shot('bump', thud[:int(0.3 * SR)], 0.34, 48, 0.12)
shot('glass1', load('gse/freesound/porcelain-3.mp3', 0.08, 0.66), 0.26, 64, 0.15)
shot('glass2', load('gse/freesound/porcelain-2.mp3', 0.4, 0.7), 0.26, 64, 0.1)
shot('scrape', filt(load(G + 'car_crash-1.mp3', 0.52, 0.9), 150, 5000), 0.3, 64, 0.15)
# Мотор: щелчок коробки, хлопок выхлопа, сброс турбины
shot('gear', load('trig/gear.wav', 0, 0.35), 0.32, 48, 0.15)
shot('pop', filt(load('trig/bang.wav', 0, 0.17), 60, 1900), 0.4, 48, 0.12)
shot('blow', filt(load(G + 'hiss-1.mp3', 0, 0.45), 200, 3200), 0.24, 48, 0.3)
shot('boost', mix(load('wyz/whooshes/whoosh-medium-hard.flac'), filt(load('stk/nitro.ogg', 0, 0.6), 50, 4000) * 0.35), 0.32, 64, 0.2)
# События и кнопки
shot('near', load('wyz/whooshes/whoosh-fast-hard.flac'), 0.3, 64)
shot('police', filt(load('gse/opengameart/siren-1.mp3', 8.45, 9.3), 250, 2800), 0.2, 48, 0.15)
shot('task', load('wyz/notifications/notification-success-pluck.flac'), 0.24, 64, 0.3)
shot('full', load('wyz/notifications/notification-success-warm.flac'), 0.24, 64, 0.2)
shot('click', load('wyz/interface/click-rocker-medium.flac'), 0.2, 48, 0.01)
shot('buy', mix(load('gse/rpg-audio/handleCoins2.mp3') * 0.8, load('gse/opengameart/cash-1.mp3')), 0.24, 64, 0.3)
shot('deny', load('wyz/notifications/notification-failure-knock.flac'), 0.28, 48, 0.1)
# Музыка: петля кратна тактам (120 ударов в минуту), поэтому стык не слышно
loop('garage', load('mu/party.ogg', 28, 92.02, 2), 0.14, 0.02, 96)
loop('race', load('mu/circle.ogg', 26, 106.02, 2), 0.14, 0.02, 96)
print('export const LOOPS = ' + json.dumps(loops).replace('"', '') + ' as const;')
