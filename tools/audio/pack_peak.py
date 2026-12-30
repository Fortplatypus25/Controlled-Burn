"""Where in a sound its loudest instant is."""
from dsp import *
def peak(x):
    """seconds from the start of a sound to its loudest instant"""
    w=max(1,int(.008*SR));e=np.convolve(x**2,np.ones(w)/w,'same');return float(np.argmax(e)/SR)
