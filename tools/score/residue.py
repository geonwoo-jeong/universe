"""What the soft clipper adds to a loud passage: python residue.py folder from to [step]. Renders that stretch from the folder's own compose.py and compares the signal before and after the clip (dB, lower is cleaner)."""
import sys, os
def run(a, b, st):
    import numpy as np, compose as C, engine as E
    def master(x, out, a_, i0):
        x = E.glue((x * C.LEVEL).copy(), .24, 1.6, .06, .5); y = np.where(np.abs(x) > .62, np.sign(x) * (.62 + .5 * np.tanh((np.abs(x) - .62) / .5)), x).astype(np.float32)
        z = E.limiter(y.copy(), .745, .14, E.between(y)); k = E.fil(z, ('hs', 1500, .7, 4), ('hp', 38, .5)); w = int(.02 * C.SR)
        for t in np.arange(a_, b, st):
            i, j = int(t * C.SR) - i0, int((t + st) * C.SR) - i0; X, Y = x[:, i:j], y[:, i:j]; r = e = 0.
            for q in range(0, X.shape[1] - w, w): u, v = X[:, q:q + w], Y[:, q:q + w]; g = (u * v).sum() / ((u * u).sum() + 1e-9); r += ((v - g * u) ** 2).sum(); e += (v * v).sum()
            print(f'{t:7.2f}  {-.691 + 10 * np.log10((k[:, i:j] ** 2).sum(0).mean() + 1e-12):6.1f} LUFS  over the knee {100 * (np.abs(X) > .62).mean():5.1f}%  residue {10 * np.log10(r / (e + 1e-9) + 1e-9):6.1f} dB', flush=True)
    C.master = master; sys.argv = ['x', 'cues.json', '-', '-', str(a), str(b)]; C.main()
if __name__ == '__main__':
    os.chdir(sys.argv[1]); sys.path.insert(0, os.getcwd()); run(float(sys.argv[2]), float(sys.argv[3]), float(sys.argv[4]) if len(sys.argv) > 4 else 1.)
