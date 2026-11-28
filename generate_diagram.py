"""
BAKAWATCH Hardware Interface Diagram — fixed version
"""
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import matplotlib.patches as mpatches
from matplotlib.patches import FancyBboxPatch
import numpy as np

fig, ax = plt.subplots(figsize=(17, 12))
ax.set_xlim(0, 17)
ax.set_ylim(0, 12)
ax.axis('off')
fig.patch.set_facecolor('white')
ax.set_facecolor('white')

# ── Colours ─────────────────────────────────────────────���────────────────────
C_TEAL    = '#1a4731'
C_TEAL2   = '#2d6a4f'
C_SCREEN  = '#2d6a4f'
C_BLUE    = '#1565c0'
C_GREEN   = '#2e7d32'
C_PURPLE  = '#6a1b9a'
C_RED     = '#c62828'
C_WHITE   = '#ffffff'
C_NAVY    = '#1a237e'

# ── Helpers ──────────────────────────────────────────────────────────────────
def rbox(ax, x, y, w, h, fc='white', ec='#aaa', lw=1.4, r=0.3, z=3):
    p = FancyBboxPatch((x, y), w, h,
                       boxstyle=f"round,pad=0,rounding_size={r}",
                       fc=fc, ec=ec, lw=lw, zorder=z)
    ax.add_patch(p)

def circle(ax, cx, cy, r, fc, ec='white', z=5):
    ax.add_patch(plt.Circle((cx, cy), r, fc=fc, ec=ec, lw=1.8, zorder=z))

def txt(ax, x, y, s, **kw):
    ax.text(x, y, s, zorder=kw.pop('z', 6), **kw)

def arrow(ax, x1, y1, x2, y2, col, lw=2.2, cs='arc3,rad=0'):
    ax.annotate('', xy=(x2, y2), xytext=(x1, y1),
                arrowprops=dict(arrowstyle='->', color=col, lw=lw,
                                connectionstyle=cs), zorder=5)

# ── Draw desktop computer ────────────────────────────────────────────────────
def desktop(ax, cx, cy, sc=1.0, z=4):
    mw, mh = 1.3*sc, 1.0*sc
    # monitor body
    rbox(ax, cx-mw/2, cy, mw, mh, fc=C_TEAL, ec='#0d2b1e', lw=2, r=0.07, z=z)
    # screen
    sw, sh = mw*0.76, mh*0.62
    rbox(ax, cx-sw/2, cy+mh*0.22, sw, sh, fc='#1b5e20', ec='#a5d6a7', lw=1, r=0.04, z=z+1)
    # green bars on screen
    for i in range(3):
        rbox(ax, cx-sw/2+0.06, cy+mh*0.27+i*(sh/3.4),
             sw-0.12, 0.08*sc, fc='#4caf50', ec='none', r=0.02, z=z+2)
    # stand
    ax.add_patch(mpatches.Rectangle((cx-0.08*sc, cy-0.19*sc), 0.16*sc, 0.21*sc,
                                     fc=C_TEAL2, ec='#0d2b1e', lw=1.2, zorder=z))
    # base
    rbox(ax, cx-0.32*sc, cy-0.24*sc, 0.64*sc, 0.08*sc,
         fc=C_TEAL2, ec='#0d2b1e', lw=1.2, r=0.03, z=z)
    # keyboard
    rbox(ax, cx-0.42*sc, cy-0.33*sc, 0.84*sc, 0.11*sc,
         fc='#546e7a', ec='#263238', lw=1, r=0.03, z=z)

# ── Draw smartphone ──────────────────────────────────────────────────────────
def phone(ax, cx, cy, sc=1.0, z=4):
    pw, ph = 0.42*sc, 0.80*sc
    rbox(ax, cx-pw/2, cy-ph/2, pw, ph, fc=C_TEAL, ec='#0d2b1e', lw=1.8, r=0.1, z=z)
    rbox(ax, cx-pw/2+0.05, cy-ph/2+0.09, pw-0.10, ph-0.16,
         fc='#1b5e20', ec='#a5d6a7', lw=1, r=0.05, z=z+1)
    ax.add_patch(plt.Circle((cx, cy-ph/2+0.045), 0.04*sc,
                             fc='#78909c', ec='white', lw=0.8, zorder=z+1))
    # green bars
    for i in range(2):
        rbox(ax, cx-pw/2+0.07, cy-ph/2+0.17+i*0.14,
             pw-0.14, 0.07*sc, fc='#4caf50', ec='none', r=0.02, z=z+2)

