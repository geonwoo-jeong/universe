"""Particle-mesh LambdaCDM N-body run that produces the cosmic-web assets.

256^3 particles on a 512^3 force mesh in a periodic 256 Mpc/h box, started from
Zel'dovich initial conditions at z=30 with an Eisenstein & Hu (1998) no-wiggle
spectrum normalised to sigma8 (Planck-2018-like parameters).

usage: python nbody.py <work_dir> [box Mpc/h]
"""
import sys, time, numpy as np, scipy.fft as sf
from numba import njit, prange
OUT = sys.argv[1]; LBOX = float(sys.argv[2]) if len(sys.argv) > 2 else 256.0
NP, NG, L = 256, 512, LBOX
OM, OL, H, NS, S8, OB = 0.311, 0.689, 0.677, 0.9665, 0.81, 0.049
W = 6
rng = np.random.default_rng(1977)

def T_eh(k):  # Eisenstein-Hu no-wiggle transfer, k in h/Mpc
    om, ob = OM*H*H, OB*H*H
    th = 2.7255/2.7
    s = 44.5*np.log(9.83/om)/np.sqrt(1+10*ob**0.75)
    a = 1-0.328*np.log(431*om)*OB/OM+0.38*np.log(22.3*om)*(OB/OM)**2
    G = OM*H*(a+(1-a)/(1+(0.43*k*H*s)**4))
    q = k*th*th/G
    L0 = np.log(2*np.e+1.8*q); C0 = 14.2+731/(1+62.5*q)
    return L0/(L0+C0*q*q)
def P(k): return k**NS*T_eh(k)**2
def E(a): return np.sqrt(OM/a**3+OL)
def D(a):
    x = np.linspace(1e-4, a, 4000); f = 1/(x*np.array([E(v) for v in x]))**3
    return E(a)*np.trapezoid(f, x)
kk = np.logspace(-4, 2, 6000); x8 = kk*8
w8 = 3*(np.sin(x8)-x8*np.cos(x8))/x8**3
s2 = np.trapezoid(P(kk)*w8**2*kk**2, kk)/(2*np.pi**2)
A = S8**2/s2

# --- initial conditions on the particle lattice
kf = 2*np.pi/L
kx = sf.fftfreq(NP, 1/NP).astype(np.float32)*kf; kz = sf.rfftfreq(NP, 1/NP).astype(np.float32)*kf
white = sf.rfftn(rng.standard_normal((NP,)*3).astype(np.float32), workers=W)
KX, KY, KZ = np.meshgrid(kx, kx, kz, indexing='ij', sparse=True)
K2 = KX**2+KY**2+KZ**2; K2[0,0,0] = 1
K = np.sqrt(K2)
amp = np.sqrt(A*P(K)*(NP/L)**3).astype(np.float32); amp[0,0,0] = 0
dk = white*amp; del white, amp, K
a0 = 1/31.; D1 = D(1.0); g = D(a0)/D1
h = 1e-4; dDda = (D(a0+h)-D(a0-h))/(2*h)/D1
q = (np.arange(NP)+0.5)*(NG/NP)
pos = np.empty((NP**3, 3), np.float32); vel = np.empty_like(pos)
cell = L/NG
adot = a0*E(a0)
for i, KK in enumerate((KX, KY, KZ)):
    psi = sf.irfftn(1j*KK/K2*dk, s=(NP,)*3, workers=W).astype(np.float32)/cell
    shape = [1,1,1]; shape[i] = NP
    pos[:, i] = ((q.reshape(shape)+g*psi) % NG).astype(np.float32).ravel()
    vel[:, i] = (a0*a0*adot*dDda*psi).ravel()
del dk, psi, K2

