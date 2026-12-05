"""Perspective reframe of NASA SVS 14576's equirectangular plunge (x=0.5 forward, y=0.5 horizon) + series grade."""
import numpy as np, cv2
W, H = 1080, 1920
def maps(yaw, pitch, roll, vfov, w=W, h=H, ew=4096, eh=2048):
    f = (h / 2) / np.tan(np.radians(vfov) / 2)
    xs = (np.arange(w) - w / 2 + 0.5) / f; ys = (np.arange(h) - h / 2 + 0.5) / f
    X, Y = np.meshgrid(xs, -ys)
    d = np.stack([X, Y, np.ones_like(X)], -1)                       # camera: x right, y up, z forward
    d /= np.linalg.norm(d, axis=-1, keepdims=True)
    cr, sr = np.cos(np.radians(roll)), np.sin(np.radians(roll))
    cp, sp = np.cos(np.radians(pitch)), np.sin(np.radians(pitch))
    cy, sy = np.cos(np.radians(yaw)), np.sin(np.radians(yaw))
    Rz = np.array([[cr, -sr, 0], [sr, cr, 0], [0, 0, 1]])
    Rx = np.array([[1, 0, 0], [0, cp, sp], [0, -sp, cp]])           # +pitch looks up
    Ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])           # +yaw looks right
    d = d @ (Ry @ Rx @ Rz).T
    lon = np.arctan2(d[..., 0], d[..., 2]); lat = np.arcsin(np.clip(d[..., 1], -1, 1))
    mx = ((lon / (2 * np.pi) + 0.5) * ew - 0.5).astype(np.float32)
    my = ((0.5 - lat / np.pi) * eh - 0.5).astype(np.float32)
    return mx, my
def view(eq, yaw, pitch, roll, vfov, w=W, h=H):
    mx, my = maps(yaw, pitch, roll, vfov, w, h, eq.shape[1], eq.shape[0])
    return cv2.remap(eq, mx, my, cv2.INTER_CUBIC, borderMode=cv2.BORDER_WRAP)
# series grade: NASA's orange disk -> indigo / lilac / pale ice; the starfield stays near-neutral
RAMP = np.array([[0, 0, 0], [22, 18, 58], [74, 58, 150], [150, 132, 214], [206, 214, 240], [246, 250, 255]], np.float32)  # RGB
STOPS = np.array([0.0, 0.10, 0.28, 0.52, 0.78, 1.0])
LUT = np.stack([np.interp(np.linspace(0, 1, 256), STOPS, RAMP[:, c]) for c in range(3)], -1).astype(np.float32)
def grade(rgb, k=0.85):
    f = rgb.astype(np.float32)
    lum = (0.30 * f[..., 0] + 0.62 * f[..., 1] + 0.08 * f[..., 2])            # the disk is red-orange: weight R/G
    sat = (f.max(-1) - f.min(-1)) / (f.max(-1) + 1)
    ramp = LUT[np.clip(lum, 0, 255).astype(np.uint8)]
    w = np.clip(sat * 1.6, 0, 1)[..., None] * k                                # colourful (disk) pixels take the ramp; stars keep theirs
    out = f * (1 - w) + ramp * w
    out = out * np.array([0.96, 0.98, 1.04])                                   # a cool lift overall
    return np.clip(out, 0, 255).astype(np.uint8)
def frame_at(path, t):
    cap = cv2.VideoCapture(path); cap.set(cv2.CAP_PROP_POS_MSEC, t * 1000); ok, fr = cap.read(); cap.release()
    return cv2.cvtColor(fr, cv2.COLOR_BGR2RGB)