# ── Draw server rack unit ─────────────────────────────────────────────────────
def server(ax, x, y, w, h, z=4):
    rbox(ax, x, y, w, h, fc='#37474f', ec='#263238', lw=1.5, r=0.05, z=z)
    for i, col in enumerate(['#f44336','#ff9800','#4caf50']):
        ax.add_patch(plt.Circle((x+0.18+i*0.14, y+h/2), 0.042,
                                 fc=col, ec='none', zorder=z+1))
    for s in range(5):
        rbox(ax, x+0.65+s*0.5, y+h*0.18, 0.38, h*0.64,
             fc='#546e7a', ec='#263238', lw=0.8, r=0.02, z=z+1)

# ── Draw database cylinder ────────────────────────────────────────────────────
def database(ax, cx, cy, sc=1.0, z=4):
    w, h = 0.72*sc, 1.0*sc
    rbox(ax, cx-w/2, cy, w, h, fc='#1565c0', ec='#0d47a1', lw=1.5, r=0.1, z=z)
    ax.add_patch(mpatches.Ellipse((cx, cy+h), w, 0.24*sc,
                                   fc='#1976d2', ec='#0d47a1', lw=1.5, zorder=z+1))
    for i in range(3):
        ly = cy + h*0.22 + i*(h*0.24)
        ax.plot([cx-w/2+0.06, cx+w/2-0.06], [ly, ly],
                color='#bbdefb', lw=1.0, zorder=z+2)

# ════════════════════════════════════════════════════════════════════════════
# TITLE (above start box)
# ════════════════════════════════════════════════════════════════════════════
txt(ax, 8.5, 11.68, 'BAKAWATCH — Mangrove Monitoring & Restoration System',
    ha='center', fontsize=16, fontweight='bold', color=C_TEAL)
txt(ax, 8.5, 11.42, 'Hardware Interface Diagram',
    ha='center', fontsize=10, color='#555', style='italic')

# ════════════════════════════════════════════════════════════════════════════
# START
# ════════════════════════════════════════════════════════════════════════════
rbox(ax, 5.3, 10.6, 6.4, 0.68, fc='#c8e6c9', ec=C_GREEN, lw=2.2, r=0.34, z=5)
txt(ax, 8.5, 10.94, 'START  ·  Open BAKAWATCH',
    ha='center', fontsize=13.5, fontweight='bold', color=C_GREEN)

arrow(ax, 8.5, 10.6, 8.5, 9.9, C_TEAL, lw=2.5)

# ════════════════════════════════════════════════════════════════════════════
# CLIENT DEVICE — top
# ════════════════════════════════════════════════════════════════════════════
txt(ax, 8.5, 9.78, 'CLIENT DEVICE', ha='center', fontsize=14,
    fontweight='bold', color=C_TEAL)
txt(ax, 8.5, 9.52, '(User Access: PC · Smartphone · Tablet)',
    ha='center', fontsize=9, color='#444')

desktop(ax, 7.6, 8.45, sc=1.05, z=4)
phone(ax,   9.4,  8.85, sc=0.95, z=4)

# LEFT — SENDS REQUESTS
rbox(ax, 0.3, 7.95, 4.5, 1.65, fc='#e3f0fb', ec='#90caf9', lw=1.5, r=0.25, z=4)
circle(ax, 0.98, 8.78, 0.38, C_BLUE, z=5)
# Clean send icon: horizontal right-pointing arrow inside circle
ax.annotate('', xy=(1.28, 8.78), xytext=(0.70, 8.78),
            arrowprops=dict(arrowstyle='->', color='white', lw=2.4), zorder=6)
txt(ax, 1.52, 9.22, 'SENDS REQUESTS',
    fontsize=10.5, fontweight='bold', color=C_TEAL)
txt(ax, 1.52, 9.00, 'Users sign in and send plantation records,',
    fontsize=8.2, color='#333')
txt(ax, 1.52, 8.80, 'photos and threat reports to the server.',
    fontsize=8.2, color='#333')
txt(ax, 1.52, 8.58, 'Via HTTPS REST API with Sanctum tokens.',
    fontsize=8.2, color='#333')
