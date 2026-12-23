"""Shared world frame: metres east (x) and south (z) of central Bengaluru."""
import math, os, numpy as np
LAT0, LON0 = 12.9716, 77.5946
_p = math.radians(LAT0)
MLAT = 111132.92 - 559.82*math.cos(2*_p) + 1.175*math.cos(4*_p) - 0.0023*math.cos(6*_p)
MLON = 111412.84*math.cos(_p) - 93.5*math.cos(3*_p) + 0.118*math.cos(5*_p)
BB = (77.44, 12.80, 77.80, 13.16)
TILE = 512
def xz(lon, lat): return (np.asarray(lon)-LON0)*MLON, -(np.asarray(lat)-LAT0)*MLAT
def lonlat(x, z): return np.asarray(x)/MLON+LON0, -np.asarray(z)/MLAT+LAT0
X0, Z1 = [float(v) for v in xz(BB[0], BB[1])]
X1, Z0 = [float(v) for v in xz(BB[2], BB[3])]
D = os.environ.get('CITY_DATA', '/home/user/data/')
W = D+'w/'