@njit(parallel=False, fastmath=True)
def cic(pos, rho):
    n = rho.shape[0]
    for p in range(pos.shape[0]):
        x, y, z = pos[p,0], pos[p,1], pos[p,2]
        i, j, k = int(x), int(y), int(z)
        dx, dy, dz = x-i, y-j, z-k
        i%=n; j%=n; k%=n
        i1=(i+1)%n; j1=(j+1)%n; k1=(k+1)%n
        tx, ty, tz = 1-dx, 1-dy, 1-dz
        rho[i,j,k]+=tx*ty*tz; rho[i1,j,k]+=dx*ty*tz; rho[i,j1,k]+=tx*dy*tz; rho[i,j,k1]+=tx*ty*dz
        rho[i1,j1,k]+=dx*dy*tz; rho[i1,j,k1]+=dx*ty*dz; rho[i,j1,k1]+=tx*dy*dz; rho[i1,j1,k1]+=dx*dy*dz
@njit(parallel=True, fastmath=True)
def kick(pos, vel, phi, c):
    n = phi.shape[0]
    for p in prange(pos.shape[0]):
        x, y, z = pos[p,0], pos[p,1], pos[p,2]
        i, j, k = int(x), int(y), int(z)
        dx, dy, dz = x-i, y-j, z-k
        gx=gy=gz=0.0
        for a in range(2):
            wa = dx if a else 1-dx; ia=(i+a)%n; ip=(ia+1)%n; im=(ia-1)%n
            for b in range(2):
                wb = wa*(dy if b else 1-dy); jb=(j+b)%n; jp=(jb+1)%n; jm=(jb-1)%n
                for d in range(2):
                    w = wb*(dz if d else 1-dz); kd=(k+d)%n
                    gx+=w*(phi[ip,jb,kd]-phi[im,jb,kd]); gy+=w*(phi[ia,jp,kd]-phi[ia,jm,kd])
                    gz+=w*(phi[ia,jb,(kd+1)%n]-phi[ia,jb,(kd-1)%n])
        vel[p,0]-=c*0.5*gx; vel[p,1]-=c*0.5*gy; vel[p,2]-=c*0.5*gz
@njit(parallel=True, fastmath=True)
def drift(pos, vel, c, n):
    for p in prange(pos.shape[0]):
        for i in range(3):
            v = (pos[p,i]+c*vel[p,i])%n
            pos[p,i] = 0.0 if v>=n else v

sx = np.sin(np.pi*sf.fftfreq(NG)).astype(np.float32)**2; sz = np.sin(np.pi*sf.rfftfreq(NG)).astype(np.float32)**2
green = -0.25/np.maximum(sx[:,None,None]+sx[None,:,None]+sz[None,None,:], 1e-12); green[0,0,0] = 0
f = lambda a: 1/np.sqrt(OM/a+OL*a*a)
steps = 70
aa = np.concatenate([np.linspace(a0, 0.2, 21)[:-1], np.linspace(0.2, 1.0, steps-20+1)])
rho = np.zeros((NG,)*3, np.float32)
t0 = time.time()
for s in range(len(aa)-1):
    a, b = aa[s], aa[s+1]; m = 0.5*(a+b)
    drift(pos, vel, f(0.5*(a+m))/(0.5*(a+m))**2*(m-a), NG)
    rho[:] = 0; cic(pos, rho); rho *= (NG/NP)**3; rho -= 1
    phik = sf.rfftn(rho, workers=W); phik *= green*(1.5*OM/m)
    phi = sf.irfftn(phik, s=rho.shape, workers=W, overwrite_x=True); del phik
    kick(pos, vel, phi, f(m)*(b-a)); del phi
    drift(pos, vel, f(0.5*(m+b))/(0.5*(m+b))**2*(b-m), NG)
    if s%5==0: print(s, f'a={b:.3f}', f'{time.time()-t0:.0f}s', 'max rho', float(rho.max()), flush=True)
np.save(OUT+'/pos.npy', pos)
rho[:] = 0; cic(pos, rho); rho *= (NG/NP)**3
np.save(OUT+'/rho.npy', rho)
print('done', time.time()-t0)