txt(ax, 1.52, 8.33, 'Devices: PC browser · Android/iOS app',
    fontsize=7.9, color='#555', style='italic')

# RIGHT — RECEIVES DATA
rbox(ax, 12.2, 7.95, 4.5, 1.65, fc='#e8f5e9', ec='#a5d6a7', lw=1.5, r=0.25, z=4)
circle(ax, 16.22, 8.78, 0.38, C_GREEN, z=5)
# Down-arrow icon: vertical line + triangle tip
ax.plot([16.22, 16.22], [9.08, 8.68], color='white', lw=2.5, zorder=6)
ax.annotate('', xy=(16.22, 8.5), xytext=(16.22, 8.68),
            arrowprops=dict(arrowstyle='->', color='white', lw=2.2), zorder=6)
txt(ax, 12.42, 9.22, 'RECEIVES DATA',
    fontsize=10.5, fontweight='bold', color=C_TEAL2)
txt(ax, 12.42, 9.00, 'Server returns site data, analytics,',
    fontsize=8.2, color='#333')
txt(ax, 12.42, 8.80, 'satellite maps and monitoring results.',
    fontsize=8.2, color='#333')
txt(ax, 12.42, 8.58, 'JSON responses over HTTPS.',
    fontsize=8.2, color='#333')
txt(ax, 12.42, 8.33, 'Protocol: HTTPS REST JSON / Firebase Auth',
    fontsize=7.9, color='#555', style='italic')

arrow(ax, 4.8,  8.78, 6.6,  8.78, C_BLUE,  lw=2.0)
arrow(ax, 10.4, 8.78, 12.2, 8.78, C_GREEN, lw=2.0)
arrow(ax, 8.5,  8.1,  8.5,  7.5,  C_BLUE,  lw=2.5)

# ════════════════════════════════════════════════════════════════════════════
# SERVER
# ════════════════════════════════════════════════════════════════════════════
txt(ax, 8.5, 7.38, 'SERVER', ha='center', fontsize=14,
    fontweight='bold', color=C_NAVY)
txt(ax, 8.5, 7.14, '(Data Processing, Storage & ML Inference)',
    ha='center', fontsize=9, color='#444')

server(ax, 5.8, 6.3,  3.4, 0.33, z=4)
server(ax, 5.8, 5.88, 3.4, 0.33, z=4)
server(ax, 5.8, 5.46, 3.4, 0.33, z=4)
database(ax, 10.5, 5.4, sc=1.0, z=4)

# ML Service box — placed OUTSIDE and ABOVE the DATA MANAGEMENT green box,
# top-right corner, fully clear of any overlap
rbox(ax, 13.0, 6.62, 2.1, 0.80, fc='#f3e5f5', ec='#9c27b0', lw=2.0, r=0.15, z=6)
txt(ax, 14.05, 7.07, 'ML Service', ha='center', fontsize=9.5,
    fontweight='bold', color='#6a1b9a', z=7)
txt(ax, 14.05, 6.86, 'TensorFlow / FastAPI', ha='center', fontsize=8.0, color='#555', z=7)
txt(ax, 14.05, 6.68, '13 mangrove species', ha='center', fontsize=7.5, color='#777', z=7)
# Dashed connection: from server rack top-right corner up to ML box left side
ax.plot([9.4, 11.0, 13.0], [5.80, 7.02, 7.02],
        color='#9c27b0', lw=1.4, linestyle='dashed', zorder=5)
ax.annotate('', xy=(13.0, 7.02), xytext=(12.7, 7.02),
            arrowprops=dict(arrowstyle='->', color='#9c27b0', lw=1.4), zorder=5)

# LEFT — PROCESS DATA
rbox(ax, 0.3, 5.1, 4.5, 1.72, fc='#e3f0fb', ec='#90caf9', lw=1.5, r=0.25, z=4)
circle(ax, 0.98, 5.96, 0.38, C_BLUE, z=5)
# Gear/cog icon — outer ring + inner circle
ax.add_patch(plt.Circle((0.98, 5.96), 0.22, fc='none', ec='white', lw=2.2, zorder=6))
ax.add_patch(plt.Circle((0.98, 5.96), 0.09, fc='white', ec='none', zorder=7))
# 6 teeth on the gear
for ang in range(0, 360, 60):
    rad = np.radians(ang)
    x1 = 0.98 + 0.19*np.cos(rad); y1 = 5.96 + 0.19*np.sin(rad)
    x2 = 0.98 + 0.30*np.cos(rad); y2 = 5.96 + 0.30*np.sin(rad)
    ax.plot([x1, x2], [y1, y2], color='white', lw=2.2, zorder=6)
txt(ax, 1.52, 6.48, 'PROCESS DATA',
    fontsize=10.5, fontweight='bold', color=C_TEAL)
txt(ax, 1.52, 6.26, 'Laravel 11 API validates requests,',
    fontsize=8.2, color='#333')
txt(ax, 1.52, 6.06, 'processes GPS coordinates, photos',
    fontsize=8.2, color='#333')
txt(ax, 1.52, 5.86, 'and monitoring records.',
    fontsize=8.2, color='#333')
txt(ax, 1.52, 5.65, 'ML service classifies mangrove species.',
    fontsize=8.2, color='#333')
txt(ax, 1.52, 5.4,  'Stack: PHP 8 / Laravel 11 · Python / FastAPI',
    fontsize=7.9, color='#555', style='italic')

# RIGHT — DATA MANAGEMENT
rbox(ax, 12.2, 5.1, 4.5, 1.72, fc='#e8f5e9', ec='#a5d6a7', lw=1.5, r=0.25, z=4)
circle(ax, 16.22, 5.96, 0.38, C_GREEN, z=5)
txt(ax, 16.22, 5.96, 'DB', ha='center', va='center',
    fontsize=9.5, fontweight='bold', color='white', z=6)
txt(ax, 12.42, 6.48, 'DATA MANAGEMENT',
    fontsize=10.5, fontweight='bold', color=C_TEAL2)
txt(ax, 12.42, 6.26, 'SQLite (local dev) / PostgreSQL (prod).',
    fontsize=8.2, color='#333')
txt(ax, 12.42, 6.06, 'Cloudinary stores site photos and',
    fontsize=8.2, color='#333')
txt(ax, 12.42, 5.86, 'monitoring before/after images.',
    fontsize=8.2, color='#333')
txt(ax, 12.42, 5.65, 'Auth: Firebase ID token -> Sanctum token.',
    fontsize=8.2, color='#333')
txt(ax, 12.42, 5.4,  'Firebase Auth · Cloudinary CDN',
    fontsize=7.9, color='#555', style='italic')

arrow(ax, 4.8,  5.96, 5.8,  5.96, C_BLUE,  lw=2.0)
arrow(ax, 9.2,  5.96, 12.2, 5.96, C_GREEN, lw=2.0)
arrow(ax, 8.5,  5.1,  8.5,  4.52, C_PURPLE, lw=2.5)

# ════════════════════════════════════════════════════════════════════════════
# CLIENT DEVICE — bottom
# ════════════════════════════════════════════════════════════════════════════
txt(ax, 8.5, 4.42, 'CLIENT DEVICE', ha='center', fontsize=14,
    fontweight='bold', color=C_TEAL)
txt(ax, 8.5, 4.16, '(Information View & Interaction)',
    ha='center', fontsize=9, color='#444')

desktop(ax, 7.6, 3.1, sc=1.05, z=4)
phone(ax,   9.4,  3.5,  sc=0.95, z=4)

# LEFT — USER INTERACTION
rbox(ax, 0.3, 2.65, 4.5, 1.78, fc='#f3e5f5', ec='#ce93d8', lw=1.5, r=0.25, z=4)
circle(ax, 0.98, 3.54, 0.38, C_PURPLE, z=5)
# Clean person silhouette: filled head + body arc
ax.add_patch(plt.Circle((0.98, 3.76), 0.12, fc='white', ec='none', zorder=6))
theta = np.linspace(np.pi, 0, 30)
bx = 0.98 + 0.22*np.cos(theta)
by = 3.44 + 0.14*np.sin(theta)
ax.plot(bx, by, color='white', lw=2.0, zorder=6)
txt(ax, 1.52, 4.10, 'USER INTERACTION',
    fontsize=10.5, fontweight='bold', color='#4a148c')
txt(ax, 1.52, 3.90, 'MENRO Admin reviews reports & manages',
    fontsize=8.2, color='#333')
txt(ax, 1.52, 3.70, 'events. Bantay Bakawan logs plantings',
    fontsize=8.2, color='#333')
txt(ax, 1.52, 3.50, '& monitors growth. Participant joins events.',
    fontsize=8.2, color='#333')
txt(ax, 1.52, 3.28, 'All roles access role-specific dashboards.',
    fontsize=8.2, color='#333')
txt(ax, 1.52, 3.03, 'Roles: Admin · MENRO · Staff · Field · Volunteer',
    fontsize=7.9, color='#555', style='italic')

# RIGHT — DISPLAY RESULTS
rbox(ax, 12.2, 2.65, 4.5, 1.78, fc='#f3e5f5', ec='#ce93d8', lw=1.5, r=0.25, z=4)
circle(ax, 16.22, 3.54, 0.38, C_PURPLE, z=5)
# Bar chart icon — 4 solid white bars of increasing height
bar_data = [0.13, 0.20, 0.16, 0.26]
bx_start = 16.03
for i, bh in enumerate(bar_data):
    rbox(ax, bx_start + i*0.10, 3.36, 0.07, bh,
         fc='white', ec='none', r=0.01, z=6)
# baseline
ax.plot([15.98, 16.46], [3.36, 3.36], color='white', lw=1.5, zorder=6)
txt(ax, 12.42, 4.10, 'DISPLAY RESULTS',
    fontsize=10.5, fontweight='bold', color='#4a148c')
txt(ax, 12.42, 3.90, 'Live satellite map with site markers,',
    fontsize=8.2, color='#333')
txt(ax, 12.42, 3.70, 'growth analytics, inventory reports,',
    fontsize=8.2, color='#333')
txt(ax, 12.42, 3.50, 'species breakdown & survival charts.',
    fontsize=8.2, color='#333')
txt(ax, 12.42, 3.28, 'Mangrove zone overlays & draw tool.',
    fontsize=8.2, color='#333')
txt(ax, 12.42, 3.03, 'Pages: Map · Sites · Events · Analytics · Reports',
    fontsize=7.9, color='#555', style='italic')

arrow(ax, 4.8,  3.54, 6.4,  3.54, C_PURPLE, lw=2.0)
arrow(ax, 10.6, 3.54, 12.2, 3.54, C_PURPLE, lw=2.0)
arrow(ax, 8.5,  2.65, 8.5,  2.1,  C_RED,    lw=2.5)

# ════════════════════════════════════════════════════════════════════════════
# END
# ════════════════════════════════════════════════════════════════════════════
rbox(ax, 5.3, 1.38, 6.4, 0.68, fc='#ffcdd2', ec=C_RED, lw=2.2, r=0.34, z=5)
txt(ax, 8.5, 1.72, 'END  ·  Report / Dashboard Ready',
    ha='center', fontsize=13.5, fontweight='bold', color=C_RED)

# ════════════════════════════════════════════════════════════════════════════
# LEGEND
# ════════════════════════════════════════════════════════════════════════════
rbox(ax, 11.5, 0.2, 5.2, 1.65, fc='white', ec='#90a4ae', lw=1.5, r=0.2, z=5)
txt(ax, 14.1, 1.72, 'LEGEND', ha='center',
    fontsize=10.5, fontweight='bold', color='#333')

items = [
    (C_BLUE,   'Request / data sent'),
    (C_GREEN,  'Response / data returned'),
    (C_PURPLE, 'User interaction / info flow'),
    (C_RED,    'Process completion'),
]
for i, (col, label) in enumerate(items):
    y = 1.52 - i*0.33
    ax.plot([11.75, 12.35], [y, y], color=col, lw=2.5, zorder=6)
    ax.annotate('', xy=(12.35, y), xytext=(12.2, y),
                arrowprops=dict(arrowstyle='->', color=col, lw=1.8), zorder=6)
    txt(ax, 12.5, y, label, va='center', fontsize=8.8, color='#333')

# ════════════════════════════════════════════════════════════════════════════
# SAVE
# ════════════════════════════════════════════════════════════════════════════
out = r'C:\Users\Kheyse\Desktop\BakaWatch-main\BakaWatch-main\COASTAL WATCH\hardware-interface-diagram.png'
plt.tight_layout(pad=0.3)
plt.savefig(out, dpi=180, bbox_inches='tight', facecolor=fig.get_facecolor())
print('Saved:', out)
